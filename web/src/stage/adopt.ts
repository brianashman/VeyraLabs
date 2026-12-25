/**
 * Takes the small named things a room drew on its desks and shelves and lets the placement engine have them: each
 * stays where it was drawn if that is clear, and otherwise goes to the nearest free spot. Anything written is kept
 * clear the same way.
 */
import * as THREE from 'three'
import { pieces } from '../places/loose'
import { boundsOf, union, type Part, type V3 } from './geom'
import type { Item } from './layout'

/** Larger than this is furniture and stays where it was drawn. */
const SMALL = 0.6

type Found = { name: string; parts: Part[]; instances: { mesh: THREE.InstancedMesh; index: number }[]; groups: THREE.Object3D[] }

const asPart = (matrix: THREE.Matrix4, box?: THREE.Box3): Part => {
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3()
  matrix.decompose(p, q, s)
  const size = new THREE.Vector3(1, 1, 1)
  if (box) {
    box.getCenter(p).applyMatrix4(matrix)
    box.getSize(size)
  }
  return { c: [p.x, p.y, p.z], h: [Math.abs(size.x * s.x) / 2, Math.abs(size.y * s.y) / 2, Math.abs(size.z * s.z) / 2], q: [q.x, q.y, q.z, q.w] }
}

/** The named things of a scene. A name's part before a slash says which belong together. */
export function named(scene: THREE.Scene): Found[] {
  scene.updateMatrixWorld(true)
  const out = new Map<string, Found>(), matrix = new THREE.Matrix4()
  const get = (name: string) => {
    const key = name.split('/')[0]
    let found = out.get(key)
    if (!found) out.set(key, (found = { name: key, parts: [], instances: [], groups: [] }))
    return found
  }
  scene.traverse((o) => {
    if (o.userData.object && !o.userData.loose) {
      const found = get(o.userData.object as string)
      found.groups.push(o)
      o.traverse((m) => {
        if (m instanceof THREE.Mesh && m.visible && m.geometry.type !== 'PlaneGeometry') for (const box of pieces(m.geometry)) found.parts.push(asPart(m.matrixWorld, box))
      })
    }
    if (!(o instanceof THREE.InstancedMesh) || o.userData.loose) return
    const owners = o.userData.owners as (string | undefined)[] | undefined
    if (!owners) return
    for (let index = 0; index < o.count; index++) {
      const name = owners[index]
      if (!name) continue
      const found = get(name)
      o.getMatrixAt(index, matrix)
      found.parts.push(asPart(matrix.premultiply(o.matrixWorld)))
      found.instances.push({ mesh: o, index })
    }
  })
  return [...out.values()].filter((f) => f.parts.length)
}

const spans = (p: Part) => boundsOf(p)

/** Of the named things, the small ones standing on something above the floor: those the engine may move. */
export function adoptable(found: Found[], room: Part[]) {
  const tops = room.map(spans)
  return found.filter((f) => {
    const b = union(f.parts)
    if (Math.max(...[0, 1, 2].map((i) => b.max[i] - b.min[i])) > SMALL || b.min[1] < 0.3 || b.min[1] > 1.8) return false
    // Sunk a little into its top still counts: the engine lifts it out.
    return tops.some((t) => t.max[1] - b.min[1] > -0.012 && t.max[1] - b.min[1] < 0.03 && t.min[0] < b.max[0] && t.max[0] > b.min[0] && t.min[2] < b.max[2] && t.max[2] > b.min[2])
  }).map((f) => {
    const b = union(f.parts)
    const anchor: V3 = [(b.min[0] + b.max[0]) / 2, b.min[1], (b.min[2] + b.max[2]) / 2]
    const item: Item = { id: f.name, parts: f.parts.map((p) => ({ ...p, c: [p.c[0] - anchor[0], p.c[1] - anchor[1], p.c[2] - anchor[2]] })), rel: { rest: anchor }, kind: 'static' }
    return { ...f, anchor, item, size: (b.max[0] - b.min[0]) * (b.max[2] - b.min[2]) }
  // The big ones keep their places and the small ones make room.
  }).sort((a, b) => b.size - a.size)
}

export type Adopted = ReturnType<typeof adoptable>[number]

export function shift(thing: Adopted, to: V3) {
  const d = new THREE.Vector3(to[0] - thing.anchor[0], to[1] - thing.anchor[1], to[2] - thing.anchor[2])
  if (d.length() < 0.001) return
  const matrix = new THREE.Matrix4(), step = new THREE.Matrix4().makeTranslation(d.x, d.y, d.z)
  for (const { mesh, index } of thing.instances) {
    mesh.getMatrixAt(index, matrix)
    mesh.setMatrixAt(index, matrix.premultiply(step))
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }
  for (const group of thing.groups) group.position.add(d)
  return d.toArray() as V3
}

/** The room in front of everything written, which nothing may be put into. */
export function keepClear(scene: THREE.Scene): Part[] {
  const out: Part[] = [], q = new THREE.Quaternion(), normal = new THREE.Vector3(), at = new THREE.Vector3()
  scene.updateMatrixWorld(true)
  scene.traverseVisible((o) => {
    if (!(o instanceof THREE.Mesh) || o.geometry.type !== 'PlaneGeometry' || Array.isArray(o.material)) return
    const material = o.material as THREE.MeshBasicMaterial
    if (!material.map || material.transparent) return
    const { width, height } = (o.geometry as THREE.PlaneGeometry).parameters
    if (width > 1.2 || height > 1.2) return
    o.getWorldQuaternion(q)
    normal.set(0, 0, 1).applyQuaternion(q)
    o.getWorldPosition(at).addScaledVector(normal, 0.08)
    // Only sheets lying flat: what stands on a wall or a screen has its own space in front.
    if (normal.y < 0.9) return
    out.push({ c: [at.x, at.y, at.z], h: [width / 2, height / 2, 0.074], q: [q.x, q.y, q.z, q.w] })
  })
  return out
}
