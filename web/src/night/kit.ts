import * as THREE from 'three'
import type { Uses } from './use'

/**
 * The night office is built from boxes. They are collected here by surface and drawn as one instanced mesh each,
 * so thousands of small details cost a handful of draw calls.
 */
export type Surface = 'matte' | 'satin' | 'metal' | 'glow'

/** A box with its edges taken off, a twelve-sided post, or the same narrower at the top. */
export type Shape = 'soft' | 'round' | 'taper'

type Box = { matrix: THREE.Matrix4; color: THREE.Color; shape?: Shape; owner?: string }

let owner: string | undefined
/**
 * Says that what is drawn here is one object, such as a lamp or a tray of forms. A small one is placed by the stage,
 * which moves it to a free spot if something is in its way, and the check reports by this name. Things that belong
 * together are drawn under one name.
 */
export function own<T>(name: string, draw: () => T): T {
  const before = owner
  owner = name
  try { return draw() } finally { owner = before }
}

/** The same seed gives the same office every time. */
export function random(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const cube = new THREE.BoxGeometry(1, 1, 1)

export function material(surface: Surface): THREE.Material {
  if (surface === 'glow') return new THREE.MeshBasicMaterial({ fog: false })
  if (surface === 'metal') return new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0.7 })
  if (surface === 'satin') return new THREE.MeshStandardMaterial({ roughness: 0.48, metalness: 0.06 })
  return new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 })
}

/**
 * A unit box with chamfered edges: 44 triangles. Every point sits on a corner of the plain box, and `inset` says which
 * way it is pulled in, so whatever reads only the positions (shadows, rays) sees an ordinary box.
 */
function chamfered() {
  const position: number[] = [], inset: number[] = [], normal: number[] = [], uv: number[] = []
  type Corner = [number[], number[]] // which corner, and which axes it is pulled in on
  const add = (n: number[], ...points: Corner[]) => {
    const length = Math.hypot(...n)
    const real = points.map(([at, pull]) => new THREE.Vector3(...[0, 1, 2].map((i) => at[i] * (0.5 - 0.1 * pull[i]))))
    const out = new THREE.Vector3(...n)
    const order = real.map((_, i) => i)
    const middle = real.reduce((sum, v) => sum.add(v), new THREE.Vector3()).divideScalar(real.length)
    const first = real[0].clone().sub(middle), side = out.clone().cross(first)
    order.sort((a, b) => {
      const angle = (i: number) => { const v = real[i].clone().sub(middle); return Math.atan2(v.dot(side.clone().normalize()), v.dot(first.clone().normalize())) }
      return angle(a) - angle(b)
    })
    for (let i = 1; i + 1 < order.length; i++) for (const j of [order[0], order[i], order[i + 1]]) {
      const [at, pull] = points[j]
      position.push(at[0] / 2, at[1] / 2, at[2] / 2)
      inset.push(at[0] * pull[0], at[1] * pull[1], at[2] * pull[2])
      normal.push(n[0] / length, n[1] / length, n[2] / length)
      uv.push(real[j].x + 0.5, real[j].y + 0.5)
    }
  }
  const signs = [-1, 1]
  const others = (i: number) => [0, 1, 2].filter((j) => j !== i)
  const corner = (at: number[], keep: number): Corner => [at, [0, 1, 2].map((i) => (i === keep ? 0 : 1))]
  const make = (values: [number, number][]) => values.reduce((at, [i, v]) => ((at[i] = v), at), [0, 0, 0])
  // Six faces, twelve edges, eight corners.
  for (let a = 0; a < 3; a++) for (const s of signs) {
    const [b, c] = others(a)
    add(make([[a, s]]), ...signs.flatMap((t) => signs.map((u) => corner(make([[a, s], [b, t], [c, u]]), a))))
  }
  for (let along = 0; along < 3; along++) {
    const [a, b] = others(along)
    for (const s of signs) for (const t of signs) {
      const ends = signs.map((u) => make([[a, s], [b, t], [along, u]]))
      add(make([[a, s], [b, t]]), corner(ends[0], a), corner(ends[1], a), corner(ends[1], b), corner(ends[0], b))
    }
  }
  for (const x of signs) for (const y of signs) for (const z of signs) add([x, y, z], ...[0, 1, 2].map((keep) => corner([x, y, z], keep)))
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('inset', new THREE.Float32BufferAttribute(inset, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  return geometry
}

/** The same box at its real size, for props built from meshes of their own. */
export function softBox(w: number, h: number, d: number, bevel: number) {
  const geometry = chamfered(), position = geometry.getAttribute('position'), inset = geometry.getAttribute('inset')
  const r = Math.min(bevel, 0.28 * Math.min(w, h, d))
  // The chamfer is cut at 45 degrees in real units, so the normals are already right.
  for (let i = 0; i < position.count; i++) {
    position.setXYZ(i, position.getX(i) * w - inset.getX(i) * r, position.getY(i) * h - inset.getY(i) * r, position.getZ(i) * d - inset.getZ(i) * r)
  }
  geometry.deleteAttribute('inset')
  return geometry
}

const shapes = new Map<Shape, THREE.BufferGeometry>()
function shaped(shape: Shape) {
  let found = shapes.get(shape)
  if (!found) {
    found = shape === 'soft' ? chamfered() : new THREE.CylinderGeometry(shape === 'taper' ? 0.33 : 0.5, 0.5, 1, 12).toNonIndexed()
    if (shape !== 'soft') found.computeVertexNormals()
    shapes.set(shape, found)
  }
  return found
}

/** Pulls a soft box's edges in by the same small distance whatever its size. */
function soften(material: THREE.Material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 inset;')
      .replace('#include <beginnormal_vertex>', `
        vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vec3 objectNormal = normal * size;`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = position - inset * min(0.012, 0.28 * min(size.x, min(size.y, size.z))) / size;`)
  }
  material.customProgramCacheKey = () => 'soft'
  return material
}

export type BoxOptions = {
  surface?: Surface
  shape?: Shape
  /** Brightness variation between boxes, so a run of them reads as separate pieces. */
  jitter?: number
  /** Turns about the vertical, horizontal and depth axes, in radians. */
  turn?: number
  tilt?: number
  roll?: number
  /** Multiplies the colour; above 1 makes a light that blooms. */
  power?: number
}

const up = new THREE.Vector3(0, 1, 0)

export class Kit {
  /** Where furniture drawn with this builder says what can be used. */
  uses?: Uses
  private readonly boxes: Map<Surface, Box[]>
  private readonly frame: THREE.Matrix4
  private readonly rng: () => number

  constructor(boxes = new Map<Surface, Box[]>(), frame = new THREE.Matrix4(), rng = random(7)) {
    this.boxes = boxes
    this.frame = frame
    this.rng = rng
  }

  /** A builder whose origin is at this place, turned about the vertical: furniture is drawn facing +z. */
  at(x: number, y: number, z: number, turn = 0) {
    const local = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(up, turn), new THREE.Vector3(1, 1, 1))
    const kit = new Kit(this.boxes, this.frame.clone().multiply(local), this.rng)
    kit.uses = this.uses
    return kit
  }

  /** An empty builder in the same place, for what moves. */
  fresh() {
    return new Kit(new Map(), this.frame.clone(), this.rng)
  }

  contents() {
    return this.boxes
  }

  /** A box centred on x and z that stands on y. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, options: BoxOptions = {}) {
    const { surface = 'matte', shape, jitter = 0, turn = 0, tilt = 0, roll = 0, power = 1 } = options
    const local = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y + h / 2, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, turn, roll, 'YXZ')),
      new THREE.Vector3(w, h, d))
    const shade = new THREE.Color(color).multiplyScalar(power * (1 + (this.rng() - 0.5) * jitter))
    let list = this.boxes.get(surface)
    if (!list) this.boxes.set(surface, (list = []))
    list.push({ matrix: this.frame.clone().multiply(local), color: shade, shape, owner })
  }

  /** Where a local point ends up in the scene. */
  point(x: number, y: number, z: number) {
    return new THREE.Vector3(x, y, z).applyMatrix4(this.frame)
  }

  /** Moves the boxes that pass the test, by where their middle is, into a builder of their own. */
  take(test: (x: number, y: number, z: number, matrix: THREE.Matrix4) => boolean) {
    const taken = new Map<Surface, Box[]>()
    for (const [surface, list] of this.boxes) {
      const out = list.filter((b) => test(b.matrix.elements[12], b.matrix.elements[13], b.matrix.elements[14], b.matrix))
      if (!out.length) continue
      taken.set(surface, out)
      this.boxes.set(surface, list.filter((b) => !out.includes(b)))
    }
    return new Kit(taken)
  }

  build(into: THREE.Object3D, shadows = true, made_?: (mesh: THREE.InstancedMesh, boxes: Box[]) => void) {
    for (const [surface, list] of this.boxes) {
      for (const shape of new Set(list.map((box) => box.shape))) {
        const same = list.filter((box) => box.shape === shape)
        const made = material(surface)
        const mesh = new THREE.InstancedMesh(shape ? shaped(shape) : cube, shape === 'soft' && surface !== 'glow' ? soften(made) : made, same.length)
        same.forEach((box, i) => {
          mesh.setMatrixAt(i, box.matrix)
          mesh.setColorAt(i, box.color)
        })
        mesh.castShadow = shadows && surface !== 'glow'
        mesh.receiveShadow = shadows && surface !== 'glow'
        mesh.computeBoundingSphere()
        if (same.some((box) => box.owner)) mesh.userData.owners = same.map((box) => box.owner)
        into.add(mesh)
        made_?.(mesh, same)
      }
    }
    this.boxes.clear()
    return into
  }
}

/** A flat rectangle that shows a picture or a material of its own, such as a screen or a sign. */
export function panel(into: THREE.Object3D, w: number, h: number, material: THREE.Material, at: THREE.Vector3, turn = 0, tilt = 0) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material)
  mesh.position.copy(at)
  mesh.rotation.set(tilt, turn, 0, 'YXZ')
  into.add(mesh)
  return mesh
}
