/**
 * The rooms' side of placement and physics. A room names its tops and describes its loose things; when it has been
 * built, `settle` places them from that description, draws them, and hands the moving ones to the physics.
 * See docs/placement.md.
 */
import { keyName } from '../places/feel'
import * as THREE from 'three'
import { Kit, type Surface } from '../night/kit'
import { pieces } from '../places/loose'
import { own } from '../night/kit'
import { adoptable, keepClear, named, shift } from './adopt'
import { boundsOf, depth, move, union, yawQ, type Part, type Q, type V3 } from './geom'
import { layout, within, type Item, type Kind, type Layout, type Relation, type Support } from './layout'
import { createPhysics, holdsUp, type Physics, type Pose } from './physics'
import { debugView } from './debug'

export type ThingSpec = { rel: Relation; kind?: Kind; mass?: number; friction?: number; name?: string }
/** Draws a thing around its own origin, facing +z: boxes into the builder, anything else into the group. */
export type Draw = (kit: Kit, group: THREE.Group) => void

type Boxes = ReturnType<Kit['contents']>
type Described = ThingSpec & { id: string; draw: Draw }
type Drawn = { spec: Described; kind: Kind; boxes: Boxes; group: THREE.Group; item: Item }

/** Heavier than this is shoved by walking into it, not picked up. */
const LIFT = 6
const REACH = 2.2
const WALKER = 0.22

/**
 * The outline for something that can be used, drawn to what is really there: the solid parts that lie wholly inside
 * the box it is aimed by. Where nothing does, such as a sheet on a wall, the box itself.
 */
export function snug(scene: THREE.Scene) {
  let parts: THREE.Box3[] | undefined
  const found = new WeakMap<THREE.Box3, THREE.Box3>()
  return (aim: THREE.Box3) => {
    let out = found.get(aim)
    if (out) return out
    parts ??= partsOf(scene).map((p) => { const b = boundsOf(p); return new THREE.Box3(new THREE.Vector3(...b.min), new THREE.Vector3(...b.max)) })
    const room = aim.clone().expandByScalar(0.04), all = new THREE.Box3()
    for (const part of parts) if (room.containsBox(part)) all.union(part)
    // A screw or a lamp alone is not the thing: it has to fill a fair share of the box in two directions.
    const size = all.getSize(new THREE.Vector3()), whole = aim.getSize(new THREE.Vector3())
    const fair = !all.isEmpty() && [0, 1, 2].filter((i) => size.getComponent(i) > whole.getComponent(i) * 0.35).length >= 2
    out = fair ? all.expandByScalar(0.008) : aim
    found.set(aim, out)
    return out
  }
}

export class Stage {
  readonly supports: Support[] = []
  readonly described: Described[] = []
  running?: Running

  /** A top that things can stand on, given in the frame of the builder that drew it: its middle, its width and depth. */
  support(id: string, kit: Kit, x: number, y: number, z: number, w: number, d: number) {
    const at = kit.point(x, y, z), across = kit.point(x + 1, y, z).sub(at)
    this.supports.push({ id, at: [at.x, at.y, at.z], yaw: Math.atan2(-across.z, across.x), w, d })
  }

  /** For something the room places itself, such as a thing with its own script: where on a top it can stand. */
  within(id: string, at: [number, number], size: [number, number]) {
    return within(this.supports.find((s) => s.id === id)!, at, size)
  }

  thing(id: string, spec: ThingSpec, draw: Draw) {
    this.described.push({ ...spec, id, draw })
  }

  /** A ready-made prop, described by where it was meant to rest. */
  prop(id: string, made: { group: THREE.Group }, at: [number, number, number], turn = 0, spec: Omit<ThingSpec, 'rel'> = {}) {
    this.thing(id, { ...spec, rel: { rest: at, yaw: turn } }, (_, group) => { group.add(made.group) })
  }
}

/** The stage of a scene, made when first asked for. */
export function stageOf(scene: THREE.Scene): Stage {
  return (scene.userData.stage ??= new Stage()) as Stage
}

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

/** Whether a mesh takes up room: not a person, not something held or already placed. */
function solidMesh(o: THREE.Object3D): o is THREE.Mesh {
  if (!(o as THREE.Mesh).isMesh) return false
  // Boxes that only keep the walker out, or catch the pointer, are not there to be seen or stood on.
  const material = (o as THREE.Mesh).material
  if (!o.visible || (!Array.isArray(material) && !material.visible)) return false
  for (let up: THREE.Object3D | null = o; up; up = up.parent) if (up.userData.person || up.userData.held || up.userData.loose || up.userData.door || up.userData.cable || up.userData.adopted === true) return false
  return true
}

/** The boxes of everything solid under an object, in the space its world matrices are in. */
function partsOf(root: THREE.Object3D): Part[] {
  const out: Part[] = [], matrix = new THREE.Matrix4()
  root.updateMatrixWorld(true)
  root.traverse((o) => {
    if (!solidMesh(o)) return
    if (o instanceof THREE.InstancedMesh) {
      // The builder's boxes, chamfered ones and posts all fill a box one unit on a side.
      for (let i = 0; i < o.count; i++) {
        if (o.userData.adopted?.has?.(i)) continue
        o.getMatrixAt(i, matrix)
        out.push(asPart(matrix.premultiply(o.matrixWorld)))
      }
    } else if (o.geometry.type === 'PlaneGeometry') {
      // A sheet lying on something counts, so nothing is put on top of what is meant to be read. Walls of glass,
      // screens, the floor's shadow and the like do not.
      o.geometry.computeBoundingBox()
      const sheet = o.geometry.boundingBox!.clone().applyMatrix4(o.matrixWorld), size = sheet.getSize(new THREE.Vector3())
      if (size.y < 0.002 && Math.max(size.x, size.z) < 1 && sheet.min.y > 0.1) {
        const c = sheet.getCenter(new THREE.Vector3())
        out.push({ c: [c.x, c.y, c.z], h: [size.x / 2, 0.001, size.z / 2], q: [0, 0, 0, 1] })
      }
    } else for (const box of pieces(o.geometry)) out.push(asPart(o.matrixWorld, box))
  })
  // A box squashed to nothing has no turn to speak of, and would break the physics.
  return out.filter((p) => [...p.c, ...p.h, ...p.q].every(Number.isFinite) && Math.max(...p.h) > 0)
}

/** A place the eye can use something: the box it has to be on. */
export type Usable = { name: string; at: readonly [number, number, number]; box: readonly [number, number, number] }
export type Unseen = { name: string; at: number[]; box: number[]; why: string }

/**
 * Usable places with nothing to see there: no visible thing in the box, only a scrap of one far smaller than the
 * box, or only a loose thing that could be carried off and leave the outline behind.
 */
export function unseen(scene: THREE.Scene, spots: Usable[]): Unseen[] {
  scene.updateMatrixWorld(true)
  const cache = new Map<THREE.BufferGeometry, THREE.Box3[]>(), seen: { box: THREE.Box3; loose: boolean }[] = []
  const matrix = new THREE.Matrix4()
  scene.traverseVisible((o) => {
    if (!(o instanceof THREE.Mesh)) return
    const material = o.material as THREE.Material | THREE.Material[]
    if (!Array.isArray(material) && (!material.visible || (material.transparent && material.opacity < 0.05))) return
    let loose = false
    for (let up: THREE.Object3D | null = o; up; up = up.parent) {
      if (up.userData.held) return
      loose ||= !!up.userData.loose
    }
    let own = cache.get(o.geometry)
    if (!own) cache.set(o.geometry, (own = pieces(o.geometry)))
    const many = o instanceof THREE.InstancedMesh ? o.count : 1
    for (let i = 0; i < many; i++) {
      if (o instanceof THREE.InstancedMesh) { o.getMatrixAt(i, matrix); matrix.premultiply(o.matrixWorld) } else matrix.copy(o.matrixWorld)
      for (const piece of own) seen.push({ box: piece.clone().applyMatrix4(matrix), loose })
    }
  })
  const out: Unseen[] = []
  for (const spot of spots) {
    const aim = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...spot.at), new THREE.Vector3(...spot.box))
    // What is mostly inside the box, or runs through it, is what the box is about.
    const grown = aim.clone().expandByScalar(0.02), all = new THREE.Box3(), still = new THREE.Box3()
    const size = new THREE.Vector3(), part = new THREE.Vector3()
    for (const { box, loose } of seen) {
      if (!box.intersectsBox(aim)) continue
      const inside = box.clone().intersect(grown)
      box.getSize(size)
      inside.getSize(part)
      const share = [0, 1, 2].reduce((s, i) => s * (size.getComponent(i) > 1e-4 ? part.getComponent(i) / size.getComponent(i) : 1), 1)
      if (share < 0.5) continue
      all.union(inside)
      if (!loose) still.union(inside)
    }
    const longest = (b: THREE.Box3) => (b.isEmpty() ? 0 : Math.max(...b.getSize(size).toArray()))
    const asked = Math.max(...spot.box)
    const why = longest(all) === 0 ? 'nothing there' : longest(all) < asked * 0.35 ? `only ${longest(all).toFixed(2)} m of something in a ${asked.toFixed(2)} m box` : longest(still) < asked * 0.35 ? 'only a thing that can be carried off' : ''
    if (why) out.push({ name: spot.name, at: [...spot.at], box: [...spot.box], why })
  }
  return out
}

/** A keyboard somebody types on: the middle of it on its surface, and how it is turned. */
export type Keyboard = { at: [number, number, number]; yaw: number }

/**
 * Everyone who is typing has both hands within a couple of centimetres of a keyboard that is there to be seen.
 */
export function typists(scene: THREE.Scene): Unseen[] {
  const keyboards: Keyboard[] = scene.userData.keyboards ?? [], out: Unseen[] = []
  scene.traverseVisible((o) => {
    const state = o.userData.typist?.() as { pose: string; tips: number[][] } | undefined
    if (state?.pose !== 'type') return
    for (const [i, [x, y, z]] of state.tips.entries()) {
      const off = keyboards.map((k) => {
        const dx = x - k.at[0], dz = z - k.at[2], cos = Math.cos(k.yaw), sin = Math.sin(k.yaw)
        const across = dx * cos - dz * sin, along = dx * sin + dz * cos, above = y - (k.at[1] + 0.026)
        return { k, far: Math.hypot(Math.max(0, Math.abs(across) - 0.23), Math.max(0, Math.abs(along) - 0.08), above) }
      }).sort((a, b) => a.far - b.far)[0]
      if (!off || off.far > 0.022) out.push({ name: o.name, at: [x, y, z], box: [0, 0, 0], why: `${i ? 'right' : 'left'} hand is ${off ? `${(off.far * 100).toFixed(1)} cm from the keys` : 'typing with no keyboard'}` })
    }
  })
  return out.concat(unseen(scene, keyboards.map((k) => ({ name: 'keyboard', at: [k.at[0], k.at[1] + 0.012, k.at[2]], box: [0.3, 0.05, 0.3] }))))
}

/**
 * Faces of different colours lying in the same plane, which flicker against each other, and floor details that
 * something solid stands on top of.
 */
export function flicker(scene: THREE.Scene): Unseen[] {
  scene.updateMatrixWorld(true)
  const boxes: { box: THREE.Box3; color: string; turned: boolean; sheet: boolean }[] = []
  const matrix = new THREE.Matrix4(), color = new THREE.Color(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3()
  const straight = () => [q.x, q.y, q.z, q.w].every((v) => [0, Math.SQRT1_2, 1].some((r) => Math.abs(Math.abs(v) - r) < 1e-3))
  scene.traverseVisible((o) => {
    if (!(o instanceof THREE.Mesh)) return
    for (let up: THREE.Object3D | null = o; up; up = up.parent) if (up.userData.person || up.userData.held || up.userData.loose) return
    const material = o.material as THREE.MeshStandardMaterial
    if (!material.visible || material.transparent) return
    if (o instanceof THREE.InstancedMesh && /^Box/.test(o.geometry.type)) {
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, matrix)
        matrix.premultiply(o.matrixWorld).decompose(p, q, s)
        if (o.instanceColor) o.getColorAt(i, color)
        else color.copy(material.color)
        boxes.push({ box: new THREE.Box3(new THREE.Vector3(-0.5, -0.5, -0.5), new THREE.Vector3(0.5, 0.5, 0.5)).applyMatrix4(matrix), color: color.getHexString(), turned: !straight(), sheet: false })
      }
    } else if (o.geometry.type === 'PlaneGeometry') {
      o.matrixWorld.decompose(p, q, s)
      o.geometry.computeBoundingBox()
      boxes.push({ box: o.geometry.boundingBox!.clone().applyMatrix4(o.matrixWorld), color: `sheet ${o.id}`, turned: !straight(), sheet: true })
    }
  })
  const out: Unseen[] = [], seen = new Set<string>()
  const report = (at: THREE.Vector3, why: string) => {
    const key = at.toArray().map((n) => n.toFixed(1)).join()
    if (!seen.has(key)) out.push({ name: 'surface', at: at.toArray(), box: [0, 0, 0], why })
    seen.add(key)
  }
  const solid = boxes.filter((b) => !b.sheet)
  for (let i = 0; i < boxes.length; i++) {
    const a = boxes[i]
    if (a.turned) continue
    for (let j = i + 1; j < boxes.length; j++) {
      const b = boxes[j]
      if (b.turned || a.color === b.color || !a.box.intersectsBox(b.box)) continue
      for (let axis = 0; axis < 3; axis++) for (const side of ['min', 'max'] as const) {
        const d = a.box[side].getComponent(axis)
        if (Math.abs(d - b.box[side].getComponent(axis)) > 0.0006) continue
        const over = a.box.clone().intersect(b.box), size = over.getSize(new THREE.Vector3()).toArray()
        const area = size.reduce((all, v, k) => (k === axis ? all : all * v), 1)
        if (area < 0.004) continue
        // A face with something against it is never seen.
        const at = over.getCenter(new THREE.Vector3())
        at.setComponent(axis, d + (side === 'max' ? 0.002 : -0.002))
        if (at.y < 0 || solid.some((c) => !c.turned && c.box.containsPoint(at))) continue
        { const of = (c: (typeof boxes)[number]) => `${c.box.getSize(new THREE.Vector3()).toArray().map((n) => n.toFixed(2)).join("x")} ${c.color}`; report(at, `two faces in one plane, ${area.toFixed(3)} m2: ${"xyz"[axis]} ${side}, ${of(a)} and ${of(b)}`) }
      }
    }
    // A grate or a painted mark flat on the floor, with something standing on it.
    const flat = a.box.max.y < 0.01 && a.box.max.y > -0.001 && a.box.max.y - a.box.min.y < 0.006 && a.box.max.x - a.box.min.x < 1.2
    if (!flat) continue
    const at = a.box.getCenter(new THREE.Vector3()).setY(0.02)
    if (solid.some((c) => c.box.min.y < 0.01 && c.box.max.y > 0.1 && c.box.max.x - c.box.min.x > 0.15 && c.box.max.z - c.box.min.z > 0.15 && c.box.containsPoint(at))) report(at, 'a floor detail under something standing on it')
  }
  // A flight of steps has to arrive somewhere: a landing at its own height, with room to stand on it.
  for (const stair of (scene.userData.stairs ?? []) as { landing: [number, number, number] }[]) {
    const [x, y, z] = stair.landing, at = new THREE.Vector3(x, y - 0.02, z)
    if (!solid.some((b) => b.box.containsPoint(at))) report(at, 'stairs with no landing at their top')
    const room = new THREE.Box3(new THREE.Vector3(x - 0.25, y + 0.05, z - 0.25), new THREE.Vector3(x + 0.25, y + 1.8, z + 0.25))
    if (solid.some((b) => b.box.intersectsBox(room))) report(at, 'stairs that end without headroom')
  }
  return out
}

function draw(spec: Described): Drawn {
  const kit = new Kit(), group = new THREE.Group()
  own(spec.id, () => spec.draw(kit, group))
  group.userData.object = spec.id
  const boxes = kit.contents()
  const parts = [...boxes.values()].flat().map((b) => asPart(b.matrix)).concat(partsOf(group))
  const kind = spec.kind ?? 'dynamic'
  return { spec, kind, boxes, group, item: { id: spec.id, parts, rel: spec.rel, kind, mass: spec.mass, friction: spec.friction } }
}

/** A soft dark patch that follows a thing about the floor. */
let patchTexture: THREE.CanvasTexture | undefined
function patch() {
  if (!patchTexture) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const g = canvas.getContext('2d')!, fade = g.createRadialGradient(32, 32, 6, 32, 32, 32)
    fade.addColorStop(0, '#000000cc')
    fade.addColorStop(1, '#00000000')
    g.fillStyle = fade
    g.fillRect(0, 0, 64, 64)
    patchTexture = new THREE.CanvasTexture(canvas)
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: patchTexture, transparent: true, depthWrite: false, opacity: 0.5 }))
  mesh.rotation.x = -Math.PI / 2
  return mesh
}

type Live = Drawn & { pos: V3; q: Q; instances: { mesh: THREE.InstancedMesh; index: number; local: THREE.Matrix4 }[]; shade?: THREE.Mesh }

export type Running = ReturnType<typeof settle>

/**
 * Sheets meant to hang on a wall or a board that stand a little off it are brought back to it: a poster, a sign, a
 * notice. One already touching, and one with nothing near behind it, is left alone.
 */
function hang(scene: THREE.Scene, statics: Part[]) {
  const q = new THREE.Quaternion(), behind = new THREE.Vector3(), at = new THREE.Vector3()
  for (const o of scene.children) {
    if (!(o instanceof THREE.Mesh) || o.geometry.type !== 'PlaneGeometry') continue
    const { width, height } = (o.geometry as THREE.PlaneGeometry).parameters
    behind.set(0, 0, -1).applyQuaternion(o.getWorldQuaternion(q))
    if (Math.abs(behind.y) > 0.1 || width > 2 || height > 1.5) continue
    const gap = (d: number) => {
      at.copy(o.position).addScaledVector(behind, d)
      const probe: Part = { c: [at.x, at.y, at.z], h: [width / 4, height / 4, 0.001], q: [q.x, q.y, q.z, q.w] }
      return statics.some((p) => depth(probe, p) > 0)
    }
    let d = 0
    while (d <= 0.06 && !gap(d)) d += 0.002
    if (d > 0.012 && d <= 0.06) o.position.addScaledVector(behind, d - 0.005)
  }
}

/**
 * Places a built scene's things and starts their physics. Call after the room's own boxes are built and before the
 * walking plan and the floor shadows are worked out, so that fixed things count in both.
 */
export function settle(scene: THREE.Scene, host?: HTMLElement) {
  const stage = stageOf(scene)
  const drawn = stage.described.map(draw)
  const found = named(scene)
  const small = adoptable(found, partsOf(scene))
  // What the engine is to place is left out of the room it is placed in.
  for (const thing of small) {
    for (const group of thing.groups) group.userData.adopted = true
    for (const { mesh, index } of thing.instances) (mesh.userData.adopted ??= new Set<number>()).add(index)
  }
  const statics = partsOf(scene)
  hang(scene, statics)
  const result: Layout = layout([...small.map((s) => s.item), ...drawn.map((d) => d.item)], stage.supports, [...statics, ...keepClear(scene)])
  /** How far each named thing was moved, for whatever points at it. */
  const movedBy: Record<string, V3> = {}
  for (const thing of small) {
    const to = result.placed.get(thing.item.id)
    const by = to && shift(thing, to.pos)
    if (by) movedBy[thing.name] = by
    for (const group of thing.groups) delete group.userData.adopted
    // It is part of the room again, where it now is.
    for (const { mesh } of thing.instances) delete mesh.userData.adopted
    statics.push(...(to?.parts ?? []))
  }
  scene.userData.moved = movedBy
  for (const problem of result.problems) console.warn(`placement: ${problem.id} ${problem.detail}`)

  const placedDrawn = drawn.filter((d) => result.placed.has(d.spec.id))
  const live = new Map<string, Live>()
  const still = new Map<Surface, Boxes extends Map<Surface, infer L> ? L : never>()
  const loose = new Map<Surface, Boxes extends Map<Surface, infer L> ? L : never>()
  const owners = new Map<object, { thing: Live; local: THREE.Matrix4 }>()
  const world = new THREE.Matrix4(), fixed: Part[] = []
  for (const d of placedDrawn) {
    const at = result.placed.get(d.spec.id)!
    const q = yawQ(at.yaw)
    const thing: Live = { ...d, pos: at.pos, q, instances: [] }
    world.compose(new THREE.Vector3(...at.pos), new THREE.Quaternion(...q), new THREE.Vector3(1, 1, 1))
    const into = d.kind === 'dynamic' ? loose : still
    for (const [surface, list] of d.boxes) {
      let target = into.get(surface)
      if (!target) into.set(surface, (target = []))
      for (const box of list) {
        const placed = { ...box, matrix: world.clone().multiply(box.matrix) }
        target.push(placed)
        if (d.kind === 'dynamic') owners.set(placed, { thing, local: box.matrix })
      }
    }
    if (d.group.children.length) {
      d.group.position.set(...at.pos)
      d.group.quaternion.set(...q)
      if (d.kind === 'dynamic') d.group.userData.loose = true
      scene.add(d.group)
    }
    if (d.kind === 'dynamic') live.set(d.spec.id, thing)
    else fixed.push(...at.parts)
  }
  if (still.size) new Kit(still).build(scene)
  if (loose.size) {
    new Kit(loose).build(scene, true, (mesh, boxes) => {
      mesh.userData.loose = true
      // It is left out of the walking plan, and moves, so it cannot be culled by where it started.
      mesh.userData.gate = true
      mesh.frustumCulled = false
      boxes.forEach((box, index) => {
        const owner = owners.get(box)!
        owner.thing.instances.push({ mesh, index, local: owner.local })
      })
    })
  }
  for (const thing of live.values()) {
    if (union(result.placed.get(thing.spec.id)!.parts).min[1] > 0.05) continue
    thing.shade = patch()
    thing.shade.userData.loose = true
    scene.add(thing.shade)
    shade(thing)
  }

  function bounds(thing: Live) {
    return union(thing.item.parts.map((p) => move(p, thing.pos, thing.q)))
  }
  function shade(thing: Live) {
    if (!thing.shade) return
    const b = bounds(thing)
    thing.shade.position.set((b.min[0] + b.max[0]) / 2, 0.015, (b.min[2] + b.max[2]) / 2)
    thing.shade.scale.set((b.max[0] - b.min[0]) * 1.3, (b.max[2] - b.min[2]) * 1.3, 1)
    thing.shade.visible = b.min[1] < 0.3
  }
  const matrix = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1)
  function show(thing: Live, pose: Pose) {
    thing.pos = pose.pos
    thing.q = pose.q
    matrix.compose(new THREE.Vector3(...pose.pos), new THREE.Quaternion(...pose.q), one)
    for (const { mesh, index, local } of thing.instances) {
      mesh.setMatrixAt(index, new THREE.Matrix4().multiplyMatrices(matrix, local))
      mesh.instanceMatrix.needsUpdate = true
    }
    thing.group.position.set(...pose.pos)
    thing.group.quaternion.set(...pose.q)
    shade(thing)
  }

  let physics: Physics | undefined, gone = false, unshaded = 0, stale = false
  const ready = !live.size ? Promise.resolve() : createPhysics([...statics, ...fixed], [...live.values()].map((t) => ({ id: t.spec.id, parts: t.item.parts, pos: t.pos, q: t.q, mass: t.spec.mass, friction: t.spec.friction })))
    .then((made) => { if (gone) made.dispose(); else physics = made })

  // The one line that says what can be picked up.
  const label = host && live.size ? document.createElement('div') : undefined
  if (label && host) {
    label.className = 'pointer-events-none absolute bottom-24 left-1/2 -translate-x-1/2 rounded-md bg-black/60 px-3 py-1 text-sm text-white'
    label.hidden = true
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative'
    host.append(label)
  }
  const ray = new THREE.Raycaster(), middle = new THREE.Vector2(), hit = new THREE.Vector3(), box = new THREE.Box3()
  const forward = new THREE.Vector3()
  let aimed: Live | undefined, solid: THREE.Object3D[] | undefined
  const carry = (camera: THREE.Camera): V3 => {
    camera.getWorldDirection(forward)
    return [camera.position.x + forward.x * 0.75, Math.max(0.15, camera.position.y - 0.18 + forward.y * 0.75), camera.position.z + forward.z * 0.75]
  }
  /** The loose thing under the middle of the view, if nothing solid is in front of it. */
  const look = (camera: THREE.Camera) => {
    solid ??= scene.children.filter((o) => o instanceof THREE.InstancedMesh && !o.userData.loose && !o.userData.seeThrough)
    ray.setFromCamera(middle, camera)
    let best: Live | undefined, far = REACH
    for (const thing of live.values()) {
      // Too heavy to carry, unless it has fallen and only wants standing up.
      if ((thing.spec.mass ?? 1) > LIFT && !physics?.tipped(thing.spec.id)) continue
      const b = bounds(thing)
      box.min.set(...b.min)
      box.max.set(...b.max)
      if (!ray.ray.intersectBox(box, hit)) continue
      const d = hit.distanceTo(camera.position)
      if (d >= far) continue
      const front = ray.intersectObjects(solid, false)[0]
      if (front && front.distance < d - 0.05) continue
      far = d
      best = thing
    }
    return best
  }

  let debug: ReturnType<typeof debugView> | undefined
  const debugging = () => {
    if (debug) { debug.dispose(); debug = undefined } else debug = debugView(scene, host, { layout: result, things: () => [...live.values()].map((t) => ({ id: t.spec.id, kind: t.kind, bounds: bounds(t), at: t.pos })), fixed: () => fixed, physics: () => physics })
  }
  if (import.meta.env.DEV && new URLSearchParams(location.search).get('debug') === 'physics') debugging()

  const running = {
    layout: result,
    /** The room's boxes as they stand now, loose things too, for anything that simulates on its own. */
    statics: (): Part[] => [...statics, ...fixed, ...[...live.values()].flatMap((t) => t.item.parts.map((p) => move(p, t.pos, t.q)))],
    /** Done when the physics has taken over. */
    ready,
    /** Every frame. Says whether anything moved, so shadows that are only drawn on demand can be. */
    update(seconds: number, camera: THREE.Camera, renderer: THREE.WebGLRenderer, busy = false) {
      debug?.update()
      if (!physics) return
      if (physics.holding()) {
        if (busy) physics.release()
        else physics.drag(carry(camera))
      }
      const moved = physics.step(seconds)
      for (const id of moved) show(live.get(id)!, physics.drawn(id))
      // Shadows are dear to redraw: now and then while things move, and once when they come to rest.
      if (moved.length) {
        stale = true
        // By the clock, since a faster screen moves them more often.
        if ((unshaded += seconds) >= 0.13) { unshaded = 0; renderer.shadowMap.needsUpdate = true }
      } else if (stale) {
        stale = false
        renderer.shadowMap.needsUpdate = true
      }
      if (!label) return
      aimed = busy || physics.holding() ? undefined : look(camera)
      const name = aimed && (aimed.spec.name ?? aimed.spec.id)
      label.hidden = busy || (!name && !physics.holding())
      const text = physics.holding() ? `${keyName('f')} · put down` : !name ? '' : physics.tipped(aimed!.spec.id) ? `${keyName('e')} · stand up ${name}` : `${keyName('f')} · pick up ${name}`
      if (label.textContent !== text) label.textContent = text
    },
    /** A key the place did not use for itself. */
    key(name: string, camera: THREE.Camera) {
      if ((name === 'e' || name === 'f') && physics && !physics.holding()) {
        const fallen = look(camera)
        if (fallen && physics.tipped(fallen.spec.id)) { physics.right(fallen.spec.id); return true }
      }
      if (name === 'f' && physics) {
        if (physics.holding()) physics.release()
        else {
          const thing = look(camera)
          if (thing) physics.grab(thing.spec.id, carry(camera))
        }
        return true
      }
      if (import.meta.env.DEV && name === '`') { debugging(); return true }
      if (debug && name === 'r') { running.reset(); return true }
      return false
    },
    /**
     * The walker stepped from (x, z) to `at`, and shoves whatever loose is in the way. True if the step has to be
     * undone: only something big does that. Small things are knocked aside and the walker goes on.
     */
    bump(at: { x: number; z: number }, x: number, z: number) {
      if (!physics) return false
      let held = false
      for (const thing of live.values()) {
        if (physics.holding() === thing.spec.id) continue
        const b = bounds(thing)
        const solid = holdsUp(thing.spec.mass ?? 1, b)
        // What is up on the furniture is left there; the furniture stops the walker.
        if (b.min[1] > (solid ? 0.6 : 0.3)) continue
        const far = (px: number, pz: number) => Math.hypot(Math.max(b.min[0] - px, 0, px - b.max[0]), Math.max(b.min[2] - pz, 0, pz - b.max[2]))
        const now = far(at.x, at.z)
        if (now >= WALKER || now >= far(x, z) - 1e-6) continue
        const dx = at.x - x, dz = at.z - z, length = Math.hypot(dx, dz) || 1
        const speed = solid ? 0.9 : 1.6
        physics.push(thing.spec.id, (dx / length) * speed, (dz / length) * speed, !solid)
        held ||= solid
      }
      return held
    },
    reset() {
      physics?.reset()
      if (physics) for (const [id, thing] of live) show(thing, physics.pose(id))
      stale = true
    },
    /** For the tests: where each moving thing is now. */
    poses: () => Object.fromEntries([...live].map(([id, t]) => [id, { pos: t.pos, q: t.q }])),
    wake: () => physics?.wake(),
    busy: () => physics?.busy() ?? false,
    grab: (id: string, camera: THREE.Camera) => physics?.grab(id, carry(camera)),
    release: () => physics?.release(),
    debug: debugging,
    /** Pairs of things that are inside one another now, for the tests. */
    crossed() {
      const all = [...live.values()].map((t) => ({ id: t.spec.id, parts: t.item.parts.map((p) => move(p, t.pos, t.q)) }))
      const out: [string, string, number][] = []
      for (let i = 0; i < all.length; i++) {
        for (let j = 0; j < i; j++) {
          let worst = 0
          for (const a of all[i].parts) for (const b of all[j].parts) if ([0, 1, 2].every((k) => boundsOf(a).min[k] < boundsOf(b).max[k] && boundsOf(b).min[k] < boundsOf(a).max[k])) worst = Math.max(worst, depth(a, b))
          if (worst > 0.008) out.push([all[i].id, all[j].id, worst])
        }
      }
      return out
    },
    dispose() {
      gone = true
      debug?.dispose()
      physics?.dispose()
      physics = undefined
      label?.remove()
    },
  }
  stage.running = running
  return running
}
