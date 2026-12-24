import * as THREE from 'three'
import type { Uses } from './use'

/**
 * The night office is built from boxes. They are collected here by surface and drawn as one instanced mesh each,
 * so thousands of small details cost a handful of draw calls.
 */
export type Surface = 'matte' | 'satin' | 'metal' | 'glow'

type Box = { matrix: THREE.Matrix4; color: THREE.Color }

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

export type BoxOptions = {
  surface?: Surface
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
    const { surface = 'matte', jitter = 0, turn = 0, tilt = 0, roll = 0, power = 1 } = options
    const local = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y + h / 2, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, turn, roll, 'YXZ')),
      new THREE.Vector3(w, h, d))
    const shade = new THREE.Color(color).multiplyScalar(power * (1 + (this.rng() - 0.5) * jitter))
    let list = this.boxes.get(surface)
    if (!list) this.boxes.set(surface, (list = []))
    list.push({ matrix: this.frame.clone().multiply(local), color: shade })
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

  build(into: THREE.Object3D, shadows = true) {
    for (const [surface, list] of this.boxes) {
      const mesh = new THREE.InstancedMesh(cube, material(surface), list.length)
      list.forEach((box, i) => {
        mesh.setMatrixAt(i, box.matrix)
        mesh.setColorAt(i, box.color)
      })
      mesh.castShadow = shadows && surface !== 'glow'
      mesh.receiveShadow = shadows && surface !== 'glow'
      mesh.computeBoundingSphere()
      into.add(mesh)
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
