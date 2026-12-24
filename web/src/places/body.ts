/**
 * A clothed body as one skinned mesh: trunk, sleeves, trousers and neck are soft tubes that bend with the bones, and
 * strips lie on the chest for shirts, lapels, lanyards and badges. One body is one draw.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { keep } from './face'

const { lerp, smoothstep, clamp } = THREE.MathUtils

/** A ring of the trunk: its height, half its width, and how far it goes forward and back. */
export type Ring = [y: number, w: number, front: number, back: number]
export const SQUARE = 2.35

export function ringAt(rings: Ring[], y: number): Ring {
  const n = rings.length - 1, i = clamp(rings.findIndex((r) => r[0] >= y), 1, n)
  if (y >= rings[n][0]) return rings[n]
  const [a, b] = [rings[i - 1], rings[i]], [o, c] = [rings[i - 2] ?? a, rings[i + 1] ?? b]
  const t = clamp((y - a[0]) / (b[0] - a[0] || 1), 0, 1), wide = b[0] - a[0]
  const through = (k: 1 | 2 | 3) => {
    const m0 = ((b[k] - o[k]) / (b[0] - o[0] || 1)) * wide, m1 = ((c[k] - a[k]) / (c[0] - a[0] || 1)) * wide
    return (2 * t ** 3 - 3 * t * t + 1) * a[k] + (t ** 3 - 2 * t * t + t) * m0 + (3 * t * t - 2 * t ** 3) * b[k] + (t ** 3 - t * t) * m1
  }
  return [y, through(1), through(2), through(3)]
}

/** How far forward the trunk is at a place on its front. */
export function frontOf(rings: Ring[], x: number, y: number) {
  const [, w, d] = ringAt(rings, y)
  return d * Math.max(0, 1 - Math.min(1, Math.abs(x) / w) ** SQUARE) ** (1 / SQUARE)
}

/** A grid of points as a surface, `rows` of `cols`. */
function surface(spots: number[], rows: number, cols: number, flip = false) {
  const index: number[] = []
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
    const a = j * cols + i, b = a + cols
    if (flip) index.push(a, b, a + 1, a + 1, b, b + 1)
    else index.push(a, a + 1, b, a + 1, b + 1, b)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** Joins the first and last column's normals of a closed tube, so no seam shows. */
function closed(g: THREE.BufferGeometry, rows: number, cols: number) {
  const n = g.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3()
  for (let j = 0; j < rows; j++) {
    const p = j * cols, q = p + cols - 1
    a.fromBufferAttribute(n as THREE.BufferAttribute, p).add(b.fromBufferAttribute(n as THREE.BufferAttribute, q)).normalize()
    n.setXYZ(p, a.x, a.y, a.z)
    n.setXYZ(q, a.x, a.y, a.z)
  }
  return g
}

/**
 * Cloth round the trunk between two heights, standing `off` out from it all round. `open` is half the gap left at the
 * front there, as an angle; `fold` is how much it ripples.
 */
export function cloth(rings: Ring[], off: number | ((y: number, ahead: number) => number), from: number, to: number, open?: (y: number) => number, fold = 0) {
  const rows = Math.max(4, Math.round((to - from) / 0.028)), cols = 41, spots: number[] = []
  for (let j = 0; j < rows; j++) {
    const y = lerp(from, to, j / (rows - 1)), [, w, front, back] = ringAt(rings, y), gap = open?.(y) ?? 0
    for (let i = 0; i < cols; i++) {
      const a = lerp(gap, Math.PI * 2 - gap, i / (cols - 1)), s = Math.sin(a), c = Math.cos(a), d = c >= 0 ? front : back
      const r = (Math.abs(s / w) ** SQUARE + Math.abs(c / d) ** SQUARE) ** (-1 / SQUARE)
      const out = r + (typeof off === 'number' ? off : off(y, c)) + fold * (Math.sin(y * 70 + a * 3) * 0.5 + Math.sin(y * 41 - a * 5) * 0.5) * (1 - smoothstep(y, from + 0.12, to))
      spots.push(s * out, y, c * out)
    }
  }
  const g = surface(spots, rows, cols)
  return open ? g : closed(g, rows, cols)
}

/** A strip of cloth lying on the front of the trunk through `path`: across, up and how wide it is there. */
export function ribbon(rings: Ring[], path: [x: number, y: number, wide: number][], off: number, thick = 0.004) {
  const spots: number[] = [], STEPS = 8, ACROSS = 7
  for (let s = 0; s < path.length - 1; s++) for (let k = s ? 1 : 0; k <= STEPS; k++) {
    const t = k / STEPS, a = path[s], b = path[s + 1]
    const x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), wide = lerp(a[2], b[2], t)
    for (let i = 0; i < ACROSS; i++) {
      const v = (i / (ACROSS - 1)) * 2 - 1, at = x + v * 0.5 * wide
      spots.push(at, y, frontOf(rings, at, y) + off + thick * (1 - v ** 6) - thick)
    }
  }
  return surface(spots, spots.length / 3 / ACROSS, ACROSS, path[path.length - 1][1] < path[0][1])
}

/** A tube down from `at`: rings of [how far down, half width across, half depth, forward shift]. Its top is rounded over. */
export function tube(at: [number, number, number], rings: [down: number, x: number, z: number, shift?: number, side?: number][], fold?: (down: number, angle: number) => number, around = 19) {
  const spots: number[] = []
  for (const [down, x, z, shift = 0, side = 0] of rings) for (let i = 0; i < around; i++) {
    const a = -(i / (around - 1)) * Math.PI * 2, by = 1 + (fold?.(down, a) ?? 0)
    spots.push(at[0] + side + Math.sin(a) * x * by, at[1] - down, at[2] + shift + Math.cos(a) * z * by)
  }
  return closed(surface(spots, rings.length, around), rings.length, around)
}

type Weigh = (p: THREE.Vector3) => [bone: THREE.Bone, share: number][]
type Color = THREE.ColorRepresentation | ((p: THREE.Vector3, into: THREE.Color) => THREE.Color)

/** Collects the pieces of a body and makes one skinned mesh of them. */
export function builder(group: THREE.Group) {
  const bones: THREE.Bone[] = [], places = new Map<THREE.Object3D, THREE.Vector3>(), pieces: THREE.BufferGeometry[] = []
  const bone = (into: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const b = new THREE.Bone()
    b.position.set(x, y, z)
    into.add(b)
    bones.push(b)
    places.set(b, (places.get(into)?.clone() ?? new THREE.Vector3()).add(b.position))
    return b
  }
  /** Where a bone is while the body is built. */
  const where = (b: THREE.Object3D) => places.get(b)!
  /** A piece in the body's own space, following the bones `weigh` says. */
  const skin = (shape: THREE.BufferGeometry, color: Color, weigh: Weigh) => {
    shape.deleteAttribute('uv')
    if (!shape.index) shape.setIndex([...Array(shape.attributes.position.count).keys()])
    const at = shape.attributes.position, n = at.count, p = new THREE.Vector3(), c = new THREE.Color()
    const colors = new Float32Array(n * 3), who = new Uint16Array(n * 4), share = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      p.fromBufferAttribute(at as THREE.BufferAttribute, i)
      if (typeof color === 'function') color(p, c)
      else c.set(color)
      c.toArray(colors, i * 3)
      weigh(p).forEach(([b, s], k) => { who[i * 4 + k] = bones.indexOf(b); share[i * 4 + k] = s })
    }
    shape.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    shape.setAttribute('skinIndex', new THREE.BufferAttribute(who, 4))
    shape.setAttribute('skinWeight', new THREE.BufferAttribute(share, 4))
    pieces.push(shape)
  }
  /** A stiff piece placed on one bone. */
  const add = (on: THREE.Bone, shape: THREE.BufferGeometry, color: Color, x = 0, y = 0, z = 0, turn?: [number, number, number]) => {
    if (turn) shape.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)))
    const at = where(on)
    shape.translate(x + at.x, y + at.y, z + at.z)
    skin(shape, color, () => [[on, 1]])
  }
  const finish = (material: THREE.Material, whose: object) => {
    const mesh = new THREE.SkinnedMesh(keep(`${JSON.stringify(whose)} body`, () => mergeGeometries(pieces)), material)
    pieces.forEach((g) => g.dispose())
    group.updateMatrixWorld(true)
    group.add(mesh)
    mesh.bind(new THREE.Skeleton(bones), new THREE.Matrix4())
    // The room's shadows are worked out once and people move, so they carry a soft shade of their own instead.
    mesh.receiveShadow = true
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.3)
    return mesh
  }
  return { bone, where, skin, add, finish }
}

/** Where a finger starts on a hanging hand, the index first and the thumb last: how far down, and how far forward. */
export const knuckle = (i: number, u: number) => (i === 4 ? [-u * 0.07, u * 0.1] : [-u * 0.27, (1.5 - i) * u * 0.069]) as [number, number]

/** A hand hanging down, palm turned in to the body, a little curled. `s` is which side it is on. */
export function hand(s: number, u: number, put: (shape: THREE.BufferGeometry, x: number, y: number, z: number, turn?: [number, number, number], shade?: number, finger?: number) => void) {
  const palm = new THREE.SphereGeometry(1, 14, 12), at = palm.attributes.position
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)]
    const soft = (Math.abs(x) ** 3 + Math.abs(y) ** 3 + Math.abs(z) ** 3) ** (-1 / 3)
    at.setXYZ(i, x * soft * u * 0.058, y * soft * u * 0.165, z * soft * u * 0.135 * (1 - 0.22 * Math.max(0, y)))
  }
  palm.computeVertexNormals()
  put(palm, 0, -u * 0.13, 0)
  const joint = (x: number, y: number, z: number, long: number, r: number, bend: number, tilt: number, shade: number, finger: number) => {
    // Hangs from its top, bent in towards the palm.
    const g = new THREE.CapsuleGeometry(r, long, 3, 8).translate(0, -long / 2, 0)
    put(g, x, y, z, [tilt, 0, -s * bend], shade, finger)
    return [x - s * Math.sin(bend) * long, y - Math.cos(bend) * long] as const
  }
  ;[0.155, 0.18, 0.165, 0.125].forEach((long, i) => {
    const z = knuckle(i, u)[1], r = u * (i === 3 ? 0.031 : 0.036), spread = (i - 1.5) * 0.045
    const [x, y] = joint(0, -u * 0.27, z, u * long, r, 0.2 + i * 0.05, spread, 0.98, i)
    joint(x, y, z - spread * u * long, u * long * 0.72, r * 0.9, 0.62 + i * 0.07, spread, 1.03, i)
  })
  const g = new THREE.CapsuleGeometry(u * 0.042, u * 0.13, 3, 8).translate(0, -u * 0.065, 0)
  put(g, -s * u * 0.02, -u * 0.07, u * 0.1, [-0.62, 0, -s * 0.25], 0.98, 4)
  put(new THREE.CapsuleGeometry(u * 0.036, u * 0.08, 3, 8).translate(0, -u * 0.04, 0), -s * u * 0.05, -u * 0.175, u * 0.178, [-0.2, 0, -s * 0.35], 1.03, 4)
}
