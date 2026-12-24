/**
 * Finds what floats. Every visible mesh is cut into its connected pieces, pieces within a centimetre of each other
 * are joined, and whatever is not joined to the largest group (the building) has nothing under or behind it.
 * Boxes around turned or slanted pieces are generous, so a small gap beside one of those can be missed.
 */
import * as THREE from 'three'

export type Loose = { at: [number, number, number]; size: [number, number, number]; pieces: number }

/** The boxes round each connected piece of a mesh, in the mesh's own space. */
function pieces(geometry: THREE.BufferGeometry): THREE.Box3[] {
  const position = geometry.attributes.position, index = geometry.index
  const parent: number[] = [], seen = new Map<string, number>(), vertex: number[] = []
  const find = (i: number): number => parent[i] === i ? i : (parent[i] = find(parent[i]))
  const p = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i)
    const key = `${p.x.toFixed(4)} ${p.y.toFixed(4)} ${p.z.toFixed(4)}`
    let id = seen.get(key)
    if (id === undefined) { seen.set(key, (id = parent.length)); parent.push(id) }
    vertex.push(id)
  }
  const count = index ? index.count : position.count
  const corner = (i: number) => vertex[index ? index.getX(i) : i]
  for (let i = 0; i + 2 < count; i += 3) for (const other of [corner(i + 1), corner(i + 2)]) parent[find(other)] = find(corner(i))
  const boxes = new Map<number, THREE.Box3>()
  for (let i = 0; i < position.count; i++) {
    const root = find(vertex[i])
    let box = boxes.get(root)
    if (!box) boxes.set(root, (box = new THREE.Box3()))
    box.expandByPoint(p.fromBufferAttribute(position, i))
  }
  return [...boxes.values()]
}

export function loose(scene: THREE.Object3D, gap = 0.01): Loose[] {
  const boxes: THREE.Box3[] = []
  const matrix = new THREE.Matrix4()
  scene.updateMatrixWorld(true)
  scene.traverseVisible((o) => {
    const mesh = o as THREE.Mesh & { isInstancedMesh?: boolean }
    if (!mesh.isMesh) return
    const own = pieces(mesh.geometry)
    if (mesh.isInstancedMesh) {
      const many = o as THREE.InstancedMesh
      for (let i = 0; i < many.count; i++) {
        many.getMatrixAt(i, matrix)
        matrix.premultiply(many.matrixWorld)
        for (const box of own) boxes.push(box.clone().applyMatrix4(matrix))
      }
    } else for (const box of own) boxes.push(box.applyMatrix4(mesh.matrixWorld))
  })
  // The ground: whatever reaches the floor is held up by it.
  boxes.push(new THREE.Box3(new THREE.Vector3(-500, -1, -500), new THREE.Vector3(500, 0, 500)))
  for (const box of boxes) box.expandByScalar(gap / 2)

  // Joined along x: only boxes that start before this one ends can touch it.
  const order = boxes.map((_, i) => i).sort((a, b) => boxes[a].min.x - boxes[b].min.x)
  const parent = boxes.map((_, i) => i)
  const find = (i: number): number => parent[i] === i ? i : (parent[i] = find(parent[i]))
  order.forEach((a, k) => {
    for (let j = k + 1; j < order.length && boxes[order[j]].min.x <= boxes[a].max.x; j++) {
      if (boxes[a].intersectsBox(boxes[order[j]])) parent[find(order[j])] = find(a)
    }
  })
  const groups = new Map<number, { box: THREE.Box3; pieces: number }>()
  boxes.forEach((box, i) => {
    const root = find(i), group = groups.get(root)
    if (group) { group.box.union(box); group.pieces++ } else groups.set(root, { box: box.clone(), pieces: 1 })
  })
  const all = [...groups.values()].sort((a, b) => b.pieces - a.pieces).slice(1)
  const three = (v: THREE.Vector3) => v.toArray().map((n) => +n.toFixed(2)) as [number, number, number]
  return all.map((g) => ({ at: three(g.box.getCenter(new THREE.Vector3())), size: three(g.box.getSize(new THREE.Vector3()).subScalar(gap)), pieces: g.pieces }))
}
