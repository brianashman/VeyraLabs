/**
 * Looks over a finished place as it is drawn, whatever placed it: named objects that go through each other or into the
 * furniture, float or hang over an edge, and anything that covers something written. Small things on a desk that
 * nobody has named are taken as the boxes that touch. Shapes are read from the meshes, so a new model needs nothing typed in.
 */
import * as THREE from 'three'
import { pieces } from '../places/loose'
import { boundsOf, depth, type Part } from './geom'

export type Fault = { kind: 'through' | 'furniture' | 'floats' | 'overhang' | 'covers'; what: string; depth: number; at: number[] }
type Piece = { part: Part; owner?: string; min: number[]; max: number[] }

/** Closer in than this is touching. */
const SKIN = 0.004
/** A desk, a counter, a bench or a shelf is between these heights and at least this large. */
const TOP = { low: 0.4, high: 1.5, area: 0.12 }
/** Where loose things gather: a desk, a counter, a table or a bench, not the narrow shelves of a store. */
const DESK = { low: 0.65, high: 1.2, side: 0.45 }
const SMALL = 0.45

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

/** The name an object was drawn under, or nothing for the room itself. False for what is not to be looked at. */
function nameOf(o: THREE.Object3D): string | undefined | false {
  let name: string | undefined
  for (let up: THREE.Object3D | null = o; up; up = up.parent) {
    if (up.userData.person || up.userData.held || up.userData.door || up.userData.cable) return false
    name ??= up.userData.object as string | undefined
  }
  return name
}

/** A sheet with writing or a picture on it. */
const written = (o: THREE.Mesh) => o.geometry.type === 'PlaneGeometry' && !Array.isArray(o.material) && !!(o.material as THREE.MeshBasicMaterial).map && !(o.material as THREE.Material).transparent

export function audit(scene: THREE.Scene): Fault[] {
  scene.updateMatrixWorld(true)
  const all: Piece[] = [], sheets: THREE.Mesh[] = [], solid: THREE.Object3D[] = [], matrix = new THREE.Matrix4()
  const add = (part: Part, owner?: string) => {
    if (![...part.c, ...part.h, ...part.q].every(Number.isFinite) || !(Math.max(...part.h) > 0)) return
    // Metres thick every way is the sky or the city outside, not something a thing can be stuck in.
    if (Math.min(...part.h) > 3) return
    const b = boundsOf(part)
    all.push({ part, owner, min: b.min, max: b.max })
  }
  scene.traverseVisible((o) => {
    if (!(o instanceof THREE.Mesh)) return
    const material = o.material as THREE.Material
    if (!Array.isArray(material) && (!material.visible || (material.transparent && material.opacity < 0.05))) return
    const name = nameOf(o)
    if (name === false) return
    // A whole wall with a picture on it is not writing, and neither is a sheet too small to see.
    if (written(o) && !o.userData.wall) {
      const { width, height } = (o.geometry as THREE.PlaneGeometry).parameters
      if (width > 0.02 && height > 0.02 && height < 2) sheets.push(o)
    }
    if (o.geometry.type === 'PlaneGeometry') return
    solid.push(o)
    if (o instanceof THREE.InstancedMesh) {
      const owners = o.userData.owners as (string | undefined)[] | undefined
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, matrix)
        add(asPart(matrix.premultiply(o.matrixWorld)), owners?.[i] ?? name)
      }
    } else for (const box of pieces(o.geometry)) add(asPart(o.matrixWorld, box), name)
  })

  const faults: Fault[] = []
  const at = (p: number[]) => p.map((n) => +n.toFixed(2))
  const meets = (a: { min: number[]; max: number[] }, b: { min: number[]; max: number[] }, slack = 0) => [0, 1, 2].every((i) => a.min[i] < b.max[i] + slack && b.min[i] < a.max[i] + slack)
  const objects = new Map<string, { parts: Piece[]; min: number[]; max: number[] }>()
  const room: Piece[] = []
  for (const p of all) {
    if (!p.owner) { room.push(p); continue }
    let thing = objects.get(p.owner)
    if (!thing) objects.set(p.owner, (thing = { parts: [], min: [...p.min], max: [...p.max] }))
    thing.parts.push(p)
    for (let i = 0; i < 3; i++) { thing.min[i] = Math.min(thing.min[i], p.min[i]); thing.max[i] = Math.max(thing.max[i], p.max[i]) }
  }
  // Small things on a top that were drawn without a name: each cluster of touching boxes is looked at as one thing.
  const tops = room.filter((r) => r.max[1] > DESK.low && r.max[1] < DESK.high && r.max[0] - r.min[0] >= DESK.side && r.max[2] - r.min[2] >= DESK.side && r.max[1] - r.min[1] < 0.09)
  const small = room.filter((r) => Math.max(...[0, 1, 2].map((i) => r.max[i] - r.min[i])) <= SMALL)
  const standing = small.filter((r) => r.max[1] - r.min[1] >= 0.012 && tops.some((t) => t !== r && Math.abs(r.min[1] - t.max[1]) < 0.006 && (r.min[0] + r.max[0]) / 2 > t.min[0] && (r.min[0] + r.max[0]) / 2 < t.max[0] && (r.min[2] + r.max[2]) / 2 > t.min[2] && (r.min[2] + r.max[2]) / 2 < t.max[2]))
  const taken = new Set<Piece>()
  for (const first of standing) {
    if (taken.has(first)) continue
    const cluster = [first]
    taken.add(first)
    for (let k = 0; k < cluster.length; k++) for (const next of small) if (!taken.has(next) && meets(cluster[k], next, SKIN) && !tops.includes(next)) { taken.add(next); cluster.push(next) }
    const name = `thing at ${first.part.c[0].toFixed(2)}, ${first.part.c[2].toFixed(2)}`
    objects.set(name, { parts: cluster, min: [0, 1, 2].map((i) => Math.min(...cluster.map((p) => p.min[i]))), max: [0, 1, 2].map((i) => Math.max(...cluster.map((p) => p.max[i]))) })
  }
  for (let i = room.length - 1; i >= 0; i--) if (taken.has(room[i])) room.splice(i, 1)
  const named = [...objects]
  const deepest = (a: Piece[], b: Piece[]) => {
    let worst = 0, where: number[] = [], into = ''
    for (const x of a) for (const y of b) {
      if (!meets(x, y, -SKIN)) continue
      const d = depth(x.part, y.part)
      if (d > worst) { worst = d; where = x.part.c; into = `${y.max.map((n, i) => (n - y.min[i]).toFixed(2)).join(' x ')} at ${at(y.part.c).join(' ')}` }
    }
    return { worst, where, into }
  }

  for (let i = 0; i < named.length; i++) {
    const [name, thing] = named[i]
    // Something built into its place ("fitted/...") is meant to reach into what holds it.
    const fitted = name.startsWith('fitted/')
    // Two objects in one another.
    for (let j = 0; j < i; j++) {
      const [other, against] = named[j]
      // Parts of one assembly ("rack/door", "rack/server") are meant to sit in each other.
      if (name.includes('/') && other.split('/')[0] === name.split('/')[0]) continue
      if (!meets(thing, against, -SKIN)) continue
      const { worst, where } = deepest(thing.parts, against.parts)
      if (worst > SKIN) faults.push({ kind: 'through', what: `${name} goes through ${other}`, depth: worst, at: at(where) })
    }
    // Into the room's own boxes. What is under its foot is what it stands on.
    // A strip or a wire, under 1.6 cm two ways, is trim that runs behind or through things, not furniture; and a flat piece, the cap of a rod, has no bulk.
    const near = room.filter((r) => meets(thing, r, -SKIN) && r.max[1] > thing.min[1] + SKIN + 0.002 && [...r.part.h].sort((a, b) => a - b)[1] > 0.008 && Math.min(...r.part.h) > 0.0005)
    const sunk = deepest(thing.parts, near)
    if (!fitted && sunk.worst > SKIN + 0.004) faults.push({ kind: 'furniture', what: `${name} goes into the furniture (${sunk.into})`, depth: sunk.worst, at: at(sunk.where) })
    // Held up by something.
    if (!fitted && thing.min[1] > 0.012) {
      const touching = [...room, ...named.filter((n) => n[0] !== name).flatMap((n) => n[1].parts)].filter((r) => meets(thing, r, 0.008))
      if (!touching.length && !sheets.length) faults.push({ kind: 'floats', what: `${name} floats`, depth: 0, at: at(thing.min) })
      else if (!touching.length) faults.push({ kind: 'floats', what: `${name} touches nothing`, depth: 0, at: at(thing.min) })
      // Standing on a top, it keeps inside its edges.
      const foot = thing.min[1]
      // On another loose thing a little overlap is how a stack looks; the room's own edges are what count.
      const under = touching.filter((r) => !r.owner && Math.abs(r.max[1] - foot) < 0.008 && (r.max[0] - r.min[0]) * (r.max[2] - r.min[2]) > TOP.area)
      if (under.length) {
        // A top made of planks is one top: what matters is the outline of all of them.
        const over = Math.max(Math.min(...under.map((t) => t.min[0])) - thing.min[0], thing.max[0] - Math.max(...under.map((t) => t.max[0])), Math.min(...under.map((t) => t.min[2])) - thing.min[2], thing.max[2] - Math.max(...under.map((t) => t.max[2])))
        if (over > 0.015) faults.push({ kind: 'overhang', what: `${name} hangs over an edge`, depth: over, at: at(thing.min) })
      }
    }
  }

  // Nothing in front of anything written: rays from a hand's breadth out, back to the sheet.
  const ray = new THREE.Raycaster(), q = new THREE.Quaternion(), from = new THREE.Vector3(), normal = new THREE.Vector3()
  for (const sheet of sheets) {
    const { width, height } = (sheet.geometry as THREE.PlaneGeometry).parameters
    normal.set(0, 0, 1).applyQuaternion(sheet.getWorldQuaternion(q))
    const hidden = new Map<string, number>()
    let rays = 0, blocked = 0
    for (let u = 0; u < 9; u++) for (let v = 0; v < 9; v++) {
      from.set((u / 8 - 0.5) * width * 0.9, (v / 8 - 0.5) * height * 0.9, 0).applyMatrix4(sheet.matrixWorld).addScaledVector(normal, 0.25)
      ray.set(from, normal.clone().negate())
      ray.far = 0.249
      rays++
      // A model's own writing sits behind its own frame or glass.
      const own = nameOf(sheet)
      const hit = ray.intersectObjects([...solid, ...sheets.filter((s) => s !== sheet)], false).find((h) => {
        if (((h.object as THREE.Mesh).material as THREE.Material).transparent) return false
        return !own || nameOf(h.object) !== own
      })
      if (!hit) continue
      blocked++
      const owners = hit.object.userData.owners as (string | undefined)[] | undefined
      const who = (hit.instanceId !== undefined ? owners?.[hit.instanceId] : undefined) || nameOf(hit.object) || `a box of the room at ${hit.point.toArray().map((n) => n.toFixed(2)).join(' ')}, ${(0.249 - hit.distance).toFixed(3)} m proud,`
      hidden.set(who, (hidden.get(who) ?? 0) + 1)
    }
    // An eighth of the sheet is a word or two; less is a frame's edge.
    if (blocked < rays / 8) continue
    const who = [...hidden].sort((a, b) => b[1] - a[1])[0][0]
    const where = sheet.getWorldPosition(new THREE.Vector3())
    faults.push({ kind: 'covers', what: `${who} covers ${Math.round((blocked / rays) * 100)}% of the writing (sheet ${width.toFixed(2)} x ${height.toFixed(2)}, facing ${normal.toArray().map((n) => Math.round(n)).join(" ")})`, depth: 0, at: at(where.toArray()) })
  }
  return faults
}
