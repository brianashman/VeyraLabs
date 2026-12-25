/**
 * A clothed body as one skinned mesh: trunk, sleeves, trousers and neck are soft tubes that bend with the bones, and
 * strips lie on the chest for shirts, lapels, lanyards and badges. One body is one draw.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { keep } from './face'
import { COARSE, FINE, handSkin } from './handShape'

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

/** From how many metres the simpler hands are drawn. */
const AWAY = 4.5

type Weigh = (p: THREE.Vector3) => [bone: THREE.Bone, share: number][]
type Color = THREE.ColorRepresentation | ((p: THREE.Vector3, into: THREE.Color) => THREE.Color)

/** Collects the pieces of a body and makes one skinned mesh of them. */
export function builder(group: THREE.Group) {
  const bones: THREE.Bone[] = [], places = new Map<THREE.Object3D, THREE.Vector3>(), pieces: THREE.BufferGeometry[] = [], close: THREE.BufferGeometry[] = [], distant: THREE.BufferGeometry[] = []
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
  /** A hand on its wrist, following its own joints: once for close by and once, simpler, for further off. */
  const hand = (s: number, long: number, color: THREE.Color, wrist: THREE.Bone, fingers: THREE.Bone[]) => { for (const cell of [FINE, COARSE]) {
    const { spots, normals, index, tint, joint, share } = handSkin(cell), n = tint.length, at = where(wrist), follow = [wrist, ...fingers].map((b) => bones.indexOf(b))
    const place = new Float32Array(n * 3), lie = new Float32Array(n * 3), colors = new Float32Array(n * 3), who = new Uint16Array(n * 4), much = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      place.set([at.x + spots[i * 3] * long * s, at.y + spots[i * 3 + 1] * long, at.z + spots[i * 3 + 2] * long], i * 3)
      lie.set([normals[i * 3] * s, normals[i * 3 + 1], normals[i * 3 + 2]], i * 3)
      colors.set([color.r * tint[i], color.g * tint[i], color.b * tint[i]], i * 3)
      for (let k = 0; k < 3; k++) { who[i * 4 + k] = follow[joint[i * 3 + k]]; much[i * 4 + k] = share[i * 3 + k] }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(place, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(lie, 3))
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    g.setAttribute('skinIndex', new THREE.BufferAttribute(who, 4))
    g.setAttribute('skinWeight', new THREE.BufferAttribute(much, 4))
    // The other hand is a mirror image, so its faces are wound the other way.
    g.setIndex(s > 0 ? index : index.map((_, i) => index[i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i]))
    ;(cell === FINE ? close : distant).push(g)
  } }
  const finish = (material: THREE.Material, whose: object) => {
    // The detailed hands come first and the simple ones last, so that either can be left out of what is drawn.
    const all = [...close, ...pieces, ...distant], length = (list: THREE.BufferGeometry[]) => list.reduce((n, g) => n + g.index!.count, 0)
    const first = length(close), last = first + length(pieces), end = last + length(distant)
    const mesh = new THREE.SkinnedMesh(keep(`${JSON.stringify(whose)} body`, () => mergeGeometries(all)), material)
    all.forEach((g) => g.dispose())
    mesh.geometry.setDrawRange(0, last)
    mesh.onBeforeRender = (_, __, camera, geometry) => {
      const far = group.position.distanceToSquared(camera.position) > AWAY * AWAY
      geometry.setDrawRange(far ? first : 0, far ? end - first : last)
    }
    group.updateMatrixWorld(true)
    group.add(mesh)
    mesh.bind(new THREE.Skeleton(bones), new THREE.Matrix4())
    // The room's shadows are worked out once and people move, so they carry a soft shade of their own instead.
    mesh.receiveShadow = true
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.3)
    return mesh
  }
  return { bone, where, skin, add, hand, finish }
}
