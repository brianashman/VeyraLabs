import * as THREE from 'three'
import { cube, Kit, material, type Surface } from './kit'

/**
 * Small things that answer a click: a chair that spins, a drawer that opens, a door, a blind. A piece of furniture
 * becomes usable where it is drawn: `at.uses?.add(at, name, tip, box, options)`. What moves is drawn into `parts`,
 * and all of one room's moving boxes share a draw call for each surface, however many things there are.
 */
export type Use = {
  id: string
  name: string
  tip: string
  /** The middle and size of the box that answers the pointer. */
  at: [number, number, number]
  size: [number, number, number]
  run?: () => void
  tick?: (delta: number) => void
  /** Opens a real server's terminal, or a screen, as well. */
  server?: string
  opens?: 'switch' | 'laptop' | 'printout'
  /** The thing whose sound it makes. */
  sound?: string
}

/** How the parts move, in the builder's own directions. */
export type Motion =
  | { slide: [number, number, number] }
  /** About an upright hinge at this place, by this many radians. */
  | { swing: [number, number, number] }
  | { spin: true }
  /** Not there until used. */
  | { show: true }
  /** Unrolls downward from this height. */
  | { roll: number }

type Options = {
  motion?: Motion
  parts?: (parts: Kit) => void
  /** Goes back by itself after this long. */
  seconds?: number
  server?: string
  opens?: Use['opens']
  sound?: string
}

type Piece = { kit: Kit; pose: (t: number) => THREE.Matrix4; meshes: { mesh: THREE.InstancedMesh; index: number; rest: THREE.Matrix4 }[] }

const nowhere = new THREE.Matrix4().makeTranslation(0, -60, 0)
const about = (middle: THREE.Vector3, turn: THREE.Matrix4) =>
  new THREE.Matrix4().makeTranslation(middle).multiply(turn).multiply(new THREE.Matrix4().makeTranslation(-middle.x, -middle.y, -middle.z))

function poseOf(at: Kit, motion: Motion): Piece['pose'] {
  const origin = at.point(0, 0, 0)
  if ('slide' in motion) {
    const way = at.point(...motion.slide).sub(origin)
    return (t) => new THREE.Matrix4().makeTranslation(way.x * t, way.y * t, way.z * t)
  }
  if ('swing' in motion) {
    const [x, z, angle] = motion.swing
    const hinge = at.point(x, 0, z)
    return (t) => about(hinge, new THREE.Matrix4().makeRotationY(angle * t))
  }
  if ('spin' in motion) return (t) => about(origin, new THREE.Matrix4().makeRotationY(t * Math.PI * 2))
  if ('show' in motion) return (t) => (t > 0.02 ? new THREE.Matrix4() : nowhere)
  const top = at.point(0, motion.roll, 0)
  return (t) => (t > 0.02 ? about(top, new THREE.Matrix4().makeScale(1, t, 1)) : nowhere)
}

/** The usable things of one part of the building. All parts share one list. */
export class Uses {
  private pieces: Piece[] = []

  readonly list: Use[]

  constructor(list: Use[] = []) {
    this.list = list
  }

  add(at: Kit, name: string, tip: string, box: [number, number, number, number, number, number], options: Options = {}) {
    const [x, y, z, w, h, d] = box
    const bounds = new THREE.Box3()
    for (const u of [-w / 2, w / 2]) for (const v of [-h / 2, h / 2]) for (const n of [-d / 2, d / 2]) bounds.expandByPoint(at.point(x + u, y + v, z + n))
    const use: Use = {
      id: `use-${this.list.length}`, name, tip, at: bounds.getCenter(new THREE.Vector3()).toArray(), size: bounds.getSize(new THREE.Vector3()).toArray(),
      server: options.server, opens: options.opens, sound: options.sound,
    }
    this.list.push(use)
    const { motion, parts, seconds } = options
    if (!motion || !parts) return use
    const kit = at.fresh()
    parts(kit)
    const piece: Piece = { kit, pose: poseOf(at, motion), meshes: [] }
    this.pieces.push(piece)

    const turns = 'spin' in motion
    let now = 0, goal = 0, left = 0
    use.run = () => {
      // A spin finishes before it takes another push; anything else turns round where it is.
      if (turns) goal += now === goal ? 1 : 0
      else goal = goal ? 0 : 1
      left = goal && seconds ? seconds : 0
    }
    use.tick = (delta) => {
      if (left > 0 && (left -= delta) <= 0) goal = 0
      if (now === goal) return
      const step = delta * (turns ? 0.9 : 2.2)
      now = Math.abs(goal - now) <= step ? goal : now + Math.sign(goal - now) * step
      // A spin slows as it ends.
      const shown = turns ? goal - (goal - now) ** 2 / Math.max(1, goal - Math.floor(now)) : THREE.MathUtils.smoothstep(now, 0, 1)
      const pose = piece.pose(shown)
      for (const { mesh, index, rest } of piece.meshes) {
        mesh.setMatrixAt(index, new THREE.Matrix4().multiplyMatrices(pose, rest))
        mesh.instanceMatrix.needsUpdate = true
      }
    }
    return use
  }

  /** Builds everything that moves into one mesh a surface. */
  build(into: THREE.Object3D) {
    const surfaces = new Map<Surface, { piece: Piece; matrix: THREE.Matrix4; color: THREE.Color }[]>()
    for (const piece of this.pieces) for (const [surface, list] of piece.kit.contents()) {
      let all = surfaces.get(surface)
      if (!all) surfaces.set(surface, (all = []))
      for (const box of list) all.push({ piece, ...box })
    }
    for (const [surface, list] of surfaces) {
      const mesh = new THREE.InstancedMesh(cube, material(surface), list.length)
      list.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, color)
      })
      // Bounds that take in everything as drawn, with room to move; then each goes to where it rests.
      mesh.computeBoundingSphere()
      mesh.boundingSphere!.radius += 1
      list.forEach(({ piece, matrix }, i) => {
        piece.meshes.push({ mesh, index: i, rest: matrix })
        mesh.setMatrixAt(i, new THREE.Matrix4().multiplyMatrices(piece.pose(0), matrix))
      })
      mesh.castShadow = mesh.receiveShadow = surface !== 'glow'
      mesh.userData.moves = true
      into.add(mesh)
    }
    this.pieces = []
  }
}
