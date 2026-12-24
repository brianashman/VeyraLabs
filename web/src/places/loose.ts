/**
 * Finds what floats. Every visible mesh is cut into its connected pieces, pieces within a centimetre of each other
 * are joined, and whatever is not joined to the largest group (the building) has nothing under or behind it.
 * Boxes around turned or slanted pieces are generous, so a small gap beside one of those can be missed.
 */
import * as THREE from 'three'

/** A doorway: its middle on the floor, its width, and which way the wall it is in runs. */
export type Doorway = { x: number; z: number; width: number; along: 'x' | 'z' }
/** A cable as drawn: the box round it and its two ends, which have to reach something. */
export type Cable = { min: [number, number, number]; max: [number, number, number]; ends: [number, number, number][] }
export type Loose = { at: [number, number, number]; size: [number, number, number]; pieces: number; why?: string }

/** The boxes round each connected piece of a mesh, in the mesh's own space. */
export function pieces(geometry: THREE.BufferGeometry): THREE.Box3[] {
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
    // A door is in its doorway on purpose.
    if (!mesh.isMesh) return
    // A machine's travelling arm is wherever it happens to be when looked at, and is held by its own rail.
    for (let up: THREE.Object3D | null = mesh; up; up = up.parent) if (up.userData.travels) return
    for (let up: THREE.Object3D | null = mesh; up; up = up.parent) if (up.userData.door) return
    // People bend, so their drawn shape is not where its corners are kept. Their feet and arms have a check of their own (vl asset).
    for (let up: THREE.Object3D | null = mesh; up; up = up.parent) if (up.userData.person) return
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
  for (let i = boxes.length - 1; i >= 0; i--) if (Math.max(...boxes[i].getSize(new THREE.Vector3()).toArray()) < 0.005) boxes.splice(i, 1)
  const faults = misplaced(scene, boxes)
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
  return [...faults, ...all.map((g) => ({ at: three(g.box.getCenter(new THREE.Vector3())), size: three(g.box.getSize(new THREE.Vector3()).subScalar(gap)), pieces: g.pieces }))]
}

const three = (v: THREE.Vector3) => v.toArray().map((n) => +n.toFixed(2)) as [number, number, number]
const fault = (box: THREE.Box3, why: string): Loose => ({ at: three(box.getCenter(new THREE.Vector3())), size: three(box.getSize(new THREE.Vector3())), pieces: 1, why })

/**
 * What is held up and still wrong: things hanging over the edge of a desk or shelf, anything standing in a doorway,
 * a door with more wall gap on one side than the other, and a cable whose end reaches nothing. It does not look for
 * furniture pushed into other furniture: parts of one piece cross each other everywhere.
 */
function misplaced(scene: THREE.Object3D, boxes: THREE.Box3[]): Loose[] {
  const found: Loose[] = [], size = new THREE.Vector3()
  // Table tops, desk tops and shelves.
  const tops = boxes.filter((b) => { b.getSize(size); return size.y < 0.08 && size.x * size.z >= 0.3 && b.max.y > 0.35 && b.max.y < 1.3 })
  for (const item of boxes) {
    item.getSize(size)
    const area = size.x * size.z
    const under = tops.filter((t) => Math.abs(item.min.y - t.max.y) < 0.012 && item.max.x > t.min.x + 0.01 && item.min.x < t.max.x - 0.01 && item.max.z > t.min.z + 0.01 && item.min.z < t.max.z - 0.01)
    if (!under.length || under.some((t) => (t.max.x - t.min.x) * (t.max.z - t.min.z) <= area)) continue
    const over = Math.min(...under.map((t) => Math.max(t.min.x - item.min.x, item.max.x - t.max.x, t.min.z - item.min.z, item.max.z - t.max.z)))
    // A couple of centimetres is a handle or a lip, not a thing about to fall.
    if (over > 0.02) found.push(fault(item, `hangs ${Math.round(over * 100)} cm over an edge`))
  }
  for (const door of (scene.userData.doorways ?? []) as Doorway[]) {
    const x = door.along === 'x'
    // The way through: the middle of the doorway, a metre to each side of the wall.
    const lane = new THREE.Box3(new THREE.Vector3(door.x - (x ? 0.3 : 1), 0.12, door.z - (x ? 1 : 0.3)), new THREE.Vector3(door.x + (x ? 0.3 : 1), 1.8, door.z + (x ? 1 : 0.3)))
    for (const b of boxes) if (b.intersectsBox(lane)) found.push(fault(b, 'stands in a doorway'))
    // From the middle of the doorway to the wall on either side.
    const middle = x ? door.x : door.z, line = new THREE.Vector3(door.x, 1.5, door.z)
    const gaps = [-1, 1].map((side) => {
      for (let d = 0; d < 3; d += 0.01) {
        line[x ? 'x' : 'z'] = middle + side * d
        if (boxes.some((b) => b.containsPoint(line))) return d - door.width / 2
      }
      return 3
    })
    if (Math.abs(gaps[0] - gaps[1]) > 0.02 || Math.max(...gaps) > 0.05) found.push({ at: [door.x, 1.1, door.z], size: [door.width, 2.2, 0.05], pieces: 1, why: `door not centred in its opening: ${gaps.map((g) => Math.round(g * 100)).join(' and ')} cm beside it` })
  }
  for (const cable of (scene.userData.cables ?? []) as Cable[]) {
    const own = new THREE.Box3(new THREE.Vector3(...cable.min), new THREE.Vector3(...cable.max)).expandByScalar(0.012)
    for (const end of cable.ends) {
      const reach = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...end), new THREE.Vector3(0.06, 0.06, 0.06))
      if (!boxes.some((b) => b.max.y > 0.02 && b.intersectsBox(reach) && !own.containsBox(b))) found.push(fault(reach, 'a cable end that reaches nothing'))
    }
  }
  return found
}
