import * as THREE from 'three'
import { Kit, panel, random } from '../night/kit'
import { depth, facade, floorBase, lobby, storey, tally, wall, width, type Floor, type Pane, type Wall } from './layout'
import { glowTexture, motif, signTexture, skyTexture, variants, windowTexture, type Look, type Motif } from './textures'

export type Hit = { kind: 'pane'; floor: number; pane: Pane; x: number; y: number } | { kind: 'floor'; floor: number } | { kind: 'lobby' }

/** Where on the screen, in CSS pixels, each floor's left end is, and the doors of the lobby. */
export type Anchors = { floors: { x: number; y: number }[]; lobby: { x: number; y: number } }

/** The opened floor is flat to the camera, so one scale and one offset place every button over its window. */
export type Placed = { scale: number; left: number; top: number; max: number }

const front = 0.02
/** Sky left above an opened floor. */
const lead = 1.6

const unit = new THREE.PlaneGeometry(1, 1)

type Paint = (look: Look, kind: Motif, variant: number) => THREE.Texture

/** Every window, one instanced mesh for each picture, and the light round the lit ones. */
function windows(panes: Pane[], at: (p: Pane) => THREE.Vector3, paint: Paint, glow: THREE.Texture) {
  const group = new THREE.Group()
  const lists = new Map<THREE.Texture, THREE.Matrix4[]>()
  const lights: { matrix: THREE.Matrix4; colour: THREE.Color }[] = []
  const flat = new THREE.Quaternion()
  const rng = random(11)
  const add = (look: Look, kind: Motif, v: number, x: number, y: number, z: number, w: number, h: number) => {
    const key = paint(look, kind, v)
    let list = lists.get(key)
    if (!list) lists.set(key, (list = []))
    list.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), flat, new THREE.Vector3(w, h, 1)))
  }
  const light = (x: number, y: number, z: number, w: number, h: number, colour: number) => lights.push({
    matrix: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), flat, new THREE.Vector3(w, h, 1)), colour: new THREE.Color(colour),
  })
  for (const pane of panes) {
    const p = at(pane), v = Math.floor(rng() * variants)
    const { done, begun, total } = tally(pane.items)
    const kind = motif(pane.items[0].group)
    if (total === 1) {
      const look = pane.items[0].state
      add(look, kind, v, p.x, p.y, p.z, pane.w, pane.h)
      if (look !== 'new') light(p.x, p.y, p.z - 0.005, pane.w * 2.1, pane.h * 1.9, look === 'done' ? 0x6e4e22 : 0x6a2f06)
      continue
    }
    // One window for several items fills from the bottom: lit for what is done, amber above for what is begun.
    add('new', kind, v, p.x, p.y, p.z, pane.w, pane.h)
    let from = p.y - pane.h / 2
    for (const [look, share] of [['done', done / total], ['begun', begun / total]] as const) {
      if (!share) continue
      const h = pane.h * share
      add(look, kind, v, p.x, from + h / 2, p.z + 0.004, pane.w, h)
      light(p.x, from + h / 2, p.z - 0.005, pane.w * 2.1, h * 1.9, look === 'done' ? 0x6e4e22 : 0x6a2f06)
      from += h
    }
  }
  for (const [texture, list] of lists) {
    const mesh = new THREE.InstancedMesh(unit, new THREE.MeshBasicMaterial({ map: texture, fog: false }), list.length)
    list.forEach((m, i) => mesh.setMatrixAt(i, m))
    mesh.computeBoundingSphere()
    group.add(mesh)
  }
  if (lights.length) {
    const mesh = new THREE.InstancedMesh(unit, new THREE.MeshBasicMaterial({ map: glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), lights.length)
    lights.forEach((l, i) => { mesh.setMatrixAt(i, l.matrix); mesh.setColorAt(i, l.colour) })
    mesh.computeBoundingSphere()
    mesh.renderOrder = 1
    group.add(mesh)
  }
  return group
}

function dispose(object: THREE.Object3D) {
  object.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    if (o.geometry !== unit) o.geometry.dispose()
    ;(o.material as THREE.Material).dispose()
    if (o instanceof THREE.InstancedMesh) o.dispose()
  })
}

/** An opened floor as a piece of the building: a slab under each storey, walls between the rooms and a sign in each. */
function closeUp(kit: Kit, laid: Wall, left: number, top: number) {
  const trim = 0x55627e, stone = 0x39435a, dark = 0x1b2234
  const w = laid.width
  kit.box(0, lobby, -1.7, w + 0.6, laid.height, 3, 0x2b344a)
  for (const bay of laid.bays) {
    const middle = left + bay.x + bay.w / 2
    kit.box(middle, top - bay.y - bay.h, -0.17, bay.w - 0.2, bay.h, 0.06, 0x333e58, { jitter: 0.16 })
    kit.box(middle, top - bay.y - 0.82, -0.08, bay.w - 0.6, 0.6, 0.1, dark)
    kit.box(middle, top - bay.y - 0.86, 0, bay.w - 0.6, 0.04, 0.16, trim)
    if (bay.x > 0) kit.box(left + bay.x, top - bay.y - bay.h, 0.1, 0.24, bay.h, 0.5, stone)
  }
  for (const y of laid.floors) {
    kit.box(0, top - y - 0.11, -0.5, w + 1, 0.22, 2, trim)
    kit.box(0, top - y - 0.19, 0.52, w + 0.8, 0.08, 0.12, dark)
  }
  for (const side of [-1, 1]) kit.box(side * (w / 2 + 0.3), 0, 0.05, 0.55, top + 0.45, 0.7, trim)
  for (const p of laid.panes) {
    kit.box(left + p.x, top - p.y - p.h / 2 - 0.09, 0.02, p.w + 0.16, 0.07, 0.3, trim, { jitter: 0.1 })
    kit.box(left + p.x, top - p.y + p.h / 2 + 0.02, -0.02, p.w + 0.08, 0.06, 0.14, dark)
  }
  // It still stands on its lobby.
  kit.box(0, 0, -1.7, w + 0.6, lobby, 3, stone)
  for (let x = -w / 2 + 1.4; x < w / 2 - 0.8; x += 2.2) kit.box(x, 0.5, -0.17, 1.8, lobby - 1.2, 0.06, 0x3a2f24, { surface: 'glow', jitter: 0.35 })
}

/** The street and the town go in `scene`; our own building in `tower`, which makes way for an opened floor. */
function town(scene: THREE.Scene, tower: THREE.Group, floors: Floor[], panes: Pane[][], glow: THREE.Texture) {
  const kit = new Kit(), street = new Kit()
  const rng = random(5)
  const top = floorBase(floors.length)
  const stone = 0x39435a, trim = 0x55627e, dark = 0x262e40

  // The body stands just behind the windows, with a ledge between floors and a pier at each end.
  kit.box(0, 0, -depth / 2 - 0.15, width, top, depth, stone, { jitter: 0.02 })
  for (let i = 0; i <= floors.length; i++) {
    kit.box(0, floorBase(i) - 0.12, -depth / 2, width + 0.7, 0.24, depth + 0.6, trim)
    kit.box(0, floorBase(i) - 0.2, 0.2, width + 0.5, 0.08, 0.3, dark)
  }
  for (const side of [-1, 1]) kit.box(side * (width / 2 - 0.2), 0, 0.12, 0.55, top + 0.4, 0.4, trim)
  // Sills, heads and the posts between windows give the front its depth.
  panes.forEach((list) => {
    for (const p of list) {
      kit.box(p.x, p.y - p.h / 2 - 0.09, 0.09, p.w + 0.14, 0.07, 0.2, trim, { jitter: 0.1 })
      kit.box(p.x, p.y + p.h / 2 + 0.01, 0.05, p.w + 0.06, 0.05, 0.1, dark)
    }
  })
  // The side of the building has its own unlit windows, so that it reads as a solid block.
  for (let i = 0; i < floors.length; i++)
    for (let z = -1.2; z > -depth + 0.8; z -= 1.7)
      for (const side of [-1, 1]) kit.box(side * (width / 2 + 0.02), floorBase(i) + 0.7, z, 0.08, 1.8, 0.9, 0x131c30, { surface: 'satin', jitter: 0.25 })

  // The lobby: tall glass, a canopy and the doors.
  for (let x = -width / 2 + 1.4; x < width / 2 - 1; x += 2.2) {
    if (Math.abs(x) < 3.4) continue
    kit.box(x, 0.5, 0.02, 1.8, 2.9, 0.06, 0x3a2f24, { surface: 'glow', jitter: 0.35 })
    kit.box(x, 0.5, 0.07, 0.07, 2.9, 0.05, dark)
  }
  kit.box(0, 0, 0.02, 4.6, 3.2, 0.06, 0xd9a866, { surface: 'glow', power: 0.85 })
  for (const x of [-2.3, -0.75, 0.75, 2.3]) kit.box(x, 0, 0.09, 0.12, 3.2, 0.08, dark, { surface: 'metal' })
  kit.box(0, 3.25, 1.0, 6.4, 0.18, 2.1, trim, { surface: 'satin' })
  kit.box(0, 3.21, 1.0, 5.8, 0.05, 1.7, 0xffdca8, { surface: 'glow', power: 0.7 })
  for (const x of [-3, 3]) kit.box(x, 0, 1.9, 0.12, 3.25, 0.12, dark, { surface: 'metal' })

  // The roof: parapet, plant, tank and mast.
  for (const [x, z, w, d] of [[0, 0, width, 0.3], [0, -depth, width, 0.3], [-width / 2, -depth / 2, 0.3, depth], [width / 2, -depth / 2, 0.3, depth]])
    kit.box(x, top + 0.1, z, w, 0.6, d, trim)
  for (let i = 0; i < 7; i++) kit.box(-12 + rng() * 9, top + 0.12, -2 - rng() * 7, 0.8 + rng() * 1.2, 0.4 + rng() * 0.5, 0.8 + rng(), 0x4a546a, { surface: 'metal', jitter: 0.3 })
  for (const x of [9.4, 11.6]) for (const z of [-6, -4]) kit.box(x, top + 0.1, z, 0.14, 1.2, 0.14, dark)
  kit.box(10.5, top + 1.3, -5, 2.9, 1.9, 2.9, 0x6a5442, { jitter: 0.1 })
  kit.box(10.5, top + 3.2, -5, 2.4, 0.3, 2.4, 0x453629)
  kit.box(-13, top + 0.1, -7, 0.12, 4.4, 0.12, trim, { surface: 'metal' })
  kit.box(-13, top + 4.5, -7, 0.22, 0.22, 0.22, 0xff5a48, { surface: 'glow', power: 2 })

  kit.build(tower, false)

  // Ground, pavement, kerb, road and its markings.
  street.box(0, -0.6, 0, 400, 0.4, 300, 0x0d121e)
  street.box(0, -0.2, 1.8, width + 12, 0.2, 7, 0x303848, { jitter: 0.05 })
  for (let x = -20; x <= 20; x += 1.6) street.box(x, -0.01, 1.8, 0.03, 0.02, 7, 0x222a38)
  street.box(0, -0.2, 8.6, 160, 0.06, 6.4, 0x141925)
  for (let x = -60; x <= 60; x += 4) street.box(x, -0.13, 8.6, 1.8, 0.02, 0.14, 0x8f8a68)

  const lamps: THREE.Vector3[] = []
  for (const x of [-17.5, -8, 8, 17.5]) {
    street.box(x, 0, 4.7, 0.14, 3.6, 0.14, dark, { surface: 'metal' })
    street.box(x, 3.6, 4.5, 0.24, 0.16, 0.7, dark, { surface: 'metal' })
    street.box(x, 3.52, 4.3, 0.2, 0.08, 0.3, 0xffd796, { surface: 'glow', power: 1.6 })
    lamps.push(new THREE.Vector3(x, 3.5, 4.35))
  }
  for (const x of [-19, -13.5, 13.5, 19]) {
    street.box(x, 0, 2.6, 1.2, 0.5, 1.2, 0x3b4356)
    street.box(x, 0.5, 2.6, 0.95, 0.8, 0.95, 0x24402f, { jitter: 0.3 })
    street.box(x, 1.3, 2.6, 0.6, 0.45, 0.6, 0x2c4c37, { jitter: 0.3 })
  }

  // Neighbours: plain dark blocks with a few small windows, further off and lower than ours.
  for (let i = 0; i < 46; i++) {
    const side = i % 2 ? 1 : -1
    const w = 4 + rng() * 6, x = side * (width / 2 + 7 + rng() * 55), z = -6 - rng() * 45
    const h = 4 + rng() * Math.max(6, top * 0.75)
    street.box(x, 0, z, w, h, 5 + rng() * 4, 0x151c2e, { jitter: 0.25 })
    for (let n = 0; n < w * h / 9; n++)
      street.box(x - w / 2 + 0.6 + Math.floor(rng() * (w - 1)), 0.8 + Math.floor(rng() * (h - 1.6)), z + 4.6, 0.3, 0.42, 0.05, rng() < 0.7 ? 0x8a7750 : 0x4f6488, { surface: 'glow', power: 0.5 + rng() * 0.4 })
  }
  for (let i = 0; i < 260; i++) street.box((rng() - 0.5) * 320, 8 + rng() * 110, -140, 0.18, 0.18, 0.05, 0xbfd0f0, { surface: 'glow', power: 0.25 + rng() * 0.7 })
  street.build(scene, false)

  const sign = new THREE.MeshBasicMaterial({ map: signTexture('VEYRA LABS', 1024, 128, '#dfe8d8'), transparent: true, depthWrite: false, fog: false })
  panel(tower, 13, 1.63, sign, new THREE.Vector3(0, top + 1.55, 0.1)).renderOrder = 3
  const onCall = new THREE.MeshBasicMaterial({ map: signTexture('ON-CALL OFFICE', 512, 64, '#f3e4c4', '#1d2334'), fog: false })
  panel(tower, 4.2, 0.52, onCall, new THREE.Vector3(0, lobby - 0.42, 0.45))

  const halo = (at: THREE.Vector3, w: number, h: number, colour: number, into: THREE.Object3D = tower) => {
    const m = panel(into, w, h, new THREE.MeshBasicMaterial({ map: glow, color: colour, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), at)
    m.renderOrder = 2
    return m
  }
  for (const at of lamps) {
    halo(at, 3.2, 3.2, 0x7a5a2c, scene)
    halo(new THREE.Vector3(at.x, 0.03, at.z + 0.2), 6, 4, 0x3f2f18, scene).rotation.x = -Math.PI / 2
  }
  halo(new THREE.Vector3(0, 1.4, 0.3), 9, 6, 0x503818)
  halo(new THREE.Vector3(0, 0.04, 2.2), 11, 6, 0x4a3416).rotation.x = -Math.PI / 2
  halo(new THREE.Vector3(0, top + 1.55, 0), 17, 5, 0x1c2a22)
  halo(new THREE.Vector3(-13, top + 4.6, -6.8), 1.6, 1.6, 0x701c14)
  const moon = panel(scene, 7, 7, new THREE.MeshBasicMaterial({ map: glow, color: 0xaebfe4, transparent: true, depthWrite: false, fog: false }), new THREE.Vector3(48, top + 26, -90))
  panel(scene, 2.6, 2.6, new THREE.MeshBasicMaterial({ color: 0xd9e2f4, fog: false }), moon.position.clone().setZ(-89.8), 0, 0).rotation.z = Math.PI / 4
}

export class BuildingScene {
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 1, 700)
  private readonly glow = glowTexture()
  private readonly textures = new Map<string, THREE.Texture>()
  private readonly tower = new THREE.Group()
  private readonly panes: Pane[][]
  private readonly outline: THREE.LineSegments
  private readonly floors: Floor[]
  private readonly moved: (anchors: Anchors) => void
  private opened?: { index: number; wall: Wall; group: THREE.Group; scroll: number; cols: number }
  private size = { w: 1, h: 1 }
  private readonly aim = new THREE.Vector3()
  private readonly eye = new THREE.Vector3()
  private frame = 0
  private flight?: { from: [THREE.Vector3, THREE.Vector3]; start: number }
  still = false

  constructor(canvas: HTMLCanvasElement, floors: Floor[], moved: (anchors: Anchors) => void) {
    this.floors = floors
    this.moved = moved
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
    const sky = skyTexture()
    this.scene.background = sky
    this.scene.fog = new THREE.Fog(0x0e1629, 90, 260)
    this.scene.add(new THREE.HemisphereLight(0x9db4e6, 0x241c18, 1.25))
    const moon = new THREE.DirectionalLight(0xb4c8ff, 1.5)
    moon.position.set(-30, 50, 40)
    this.scene.add(moon)

    this.panes = floors.map(facade)
    town(this.scene, this.tower, floors, this.panes, this.glow)
    this.tower.add(windows(this.panes.flat(), (p) => new THREE.Vector3(p.x, p.y, front), this.paint, this.glow))
    this.scene.add(this.tower)

    this.outline = new THREE.LineSegments(new THREE.EdgesGeometry(unit), new THREE.LineBasicMaterial({ color: 0xffffff, fog: false, depthTest: false }))
    this.outline.visible = false
    this.outline.renderOrder = 3
    this.scene.add(this.outline)
    // The sign is painted before its typeface may have arrived.
    void document.fonts.ready.then(() => this.draw())
  }

  private readonly paint: Paint = (look, kind, variant) => {
    const key = `${look} ${kind} ${variant % variants}`
    let texture = this.textures.get(key)
    if (!texture) this.textures.set(key, (texture = windowTexture(look, kind, variant % variants)))
    return texture
  }

  /** How high the camera looks on the opened floor, and how far down it can go from there. */
  private level() {
    const seen = this.seenHeight()
    const bottom = seen / 2 - 1.2
    const top = lobby + this.opened!.wall.height + lead - seen / 2
    const max = Math.max(0, top - bottom)
    return { y: max ? top - Math.min(this.opened!.scroll, max) : bottom, max, seen }
  }

  /** Where the camera stands to see the whole building, or the opened floor. */
  private view(): [THREE.Vector3, THREE.Vector3] {
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))
    const aspect = this.size.w / this.size.h
    if (this.opened) {
      const { y, seen } = this.level()
      const aim = new THREE.Vector3(0, y, front)
      return [aim, new THREE.Vector3(0, y, front + seen / (2 * tan))]
    }
    const top = floorBase(this.floors.length) + 3.4
    // Room at the left for the floors' names.
    const names = this.size.w < 700 ? 0 : Math.min(0.3, 250 / this.size.w)
    const wide = (width + 3) / (1 - names)
    const distance = Math.max((top + 2.5) / (2 * tan), wide / (2 * tan * aspect)) * 1.02
    const aim = new THREE.Vector3(-wide * names / 2, top / 2 - 0.2, 0)
    const yaw = 0.16, pitch = 0.07
    return [aim, new THREE.Vector3(aim.x + Math.sin(yaw) * distance, aim.y + Math.sin(pitch) * distance, Math.cos(yaw) * Math.cos(pitch) * distance)]
  }

  /** How much of the wall's height the screen shows. */
  private seenHeight() {
    const w = this.opened!.wall
    return Math.max((w.width + 5) * this.size.h / this.size.w, 9)
  }

  resize(w: number, h: number) {
    this.size = { w: Math.max(w, 1), h: Math.max(h, 1) }
    this.renderer.setSize(this.size.w, this.size.h, false)
    this.camera.aspect = this.size.w / this.size.h
    this.camera.updateProjectionMatrix()
    this.settle()
  }

  private settle() {
    const [aim, eye] = this.view()
    this.aim.copy(aim)
    this.eye.copy(eye)
    this.draw()
  }

  private fly() {
    this.outline.visible = false
    if (this.still) return this.settle()
    this.flight = { from: [this.aim.clone(), this.eye.clone()], start: performance.now() }
    this.draw()
  }

  /** Draws once, on the next frame. Nothing moves by itself, so nothing is drawn until something asks. */
  draw() {
    if (this.frame) return
    this.frame = requestAnimationFrame(() => {
      this.frame = 0
      if (this.flight) {
        const t = Math.min(1, (performance.now() - this.flight.start) / 650)
        const eased = 1 - (1 - t) ** 3
        const [aim, eye] = this.view()
        this.aim.lerpVectors(this.flight.from[0], aim, eased)
        this.eye.lerpVectors(this.flight.from[1], eye, eased)
        if (t >= 1) this.flight = undefined
      }
      this.camera.position.copy(this.eye)
      this.camera.lookAt(this.aim)
      this.camera.updateMatrixWorld()
      this.renderer.render(this.scene, this.camera)
      if (!this.opened) this.moved(this.anchors())
      if (this.flight) this.draw()
    })
  }

  private screen(x: number, y: number, z: number) {
    const p = new THREE.Vector3(x, y, z).project(this.camera)
    return { x: (p.x + 1) / 2 * this.size.w, y: (1 - p.y) / 2 * this.size.h }
  }

  private anchors(): Anchors {
    return {
      floors: this.floors.map((_, i) => this.screen(-width / 2 - 0.5, floorBase(i) + storey / 2, 0.3)),
      lobby: this.screen(-width / 2 - 0.5, lobby / 2, 0.3),
    }
  }

  /** Opens one floor out with `cols` windows across, or returns to the whole building. */
  open(index: number | null, cols = 16): Wall | undefined {
    if (this.opened) {
      this.scene.remove(this.opened.group)
      dispose(this.opened.group)
    }
    const same = this.opened && this.opened.index === index
    const scroll = same ? this.opened!.scroll : 0
    this.opened = undefined
    this.outline.visible = false
    this.tower.visible = index === null
    if (index === null) {
      this.fly()
      return
    }
    const laid = wall(this.floors[index], cols)
    const top = lobby + laid.height
    const group = new THREE.Group()
    const kit = new Kit()
    const left = -laid.width / 2
    closeUp(kit, laid, left, top)
    kit.build(group, false)
    group.add(windows(laid.panes, (p) => new THREE.Vector3(left + p.x, top - p.y, front), this.paint, this.glow))
    this.scene.add(group)
    this.opened = { index, wall: laid, group, scroll, cols }
    if (same) this.settle()
    else this.fly()
    return laid
  }

  /** Moves down the opened floor, in CSS pixels from its top, and says where its windows now are. */
  scrollTo(pixels: number): Placed | undefined {
    if (!this.opened) return
    const scale = this.size.h / this.seenHeight()
    this.opened.scroll = Math.max(0, pixels) / scale
    const { y, max, seen } = this.level()
    this.opened.scroll = Math.min(this.opened.scroll, max)
    const top = (y + seen / 2 - lobby - this.opened.wall.height) * scale
    if (this.flight) this.draw()
    else this.settle()
    return { scale, left: this.size.w / 2 - this.opened.wall.width / 2 * scale, top, max: max * scale }
  }

  /** What is under a point on the screen, in the whole-building view. */
  hit(x: number, y: number): Hit | undefined {
    if (this.opened || this.flight) return
    const ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2(x / this.size.w * 2 - 1, 1 - y / this.size.h * 2), this.camera)
    const at = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -front), new THREE.Vector3())
    if (!at || Math.abs(at.x) > width / 2) return
    if (at.y > 0 && at.y < lobby) return Math.abs(at.x) < 4 ? { kind: 'lobby' } : undefined
    const floor = Math.floor((at.y - lobby) / storey)
    if (floor < 0 || floor >= this.floors.length) return
    const pane = this.panes[floor].find((p) => Math.abs(p.x - at.x) <= p.w / 2 + 0.05 && Math.abs(p.y - at.y) <= p.h / 2 + 0.05)
    return pane ? { kind: 'pane', floor, pane, x, y } : { kind: 'floor', floor }
  }

  /** Rings a window or a whole floor. */
  mark(hit: Hit | undefined) {
    const o = this.outline
    o.visible = !!hit
    if (hit?.kind === 'pane') {
      o.position.set(hit.pane.x, hit.pane.y, front + 0.2)
      o.scale.set(hit.pane.w + 0.16, hit.pane.h + 0.16, 1)
    } else if (hit?.kind === 'floor') {
      o.position.set(0, floorBase(hit.floor) + storey / 2, front + 0.45)
      o.scale.set(width + 0.5, storey - 0.15, 1)
    } else if (hit) {
      o.position.set(0, 1.65, 0.2)
      o.scale.set(4.9, 3.35, 1)
    }
    this.draw()
  }

  dispose() {
    cancelAnimationFrame(this.frame)
    this.frame = 0
    dispose(this.scene)
    for (const t of this.textures.values()) t.dispose()
    this.glow.dispose()
    this.renderer.dispose()
  }
}
