/**
 * The shape of a head: a skull lofted through rings with a face modelled into it, lids that close over the eyes, a
 * mouth that is a real slit with teeth behind it, and what each expression moves. Everything is in head heights: the
 * chin is at 0 and the crown at 1, forward is +z and the ears are at z = 0.
 */
import * as THREE from 'three'

/** What makes one face differ from another, each about 1. */
export type Beard = { color: THREE.Color; full: number; lip: boolean }
export type Traits = { jaw: number; chin: number; nose: number; cheek: number; lips: number; eyes: number; brow: number; age: number }

export const moves = ['jaw', 'smile', 'sad', 'press', 'round', 'worry', 'frown', 'raise', 'half', 'shut'] as const
export type Move = (typeof moves)[number]

const { smoothstep, lerp, clamp } = THREE.MathUtils
const bump = (x: number, y: number) => Math.exp(-(x * x + y * y))

/** A smooth curve through [at, value] pairs. */
function curve(points: [number, number][]) {
  return (at: number) => {
    if (at <= points[0][0]) return points[0][1]
    const i = points.findIndex((p) => p[0] >= at)
    if (i < 0) return points[points.length - 1][1]
    const [a, b] = [points[i - 1], points[i]], [o, c] = [points[i - 2] ?? a, points[i + 1] ?? b]
    const t = (at - a[0]) / (b[0] - a[0]), wide = b[0] - a[0]
    const m0 = ((b[1] - o[1]) / (b[0] - o[0] || 1)) * wide, m1 = ((c[1] - a[1]) / (c[0] - a[0] || 1)) * wide
    return (2 * t ** 3 - 3 * t * t + 1) * a[1] + (t ** 3 - 2 * t * t + t) * m0 + (3 * t * t - 2 * t ** 3) * b[1] + (t ** 3 - t * t) * m1
  }
}

const TOP = 0.66
const width = curve([[0, 0.145], [0.05, 0.212], [0.13, 0.272], [0.23, 0.31], [0.35, 0.33], [0.46, 0.335], [0.56, 0.336], [TOP, 0.335]])
const ahead = curve([[0, 0.29], [0.05, 0.338], [0.13, 0.36], [0.22, 0.37], [0.32, 0.374], [0.45, 0.374], [0.56, 0.378], [TOP, 0.378]])
const behind = curve([[0, 0.13], [0.1, 0.21], [0.22, 0.29], [0.35, 0.37], [0.5, 0.415], [TOP, 0.425]])
const noseOut = curve([[0.262, 0], [0.3, 0.02], [0.338, 0.048], [0.365, 0.053], [0.4, 0.036], [0.46, 0.014], [0.53, 0]])
const noseWide = curve([[0.3, 0.042], [0.35, 0.044], [0.42, 0.034], [0.53, 0.036]])

export const EYE = { x: 0.146, y: 0.46, r: 0.08 }
export const MOUTH = { y: 0.216, half: 0.074 }

export function sculpt(f: Traits) {
  const eyeR = EYE.r * f.eyes
  /** The plain head at an angle round it (0 is ahead) and a height: x, y, z. */
  const base = (a: number, t: number, into: THREE.Vector3) => {
    const s = Math.sin(a), c = Math.cos(a)
    const low = 1 - smoothstep(t, 0.02, 0.34), chin = 1 - smoothstep(t, 0, 0.14)
    let w = width(Math.min(t, TOP)) * lerp(1, f.jaw, low) * lerp(1, f.chin, chin)
    let d = c >= 0 ? ahead(Math.min(t, TOP)) : behind(Math.min(t, TOP))
    if (t > TOP) {
      const dome = Math.max(0, 1 - ((t - TOP) / (1 - TOP)) ** 2.25) ** (1 / 2.25)
      w *= dome
      d *= dome
    }
    const n = 2.25
    const r = (Math.abs(s / Math.max(w, 1e-5)) ** n + Math.abs(c / Math.max(d, 1e-5)) ** n) ** (-1 / n)
    // The jaw rises from the chin to the ears, and the nape is higher still.
    return into.set(r * s, t + 0.21 * ((1 - c) / 2) * Math.max(0, 1 - t) ** 2, r * c)
  }
  /** What the face adds to the plain head, forward, at a place on its front. */
  const features = (x: number, y: number) => {
    const ax = Math.abs(x)
    const lipTaper = Math.max(0, 1 - (ax / (MOUTH.half * 1.02)) ** 2)
    // Few, soft forms: a small nose, a little fullness in the cheeks, a mouth and a round chin.
    return noseOut(y) * f.nose * Math.exp(-((x / noseWide(y)) ** 2))
      + 0.008 * f.brow * bump((ax - 0.12) / 0.1, (y - 0.6) / 0.05)
      + 0.012 * f.cheek * bump((ax - 0.19) / 0.09, (y - 0.31) / 0.08)
      - 0.008 * f.age * bump((ax - 0.15) / 0.03, (y - 0.26) / 0.05)
      + 0.01 * bump(ax / 0.1, (y - 0.215) / 0.06)
      + 0.008 * f.lips * lipTaper * Math.exp(-(((y - 0.228) / 0.011) ** 2))
      + 0.011 * f.lips * lipTaper * Math.exp(-(((y - 0.2) / 0.013) ** 2))
      - 0.005 * lipTaper * Math.exp(-(((y - MOUTH.y) / 0.005) ** 2))
      + 0.014 * bump(ax / (0.075 * f.chin), (y - 0.1) / 0.05)
  }
  const spare = new THREE.Vector3()
  const at = (a: number, t: number, into: THREE.Vector3) => {
    base(a, t, into)
    into.z += features(into.x, into.y) * smoothstep(Math.cos(a), 0.1, 0.45)
    return into
  }
  /** How far forward the face is at a place on its front. */
  const front = (x: number, y: number) => {
    let low = 0, high = 1.5
    const ax = Math.abs(x)
    for (let i = 0; i < 13; i++) {
      const a = (low + high) / 2, lift = 0.21 * ((1 - Math.cos(a)) / 2)
      let t = y
      for (let k = 0; k < 2; k++) t = y - lift * Math.max(0, 1 - t) ** 2
      base(a, t, spare)
      if (spare.x < ax) low = a
      else high = a
    }
    return spare.z + features(x, y) * smoothstep(Math.cos(low), 0.1, 0.45)
  }
  const eyeZ = front(EYE.x, EYE.y) - eyeR * 0.93
  return { at, front, eyeR, eyeZ }
}
export type Shape = ReturnType<typeof sculpt>

/** What an expression does to a place on the face. `side` is which lip of the mouth's slit it belongs to: -1 the lower. */
export function moved(move: Move, p: THREE.Vector3, side: number, into: THREE.Vector3) {
  into.set(0, 0, 0)
  const ax = Math.abs(p.x), s = Math.sign(p.x), ahead = smoothstep(p.z, -0.02, 0.16)
  if (!ahead) return into
  const lip = Math.max(0, 1 - (ax / MOUTH.half) ** 2), below = p.y - MOUTH.y
  const corner = bump((ax - MOUTH.half) / 0.045, below / 0.05)
  if (move === 'jaw') {
    // The chin takes the lower lip with it; the upper lip stays where it is.
    const chin = 1 - smoothstep(p.y, 0.12, 0.31)
    const near = Math.exp(-((below / 0.035) ** 2)) * lip ** 0.6
    const share = side < 0 ? chin + (1 - chin) * near : side > 0 ? chin * (1 - Math.exp(-((below / 0.05) ** 2)) * lip ** 0.6) : chin
    return into.set(-p.x * 0.1 * corner, -0.085 * share, -0.022 * share).multiplyScalar(ahead)
  }
  if (move === 'smile') {
    const cheek = bump((ax - 0.155) / 0.06, (p.y - 0.345) / 0.06)
    return into.set(s * 0.024 * corner, 0.027 * corner - 0.004 * lip * Math.exp(-((below / 0.03) ** 2)) + 0.012 * cheek, -0.01 * corner + 0.012 * cheek).multiplyScalar(ahead)
  }
  if (move === 'sad') return into.set(-s * 0.002 * corner, -0.022 * corner + 0.006 * lip * Math.exp(-((below / 0.03) ** 2)), 0).multiplyScalar(ahead)
  if (move === 'press') {
    const by = Math.exp(-((below / 0.028) ** 2)) * lip ** 0.5
    return into.set(0, -below * 0.45 * by, -0.012 * by + 0.006 * bump(ax / 0.05, (p.y - 0.1) / 0.04)).multiplyScalar(ahead)
  }
  if (move === 'round') {
    const by = bump(ax / 0.12, below / 0.05)
    return into.set(-p.x * 0.42 * by, 0, 0.022 * by).multiplyScalar(ahead)
  }
  const brow = Math.exp(-(((p.y - 0.592) / 0.05) ** 2))
  if (move === 'worry') return into.set(-s * 0.008 * brow * bump((ax - 0.06) / 0.04, 0), 0.03 * brow * bump((ax - 0.055) / 0.055, 0) - 0.012 * brow * bump((ax - 0.2) / 0.05, 0), 0.003 * brow).multiplyScalar(ahead)
  if (move === 'frown') return into.set(-s * 0.012 * brow * bump((ax - 0.07) / 0.05, 0), -0.03 * brow * bump((ax - 0.06) / 0.07, 0) + 0.006 * brow * bump((ax - 0.2) / 0.045, 0), 0.008 * brow * bump((ax - 0.05) / 0.05, 0)).multiplyScalar(ahead)
  if (move === 'raise') return into.set(0, 0.026 * brow * smoothstep(0.26 - ax, 0, 0.08), 0).multiplyScalar(ahead)
  return into
}

type Tone = (p: THREE.Vector3, into: THREE.Color) => THREE.Color

/** The face as one mesh, with a morph for each expression. */
export function faceShape(shape: Shape, f: Traits, tone: Tone, colors: { skin: THREE.Color; lip: THREE.Color; brow: THREE.Color; lash: THREE.Color }, beard?: Beard) {
  const spots: THREE.Vector3[] = [], shades: THREE.Color[] = [], sides: number[] = [], index: number[] = []
  /** Where lids go when half shut and shut, and how much a point follows the skin. */
  const lids = new Map<number, [THREE.Vector3, THREE.Vector3]>(), follow = new Map<number, number>()
  const put = (p: THREE.Vector3, color: THREE.Color, side = 0) => {
    spots.push(p.clone())
    shades.push(color.clone())
    sides.push(side)
    return spots.length - 1
  }
  const sheet = (first: number, rows: number, cols: number, flip = false) => {
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
      const a = first + j * cols + i, b = a + cols
      if (flip) index.push(a, b, a + 1, a + 1, b, b + 1)
      else index.push(a, a + 1, b, a + 1, b + 1, b)
    }
  }
  const p = new THREE.Vector3(), c = new THREE.Color()

  // The skull: rows close together where the face is, columns close together at the front.
  const heights: number[] = []
  const run = (from: number, to: number, step: number) => { for (let y = from; y < to - 1e-6; y += step) heights.push(y) }
  run(0, 0.15, 0.0165); run(0.15, MOUTH.y, 0.0066); heights.push(MOUTH.y, MOUTH.y)
  run(MOUTH.y + 0.0066, 0.256, 0.0066); run(0.262, 0.36, 0.0105); run(0.363, 0.65, 0.0118)
  for (let k = 0; k < 13; k++) heights.push(TOP + (1 - TOP) * Math.sin((k / 12) * Math.PI / 2))
  const slit = heights.indexOf(MOUTH.y)
  const angles: number[] = []
  for (let i = -44; i <= 44; i++) { const v = i / 44; angles.push(Math.PI * (0.42 * v + 0.58 * v ** 3)) }
  const cols = angles.length, UNDER = 5
  /** How deep each point was pushed in behind the eyes. The skin beside it is lit as if it were not. */
  const hollows: number[] = []
  const socket = (x: number, y: number) => {
    const far = Math.hypot((Math.abs(x) - EYE.x) / 0.091, (y - EYE.y - 0.007) / 0.06)
    return 0.075 * (1 - smoothstep(far, 0.55, 0.9))
  }
  for (let j = 0; j < UNDER + heights.length; j++) for (const a of angles) {
    const row = Math.max(0, j - UNDER)
    shape.at(a, heights[row], p)
    if (j < UNDER) {
      // Under the chin the surface runs back to the neck.
      const k = (UNDER - j) / UNDER
      p.set(lerp(p.x, p.x * 0.45, k), p.y - 0.012 * Math.sin(k * Math.PI) + 0.03 * k, lerp(p.z, p.z * 0.45 - 0.02, k))
    }
    tone(p, c)
    if (j < UNDER) c.multiplyScalar(0.9 - 0.06 * (UNDER - j))
    const hollow = p.z > 0 ? socket(p.x, p.y) : 0
    p.z -= hollow
    hollows.push(hollow)
    put(p, c, j - UNDER <= slit ? -1 : 1)
  }
  sheet(0, UNDER + slit + 1, cols)
  sheet((UNDER + slit + 1) * cols, heights.length - slit - 1, cols)

  // Lids: from the edge that lies on the eye out to the skin of the socket, each with a dark line of lashes.
  const COLS = 17, R = shape.eyeR * 1.05
  for (const s of [-1, 1]) for (const up of [1, -1]) {
    const edge = (v: number, shut: number, into: THREE.Vector2) => {
      // v runs from the inner corner to the outer.
      const arch = Math.max(0, 1 - Math.abs(v + (up > 0 ? lerp(0.12, -0.15, shut) : -0.15) * (1 - v * v)) ** 2.3)
      const open = up > 0 ? 0.034 * f.eyes : -0.032 * f.eyes, closed = -0.029 * f.eyes
      return into.set(v * 0.069 * f.eyes, lerp(open, closed, up > 0 ? shut : shut * 0.12) * arch + v * 0.004)
    }
    const skins = new Map<number, number>()
    const place = (v: number, k: number, shut: number, into: THREE.Vector3) => {
      const e = edge(v, shut, new THREE.Vector2())
      const rim = new THREE.Vector2(v * 0.101, (up > 0 ? 0.07 : -0.057) * Math.sqrt(Math.max(0, 1 - v * v * 0.96)))
      const kk = Math.max(0, k), x = lerp(e.x, rim.x, kk), y = lerp(e.y, rim.y, kk)
      const ball = shape.eyeZ + Math.sqrt(Math.max(0.0001, R * R - x * x - y * y)) + (k < 0 ? -0.008 : 0)
      // The skin hardly differs from open to shut, so it is looked up once.
      const id = v * 100 + k, far = up > 0 ? smoothstep(kk, 0.25, 1) : smoothstep(kk, 0.1, 0.85)
      if (k > 0 && !skins.has(id)) skins.set(id, shape.front(s * (EYE.x + x), EYE.y + y) - 0.0006)
      const skin = k > 0 ? skins.get(id)! : ball
      const crease = up > 0 ? -0.002 * Math.exp(-(((k - 0.5) / 0.14) ** 2)) * (1 - shut * 0.8) * (1 - v * v) : 0
      return into.set(s * (EYE.x + x), EYE.y + y, Math.max(lerp(ball, skin, far) + crease, k > 0 ? skin - socket(EYE.x + x, EYE.y + y) + 0.0045 : -1))
    }
    const rows = [-1, 0, 0.12, 0.28, 0.42, 0.56, 0.74, 1], first = spots.length, q = new THREE.Vector3()
    for (const k of rows) for (let i = 0; i < COLS; i++) {
      const v = (i / (COLS - 1)) * 2 - 1
      place(v, k, 0, p)
      tone(q.set(p.x, p.y, 0.4), c).multiplyScalar(up > 0 ? lerp(0.86, 1, clamp(k, 0, 1)) : lerp(0.95, 1, clamp(k, 0, 1)))
      if (k <= 0) c.lerp(up > 0 ? colors.lash : colors.lip, up > 0 ? 0.85 : 0.12)
      const id = put(p, c)
      follow.set(id, clamp(k, 0, 1))
      lids.set(id, [place(v, k, 0.5, new THREE.Vector3()).sub(p), place(v, k, 1, new THREE.Vector3()).sub(p)])
    }
    sheet(first, rows.length, COLS, (s > 0) !== (up > 0))
    if (up < 0) continue
    // The lashes stand off the lid's edge, longest outside.
    const lash = spots.length
    for (const k of [0, 1]) for (let i = 0; i < COLS; i++) {
      const v = (i / (COLS - 1)) * 2 - 1, long = k * (0.004 + 0.008 * smoothstep(v, -0.6, 1)) * f.lips
      const put1 = (shut: number, into: THREE.Vector3) => { place(v, 0, shut, into); into.y += long * lerp(0.7, -0.5, shut); into.x += s * long * 0.5 * Math.max(0, v); into.z += 0.0025 + long * 0.7; return into }
      put1(0, p)
      const id = put(p, colors.lash)
      follow.set(id, 0)
      lids.set(id, [put1(0.5, new THREE.Vector3()).sub(p), put1(1, new THREE.Vector3()).sub(p)])
    }
    sheet(lash, 2, COLS, s < 0)
  }

  // Brows: a low ridge that thins towards the temple.
  for (const s of [-1, 1]) {
    const first = spots.length, STEPS = 13
    for (const k of [-1, -0.5, 0, 0.5, 1]) for (let i = 0; i < STEPS; i++) {
      const t = i / (STEPS - 1), x = lerp(0.062, 0.226, t), y = 0.578 + 0.022 * Math.sin(Math.min(1, t * 1.25) * 1.9) - 0.022 * t * t
      const half = 0.0165 * f.brow * (1 - 0.75 * t ** 1.8) * Math.min(1, 0.25 + t * 4), yy = y + k * half
      put(p.set(s * x, yy, shape.front(s * x, yy) + 0.006 * (1 - k * k) - 0.0015), colors.brow)
    }
    sheet(first, 5, STEPS, s < 0)
  }

  if (beard) {
    const N = 41, deep = beard.color, UP = [0.36, 0.42]
    if (beard.full > 0) {
      // From in front of one ear round the jaw to the other, under the lip and down over the chin.
      const first = spots.length, rows = 15, out = new THREE.Vector3()
      for (let j = 0; j < rows; j++) for (let i = 0; i < N; i++) {
        const a = lerp(-1.62, 1.62, i / (N - 1)), side = Math.abs(a), t = lerp(-0.07, 0.42, j / (rows - 1))
        shape.at(a, Math.max(0, t), p)
        if (t < 0) p.set(p.x * (1 + t * 4), p.y + t * 0.25, p.z * (1 + t * 3.2) - 0.004)
        // Its upper edge: below the lower lip in front, rising past the mouth's corners to the ears.
        const top = lerp(0.158, UP[0] + 0.05, smoothstep(side, 0.2, 1.1)), inside = smoothstep(top - p.y, -0.03, 0.045) * smoothstep(1.66 - side, 0, 0.12)
        out.set(p.x, 0, p.z + 0.05).normalize()
        const fuzz = 1 + 0.1 * Math.sin(i * 2.7 + j * 1.9)
        p.addScaledVector(out, lerp(-0.02, 0.03 * beard.full * fuzz, inside))
        p.y -= 0.02 * beard.full * inside * (1 - smoothstep(p.y, -0.02, 0.1))
        put(p, c.copy(deep).multiplyScalar(0.8 + 0.2 * fuzz * inside), -1)
      }
      sheet(first, rows, N)
    }
    if (beard.lip) {
      const first = spots.length, STEPS = 17
      for (const k of [-1, -0.5, 0, 0.5, 1]) for (let i = 0; i < STEPS; i++) {
        const v = (i / (STEPS - 1)) * 2 - 1, x = v * 0.1, half = 0.017 * (1 - 0.5 * v * v) * (1 - 0.35 * Math.exp(-((v / 0.12) ** 2)))
        const y = 0.263 - 0.03 * v * v + k * half
        put(p.set(x, y, shape.front(x, y) + 0.017 * (1 - k * k) - 0.002), c.copy(deep).multiplyScalar(0.92 + 0.1 * Math.sin(i * 2.3)), 1)
      }
      sheet(first, 5, STEPS)
    }
  }

  // Behind the lips: a dark hollow, and teeth.
  const lipZ = shape.front(0, MOUTH.y), dark = new THREE.Color('#33100f'), tooth = new THREE.Color('#d8cfc2')
  const bag = spots.length
  for (let j = 0; j < 7; j++) for (let i = 0; i < 11; i++) {
    const a = lerp(-1.4, 1.4, i / 10), b = lerp(-1.4, 1.4, j / 6)
    const id = put(p.set(Math.sin(a) * Math.cos(b) * 0.085, 0.195 + Math.sin(b) * 0.075, lipZ - 0.075 + Math.cos(a) * Math.cos(b) * 0.035), dark)
    follow.set(id, 0)
  }
  sheet(bag, 7, 11)
  const teeth = spots.length
  for (const y of [0.213, 0.234]) for (let i = 0; i < 11; i++) {
    const x = lerp(-0.05, 0.05, i / 10)
    follow.set(put(p.set(x, y, lipZ - 0.026 - x * x * 5), tooth), 0)
  }
  sheet(teeth, 2, 11)

  const made = new THREE.BufferGeometry()
  const total = spots.length, first = new Float32Array(total * 3)
  spots.forEach((v, i) => v.toArray(first, i * 3))
  /** Corners that are one place, on either side of the back seam or of the mouth's slit outside the lips. */
  const pairs: [number, number][] = []
  for (let j = 0; j < UNDER + heights.length; j++) pairs.push([j * cols, j * cols + cols - 1])
  for (let i = 0; i < cols; i++) if (Math.abs(spots[(UNDER + slit) * cols + i].x) > MOUTH.half || Math.abs(angles[i]) > 1) pairs.push([(UNDER + slit) * cols + i, (UNDER + slit + 1) * cols + i])
  const moving: number[] = []
  for (let i = 0; i < index.length; i += 3) if (spots[index[i]].z > -0.06 || spots[index[i + 1]].z > -0.06 || spots[index[i + 2]].z > -0.06) moving.push(index[i], index[i + 1], index[i + 2])
  const normals = (from: Float32Array, faces: number[]) => {
    const at = from.slice()
    hollows.forEach((deep, i) => { at[i * 3 + 2] += deep })
    const n = new Float32Array(total * 3)
    for (let i = 0; i < faces.length; i += 3) {
      const a = faces[i] * 3, b = faces[i + 1] * 3, c = faces[i + 2] * 3
      const ux = at[b] - at[a], uy = at[b + 1] - at[a + 1], uz = at[b + 2] - at[a + 2], vx = at[c] - at[a], vy = at[c + 1] - at[a + 1], vz = at[c + 2] - at[a + 2]
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
      n[a] += x; n[a + 1] += y; n[a + 2] += z
      n[b] += x; n[b + 1] += y; n[b + 2] += z
      n[c] += x; n[c + 1] += y; n[c + 2] += z
    }
    for (const [p, q] of pairs) for (let k = 0; k < 3; k++) n[p * 3 + k] = n[q * 3 + k] = n[p * 3 + k] + n[q * 3 + k]
    for (let i = 0; i < n.length; i += 3) {
      const long = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1
      n[i] /= long; n[i + 1] /= long; n[i + 2] /= long
    }
    return n
  }
  made.setAttribute('position', new THREE.BufferAttribute(first, 3))
  made.setIndex(index)
  made.setAttribute('normal', new THREE.BufferAttribute(normals(first, index), 3))
  made.setAttribute('color', new THREE.Float32BufferAttribute(shades.flatMap((x) => [x.r, x.g, x.b]), 3))
  made.morphTargetsRelative = true
  const still = normals(first, moving), steps: THREE.BufferAttribute[] = [], turns: THREE.BufferAttribute[] = [], by = new THREE.Vector3()
  for (const move of moves) {
    const step = new Float32Array(total * 3), there = first.slice(), lidMove = move === 'half' ? 0 : move === 'shut' ? 1 : -1
    if (lidMove >= 0) lids.forEach((to, i) => to[lidMove as 0 | 1].toArray(step, i * 3))
    else for (let i = 0; i < total; i++) if (spots[i].z > -0.02) moved(move, spots[i], sides[i], by).multiplyScalar(follow.get(i) ?? 1).toArray(step, i * 3)
    for (let i = 0; i < step.length; i++) there[i] += step[i]
    const turn = normals(there, moving)
    for (let i = 0; i < turn.length; i++) turn[i] -= still[i]
    steps.push(new THREE.BufferAttribute(step, 3))
    turns.push(new THREE.BufferAttribute(turn, 3))
  }
  made.morphAttributes.position = steps
  made.morphAttributes.normal = turns
  return made
}

/** An eye looking along +z: white, iris with a dark edge, pupil. */
export function eyeShape(r: number, iris: string) {
  const tones: [number, string][] = [[0, '#070606'], [0.2, '#070606'], [0.21, iris], [0.36, iris], [0.44, iris], [0.47, '#ded8d0'], [0.8, '#d8d0c8'], [1.2, '#b39c90'], [1.7, '#8c7268']]
  const spots: number[] = [], shades: number[] = [], index: number[] = [], AROUND = 20, c = new THREE.Color()
  tones.forEach(([a, tone], j) => {
    for (let i = 0; i <= AROUND; i++) {
      const b = (i / AROUND) * Math.PI * 2
      spots.push(Math.sin(a) * Math.cos(b) * r, Math.sin(a) * Math.sin(b) * r, Math.cos(a) * r)
      c.set(tone)
      // Lighter below, as light falling through an iris makes it.
      if (tone === iris) c.multiplyScalar(1.15 - 0.55 * Math.sin(b))
      shades.push(c.r, c.g, c.b)
      if (j && i < AROUND) {
        const p = (j - 1) * (AROUND + 1) + i, q = p + AROUND + 1
        index.push(p, q, p + 1, p + 1, q, q + 1)
      }
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
