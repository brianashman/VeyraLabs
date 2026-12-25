/**
 * A hand: one smooth skin over a palm, four tapering fingers and a thumb set at an angle, worked out once and shared by
 * everybody in their own size and colour. Lengths are in hand lengths, from the wrist to the tip of the middle finger.
 * It hangs with its fingers down (-y), the thumb forward (+z) and the palm turned to -x; the other hand is its mirror.
 */
import * as THREE from 'three'

const { lerp, smoothstep, clamp } = THREE.MathUtils

/** The four fingers, index first: where each starts, its two lengths, and how thick it is at the start and the tip. */
const FINGERS = [
  { y: -0.435, z: 0.142, a: 0.255, b: 0.232, r: 0.06, tip: 0.043, fan: 0.15 },
  { y: -0.455, z: 0.048, a: 0.29, b: 0.255, r: 0.061, tip: 0.044, fan: 0.045 },
  { y: -0.435, z: -0.046, a: 0.265, b: 0.24, r: 0.058, tip: 0.042, fan: -0.07 },
  { y: -0.39, z: -0.13, a: 0.205, b: 0.19, r: 0.051, tip: 0.038, fan: -0.17 },
]
/** A point so far along a finger, which is fanned out from its neighbours in the shape itself. */
const along = (f: (typeof FINGERS)[number], far: number, x = 0) => new THREE.Vector3(x, f.y - Math.cos(f.fan) * far, f.z + Math.sin(f.fan) * far)
/** How much of the fan is folded away again, so that the fingers lie side by side. */
const CLOSED = 0.66
export const fans = FINGERS.map((f) => f.fan * CLOSED)
/** The thumb's root, its joint and its tip. */
const ROOT = new THREE.Vector3(-0.025, -0.13, 0.12), JOINT = new THREE.Vector3(-0.06, -0.325, 0.245), END = new THREE.Vector3(-0.085, -0.535, 0.31)
const THUMB = { r: 0.066, joint: 0.055, tip: 0.044 }

/** How the joints are bent: two for each finger, and the thumb towards the index, across the palm, and at its joint, there also back down along what it holds. */
export type Posture = { fingers: [near: number, far: number][]; thumb: [close: number, across: number, bend: number, back?: number] }
export const joints: [y: number, x: number, z: number][] = [
  ...FINGERS.flatMap((f): [number, number, number][] => [0, f.a].map((far) => { const p = along(f, far); return [p.y, p.x, p.z] })), [ROOT.y, ROOT.x, ROOT.z], [JOINT.y, JOINT.x, JOINT.z],
]

/** The distance to a tapering rod. */
function rod(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number) {
  const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, t = clamp(((p.x - a.x) * x + (p.y - a.y) * y + (p.z - a.z) * z) / (x * x + y * y + z * z), 0, 1)
  return Math.hypot(p.x - a.x - x * t, p.y - a.y - y * t, p.z - a.z - z * t) - lerp(ra, rb, t)
}
/** Two shapes run into one another over `k`. */
const melt = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }

const knuckles = FINGERS.map((f) => along(f, -0.05)), middles = FINGERS.map((f) => along(f, f.a))
const tips = FINGERS.map((f) => along(f, f.a + f.b - f.tip, -0.022))
const heel = [new THREE.Vector3(-0.035, -0.17, 0.08), new THREE.Vector3(-0.045, -0.31, 0.14), new THREE.Vector3(-0.025, -0.17, -0.08), new THREE.Vector3(-0.022, -0.32, -0.125)]

function skin(p: THREE.Vector3) {
  // The palm: narrow and thick at the wrist, broad and flat at the knuckles.
  // Above the wrist it draws in, and is lost in the forearm.
  const k = smoothstep(-p.y, 0, 0.36), into = 1 - 1.5 * Math.max(0, p.y + 0.01), wide = lerp(0.15, 0.205, k) * into, deep = lerp(0.102, 0.066, k) * into
  const round = (Math.abs(p.x / deep) ** 2.5 + Math.abs(p.z / wide) ** 2.5) ** 0.4
  // Its far end is round, and slopes with the knuckles.
  let d = -melt(-(round - 1) * deep, 0.445 + p.y + p.z * 0.14 - Math.max(0, p.z) * 0.1, 0.13)
  d = Math.max(d, p.y - 0.13)
  d = melt(d, rod(p, heel[0], heel[1], 0.066, 0.058), 0.09)
  d = melt(d, rod(p, heel[2], heel[3], 0.058, 0.046), 0.09)
  d = melt(d, Math.min(rod(p, ROOT, JOINT, THUMB.r, THUMB.joint), rod(p, JOINT, END, THUMB.joint, THUMB.tip)), 0.075)
  let f = 9
  const web = lerp(0.07, 0.004, smoothstep(-p.y, 0.44, 0.575))
  FINGERS.forEach(({ r, tip }, i) => {
    const mid = lerp(r, tip, 0.42)
    const one = melt(rod(p, knuckles[i], middles[i], r, mid), rod(p, middles[i], tips[i], mid, tip), 0.008)
    // A little skin between neighbours, only right at the knuckles.
    f = i ? melt(f, one, web) : one
  })
  return melt(d, f, 0.06)
}

export type HandSkin = { spots: Float32Array; normals: Float32Array; index: number[]; tint: Float32Array; joint: Uint8Array; share: Float32Array }
const made = new Map<number, HandSkin>()

/** Near, and from a few metres away, where a third of the corners will do. */
export const FINE = 0.0245, COARSE = 0.0415

/** The skin with, for every corner, up to three joints it follows: 0 is the wrist, then `joints` in their order. */
export function handSkin(CELL = FINE): HandSkin {
  const known = made.get(CELL)
  if (known) return known
  const from = [-0.22, -1.08, -0.3], count = [0.392, 1.25, 0.735].map((wide) => Math.ceil(wide / CELL)), p = new THREE.Vector3()
  const [nx, ny, nz] = count, at = (i: number, j: number, k: number) => i + nx * (j + ny * k)
  const field = new Float32Array(nx * ny * nz)
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) field[at(i, j, k)] = skin(p.set(from[0] + i * CELL, from[1] + j * CELL, from[2] + k * CELL))
  // One corner in every cell the surface goes through, drawn onto the surface itself; a face over every edge it crosses.
  const corner = new Int32Array(field.length).fill(-1), spots: number[] = [], normals: number[] = [], index: number[] = []
  const slope = new THREE.Vector3(), E = 0.004
  const steepest = (q: THREE.Vector3) => { const { x, y, z } = q; slope.set(skin(p.set(x + E, y, z)) - skin(p.set(x - E, y, z)), skin(p.set(x, y + E, z)) - skin(p.set(x, y - E, z)), skin(p.set(x, y, z + E)) - skin(p.set(x, y, z - E))).normalize(); return slope }
  const q = new THREE.Vector3()
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let inside = 0
    for (let c = 0; c < 8; c++) if (field[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))] < 0) inside++
    if (!inside || inside === 8) continue
    q.set(from[0] + (i + 0.5) * CELL, from[1] + (j + 0.5) * CELL, from[2] + (k + 0.5) * CELL)
    for (let n = 0; n < 3; n++) { const far = skin(q); q.addScaledVector(steepest(q), -clamp(far, -CELL * 0.6, CELL * 0.6)) }
    steepest(q)
    corner[at(i, j, k)] = spots.length / 3
    spots.push(q.x, q.y, q.z)
    normals.push(slope.x, slope.y, slope.z)
  }
  const steps = [1, nx, nx * ny]
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) for (let axis = 0; axis < 3; axis++) {
    const here = at(i, j, k), a = field[here] < 0, b = field[here + steps[axis]] < 0
    if (a === b) continue
    const u = steps[(axis + 1) % 3], v = steps[(axis + 2) % 3], ring = [here - u - v, here - v, here, here - u].map((c) => corner[c])
    if (ring.some((c) => c < 0)) continue
    const [c0, c1, c2, c3] = a ? ring : [ring[0], ring[3], ring[2], ring[1]]
    index.push(c0, c1, c2, c0, c2, c3)
  }
  const n = spots.length / 3, tint = new Float32Array(n).fill(1), joint = new Uint8Array(n * 3), share = new Float32Array(n * 3)
  const along = JOINT.clone().sub(ROOT), long = along.lengthSq()
  for (let i = 0; i < n; i++) {
    q.set(spots[i * 3], spots[i * 3 + 1], spots[i * 3 + 2])
    const thumb = Math.min(rod(q, ROOT, JOINT, THUMB.r, THUMB.joint), rod(q, JOINT, END, THUMB.joint, THUMB.tip))
    let near = 0, best = 9
    FINGERS.forEach((f, m) => { const d = rod(q, knuckles[m], tips[m], f.r, f.tip); if (d < best) { best = d; near = m } })
    const f = FINGERS[near]
    if (thumb < best && q.z > 0.1 && q.y > -0.62) {
      const t = (q.x - ROOT.x) * along.x + (q.y - ROOT.y) * along.y + (q.z - ROOT.z) * along.z
      const held = smoothstep(t / long, 0.05, 0.6) * smoothstep(-thumb, -0.05, -0.005) * smoothstep(best - thumb, 0, 0.05), far = smoothstep(t / long, 0.86, 1.2)
      joint.set([0, 9, 10], i * 3)
      share.set([1 - held, held * (1 - far), held * far], i * 3)
      if (t / long > 1.72 && normals[i * 3] > 0.35) tint[i] = 1.16
    } else {
      const down = (f.y - q.y) * Math.cos(f.fan) + (q.z - f.z) * Math.sin(f.fan), held = smoothstep(down, -0.055, 0.06) * smoothstep(thumb - best, 0, 0.05), far = smoothstep(down - f.a, -0.05, 0.05)
      joint.set([0, 1 + near * 2, 2 + near * 2], i * 3)
      share.set([1 - held, held * (1 - far), held * far], i * 3)
      // Nails, and a little shade between the fingers and in the bend of the joints.
      if (down > f.a + f.b - 0.085 && normals[i * 3] > 0.55) tint[i] = 1.16
      else if (Math.abs(normals[i * 3 + 2]) > 0.75 && down > -0.02 && down < f.a) tint[i] = 0.86
    }
  }
  settle(joint, share, index, Math.round(0.15 / CELL))
  const all = { spots: new Float32Array(spots), normals: new Float32Array(normals), index, tint, joint, share }
  made.set(CELL, all)
  return all
}

/** Evens out what each corner follows with its neighbours, so that the skin folds softly, and keeps the strongest three. */
function settle(joint: Uint8Array, share: Float32Array, index: number[], times: number) {
  const n = joint.length / 3, ALL = joints.length + 1
  let now = new Float32Array(n * ALL)
  for (let i = 0; i < n * 3; i++) now[Math.floor(i / 3) * ALL + joint[i]] += share[i]
  for (let t = 0; t < times; t++) {
    const next = now.slice(), many = new Float32Array(n).fill(1)
    for (let f = 0; f < index.length; f += 3) for (let e = 0; e < 3; e++) {
      const a = index[f + e], b = index[f + ((e + 1) % 3)]
      many[a]++
      for (let k = 0; k < ALL; k++) next[a * ALL + k] += now[b * ALL + k]
    }
    for (let i = 0; i < n * ALL; i++) next[i] /= many[Math.floor(i / ALL)]
    now = next
  }
  for (let i = 0; i < n; i++) {
    const most = [...now.subarray(i * ALL, (i + 1) * ALL)].map((w, k) => [w, k]).sort((a, b) => b[0] - a[0]).slice(0, 3), sum = most.reduce((s, [w]) => s + w, 0)
    most.forEach(([w, k], m) => { joint[i * 3 + m] = k; share[i * 3 + m] = w / sum })
  }
}

const turn = new THREE.Matrix4(), hinge = new THREE.Matrix4(), euler = new THREE.Euler()
/** Where the pads of the five fingers are in a posture, thumb last, for the hand whose palm is turned to -x. */
export function pads({ fingers, thumb }: Posture) {
  const out = FINGERS.map((f, i) => {
    const [m, far] = fingers[i], e = m + far, b = f.b - f.tip * 0.4
    return new THREE.Vector3(-Math.sin(m) * f.a - Math.sin(e) * b - Math.cos(e) * f.tip, f.y - Math.cos(m) * f.a - Math.cos(e) * b + Math.sin(e) * f.tip, f.z)
  })
  turn.makeRotationFromEuler(euler.set(thumb[0], 0, -thumb[1])).setPosition(ROOT)
  hinge.makeRotationFromEuler(euler.set(thumb[2], 0, thumb[3] ?? 0)).setPosition(JOINT.clone().sub(ROOT))
  out.push(END.clone().sub(JOINT).applyMatrix4(hinge).applyMatrix4(turn).add(new THREE.Vector3(-0.02, 0, -THUMB.tip * 0.8)))
  return out
}

const all = (near: number, far: number, more = 0): Posture['fingers'] => [0, 1, 2, 3].map((i) => [near + i * more, far + i * more])
export const postures = {
  /** Hanging: every finger a little more bent than the one before. */
  rest: { fingers: all(0.2, 0.3, 0.07), thumb: [0.18, 0.22, 0.18] },
  keys: { fingers: [[0.36, 0.62], [0.42, 0.68], [0.41, 0.66], [0.33, 0.56]], thumb: [0.26, 0.42, 0.2] },
  mouse: { fingers: [[0.2, 0.42], [0.22, 0.44], [0.34, 0.6], [0.4, 0.66]], thumb: [0.1, 0.45, 0.15] },
  /** Lying on something: a desk, a thigh. */
  lie: { fingers: all(0.14, 0.24, 0.03), thumb: [0.08, 0.16, 0.1] },
  pen: { fingers: [[0.88, 0.9], [1.0, 1.05], [1.36, 1.68], [1.42, 1.72]], thumb: [0.38, 0.76, 0.19] },
  /** Flat under a board, with the thumb over its edge. */
  under: { fingers: all(0.02, 0.06, 0.01), thumb: [-0.02, 0.64, 0.65, 0.82] },
  phone: { fingers: [[0.02, 0.12], [0.02, 1.5], [0.06, 1.5], [0.08, 1.4]], thumb: [0.1, 0.69, 0.43, 0.89] },
  handle: { fingers: [[0.62, 0.72], [1.02, 1.18], [1.06, 1.2], [1.1, 1.2]], thumb: [0.42, 0.78, 0.5] },
  wheel: { fingers: all(0.98, 1.12, 0.02), thumb: [0.3, 0.75, 0.4] },
  side: { fingers: all(0.02, 0.1, 0.01), thumb: [0, 0.12, 0.05] },
  cup: { fingers: [[0.3, 0.86], [0.34, 0.92], [0.38, 0.92], [0.46, 0.8]], thumb: [0.12, 0.98, 0.35] },
} satisfies Record<string, Posture>
export type PostureName = keyof typeof postures
