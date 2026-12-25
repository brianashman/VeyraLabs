import { together } from './together'
import { evenTurn, reports } from '../places/evenTurn'
import { feel, pause } from '../places/feel'
import * as THREE from 'three'
import { audit } from '../stage/audit'
import { repaintLaptops } from './laptops'
import { warmShaders } from '../places/warm'
import { bakeLights } from './bake'
import { roomCulling } from './cells'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { buildAnnex, glow } from './annex'
import { FLOOR, places, rooms, type Room, type View, cells, through, type Through } from './floor'
import { Kit, random } from './kit'
import { nightOf, seedOf } from './nights'
import { recall, remember } from './place'
import { sightOf } from './sight'
import { buildOffice } from './office'
import { disposeScreens } from './parts'
import type { OfficeSound } from './sound'
import { buildOutside, SKY } from './outside'
import { everySoOften, thrifty } from '../places/thrifty'
import { rateMeter } from '../places/rate'
import { governor, startingLevel, levels, type Level, type Quality } from './quality'
import { rackX, realMachines } from './rackList'
import { blind } from './blind'
import { buildRoom, windows, type Side } from './room'
import { shadersOn } from '../places/shadersOn'
import { WetGlass } from './wetGlass'
import { stackTag } from './tags'
import { Uses, type Use } from './use'
import { buildServers, RACK, type Led } from './servers'
import { softDot } from './textures'
import { varied } from './variants'
import type { Input } from './input'
import { eggNames } from './eggNames'
import { buildMarks, type Marks } from './marks'
import { things } from './things'
import { buildLift } from './lift'
import { buildTv } from './tv'
import { EYE, floorPlan } from './walk'
import { flashAt, untilStrike } from '../places/rain'
import { buildWings, loose, timed, type Effect } from './wings'

/** A room's id, one of the other places, or the name of a real server. */
export type ViewName = string

const viewOf = (name: ViewName, all: Room[]): View =>
  places[name] ?? all.find((r) => r.id === name)?.view ?? { target: [rackX(name), 1.25, RACK.z], around: 0.16, down: 1.36, distance: 5.4 }

export type NightScene = {
  view: (name: ViewName) => void
  /** Takes hold of the mouse; call from a click. */
  lock: () => Promise<void>
  /** Who has the keyboard and mouse now. Keys held down are let go at every change. */
  input: (input: Input) => void
  /** What shows that things can be used, and which server the ticket is about. */
  marks: (marks: Marks, ticket: string | undefined) => void
  /** The rooms that are different this visit, and what the night is like. */
  wing: Room[]
  doors: Through[]
  stand: (x: number, z: number, heading: number) => void
  audit: () => ReturnType<typeof audit>
  weather: string
  /** Pixels of the right edge covered by the terminal, so the rack stays in the open part. */
  cover: (pixels: number) => void
  /** A computer's screen fills the view, so the office need not be drawn. */
  hide: (yes: boolean) => void
  health: (name: string, healthy: boolean) => void
  still: (still: boolean) => void
  quality: (quality: Quality) => void
  dispose: () => void
}

type Options = {
  healthy: Record<string, boolean>
  still: boolean
  quality: Quality
  /** Frames a second and the level being drawn, about once a second. */
  /** Even the lowest level is too slow here. */
  onStruggle: () => void
  /** Whether the mouse is held for looking around. */
  onLook: (look: 'free' | 'locked' | 'refused') => void
  /** The picture stopped for good; a new scene is needed. */
  onLost: () => void
  /** The office was clicked while a screen or the phone had the input. */
  onDismiss: () => void
  onSelect: (name: string) => void
  /** A thing with a screen was clicked. */
  onOpen: (thing: string) => void
  /** The rack or thing under the pointer, and where the pointer is in the view. */
  onHover: (name: string | undefined, x: number, y: number, label?: { name: string; tip: string }) => void
  /** Where the top of each real rack is on screen, every frame. */
  onLabel: (name: string, x: number, y: number, visible: boolean) => void
  sound?: OfficeSound
  /** Times the usual turning and walking speed, and where to open. Read as it goes. */
  feel?: { look: number; walk: number; start: ViewName }
}

const amber = new THREE.Color(0xffa01e), green = new THREE.Color(0x35e08a)

export function createNightScene(host: HTMLElement, options: Options): NightScene {
  let gone = false
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.25
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  // Nothing that casts a shadow moves, so the shadows are drawn once.
  renderer.shadowMap.autoUpdate = false
  let ratio = Math.min(window.devicePixelRatio, 1.5), level: Level = 'high'
  renderer.setPixelRatio(ratio)
  renderer.domElement.className = 'block h-full w-full touch-none'
  renderer.domElement.setAttribute('aria-label', 'A night view of the office and its server room. Drag to look around; the list of servers is in the plain view.')
  renderer.domElement.setAttribute('role', 'img')
  host.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  const before = recall()
  const seed = seedOf(location.search, before?.seed)
  const night = nightOf(seed)
  scene.background = new THREE.Color(SKY)
  scene.fog = new THREE.Fog(night.fog, 34, 92)
  const pmrem = new THREE.PMREMGenerator(renderer)
  // A dim box of light for metal to reflect.
  const studio = new THREE.Scene()
  studio.background = new THREE.Color(0x0a0e14)
  const card = (color: number, w: number, h: number, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }))
    mesh.position.set(x, y, z)
    mesh.lookAt(0, 0, 0)
    studio.add(mesh)
  }
  card(0x6c86b8, 6, 3, -4, 3, -5)
  card(0xc08a52, 2, 2, -5, 1, 3)
  card(0x9fb8d8, 4, 1, 3, 5, 1)
  const environment = pmrem.fromScene(studio, 0.04)
  scene.environment = environment.texture
  scene.environmentIntensity = 0.8

  const time = { value: 3 }
  const kit = new Kit()
  // Everything usable that furniture declares as it is drawn, in every part of the building.
  const usable: Use[] = []
  const mine = kit.uses = new Uses(usable)
  const vary = varied(seed, scene, kit)
  const walls = buildRoom(scene, kit, time, vary.floor)
  // When each real server last came right; never, while it is broken.
  const healed = new Map(realMachines.map((m) => [m.name, options.healthy[m.name] ? -100 : Infinity]))
  const office = buildOffice(scene, kit, walls, (name) => healed.get(name) !== Infinity, vary)
  const wings = buildWings(scene, kit)
  const lift = buildLift(walls, () => options.onOpen('basement'))
  const annex = buildAnnex(scene, kit, walls, seed, time, usable)
  const allRooms = [...rooms, ...annex.rooms]
  const servers = buildServers(scene, kit, walls, [...wings.leds, ...annex.leds], vary)
  glow(scene, vary.draw.lights)
  const tv = buildTv(walls.front)
  for (const [side, openings] of Object.entries(windows)) for (const o of openings) {
    const along = side === 'back' || side === 'front'
    const line = side === 'back' ? FLOOR.back + 0.09 : side === 'front' ? FLOOR.front - 0.09 : -FLOOR.x + 0.09
    blind(mine, kit.at(along ? o.at : line, 0, along ? line : o.at, side === 'back' ? 0 : side === 'front' ? Math.PI : Math.PI / 2), o.width, o.sill, o.head)
  }
  mine.build(scene)
  const outside = buildOutside(scene, time, night)
  // Each room's things go in a group of their own, so rooms out of sight are not drawn.
  const culling = roomCulling(scene, kit, [...cells, ...annex.cells], [...through, ...annex.through], FLOOR.height)
  kit.build(scene)

  // ---- light ----
  scene.add(new THREE.HemisphereLight(night.skyLight, night.ground, 1.25))
  const moon = new THREE.DirectionalLight(night.moon, night.moonPower)
  moon.position.set(-8, 10, -13)
  moon.castShadow = true
  moon.shadow.mapSize.set(2048, 2048)
  Object.assign(moon.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 52 })
  moon.shadow.bias = -0.0003
  moon.shadow.normalBias = 0.025
  moon.shadow.radius = 2
  scene.add(moon)
  // Soft light from the open side, so the fronts of things are never lost.
  const fill = new THREE.DirectionalLight(0x8494b4, 0.6)
  fill.position.set(9, 8, 14)
  scene.add(fill)

  const spot = (color: number, power: number, from: THREE.Vector3, to: THREE.Vector3, angle: number, reach: number, shadows = true) => {
    const light = new THREE.SpotLight(color, power, reach, angle, 0.75, 1.6)
    light.position.copy(from)
    light.target.position.copy(to)
    light.castShadow = shadows
    light.shadow.mapSize.set(1024, 1024)
    light.shadow.bias = -0.0006
    light.shadow.normalBias = 0.02
    light.shadow.radius = 4
    scene.add(light, light.target)
    return light
  }
  /** A lamp that never changes: worked out once, then free to draw. */
  const baked = <T extends THREE.Light>(light: T) => {
    light.userData.bake = true
    return light
  }
  const point = (color: number, power: number, x: number, y: number, z: number, reach: number) => {
    const light = new THREE.PointLight(color, power, reach, 1.7)
    light.position.set(x, y, z)
    scene.add(light)
    return light
  }
  spot(0xffac5c, 5.5, office.lampAt, office.lampAt.clone().add(new THREE.Vector3(0.25, -1, 0.2)), 1.2, 6)
  const deskLamp = scene.children.filter((o) => o instanceof THREE.SpotLight).at(-1)!
  const floor = point(0xffa552, 9, office.floorLamp.x + 0.05, office.floorLamp.y, office.floorLamp.z, 8)
  // The moon and desk lamp carry the room's shadows. Point-light shadows cost six shadow views.
  floor.castShadow = false
  floor.shadow.mapSize.set(512, 512)
  floor.shadow.bias = -0.004
  floor.shadow.normalBias = 0.03
  floor.shadow.radius = 4
  baked(point(0xffb877, 2.2, -FLOOR.x + 0.55, 1.62, -0.3, 2.6))
  // A pendant's worth of warmth over the meeting table.
  baked(spot(0xffc58a, 12, new THREE.Vector3(-1.45, 3.1, 2.55), new THREE.Vector3(-1.45, 0, 2.55), 0.75, 5, false))
  spot(0xbcd6ff, 38, new THREE.Vector3(4.4, 3.2, 1.3), new THREE.Vector3(4.5, 0.2, -1), 1.05, 10, false)
  baked(point(0xa9c8ff, 5, 2.6, 2.9, 1.8, 6))
  // Moonlit air in the middle of the office, and warmth by the meeting table.
  baked(point(0x8ea6dc, 5, -2.8, 2.9, -1.2, 7))
  baked(point(0xa9c8ff, 7, 4.5, 2.5, 0.9, 5))
  baked(point(0xa9c8ff, 3, 6.6, 2.9, 2.6, 6))
  baked(point(0x3f9fb0, 3.5, 4.5, 1.6, -2.75, 4))
  // Enough to see the office and the coffee corner by, still a night.
  baked(point(0xffb877, 7, -6.9, 2.4, 0.4, 4.5))
  baked(point(0xb9c8e6, 10, -5, 3, -2.4, 7))
  baked(point(0xc9c2b4, 10, -2.6, 3, 1.6, 8))
  // The front rooms: warm in reception, cool in the network closet.
  const ceilingLights = [point(0xffc58a, 9, -3.6, 2.9, 7.4, 9), point(0xa9c8ff, 7, 4, 2.9, 7.6, 7)]
  const screenGlow = (x: number, y: number, z: number, turn: number, power: number) => {
    const light = new THREE.RectAreaLight(0x8fd2c4, power, 1.3, 0.5)
    light.position.set(x, y, z)
    light.rotation.y = turn + Math.PI
    scene.add(baked(light))
  }
  screenGlow(-4.7, 1.15, -3.8, 0, 2.6)
  screenGlow(-4.4, 1.15, 0.35, -Math.PI / 2, 2)

  // Only while the shadows are drawn: a lid, so the moon comes in through the windows alone.
  const lid = new THREE.Mesh(new THREE.BoxGeometry(FLOOR.x + FLOOR.east + 0.6, 0.1, FLOOR.front - FLOOR.back + 0.6), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }))
  lid.position.set((FLOOR.east - FLOOR.x) / 2, FLOOR.height + 0.16, (FLOOR.back + FLOOR.front) / 2)
  lid.castShadow = true
  scene.add(lid)

  // Everything that stands in for those lamps, over the whole building.
  const unbake = bakeLights(scene, new THREE.Box3(new THREE.Vector3(-FLOOR.x, -0.25, FLOOR.back), new THREE.Vector3(FLOOR.east, FLOOR.height + 0.25, FLOOR.front)))

  // ---- steam ----
  const dot = softDot()
  const puffs = office.steam.flatMap((from, source) => Array.from({ length: 5 }, (_, i) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0xbfc8d6, transparent: true, depthWrite: false, opacity: 0 }))
    scene.add(sprite)
    return { sprite, from, offset: i / 5 + source * 0.37 }
  }))

  // ---- what a click does ----
  const effects: Record<string, Effect> = { ...wings.effects, ...lift.effects }
  /** A switch for a light that is partly painted on: a dark cap goes over the bright part. */
  const lampSwitch = (light: THREE.Light & { intensity: number }, at: [number, number, number], size: [number, number, number]): Effect => {
    // A lampshade is covered face by face, so it reads as the same shade unlit. A desk lamp's head is one small cap.
    const cap = loose(scene, at, (k) => {
      if (size[1] < 0.1) return k.box(0, -size[1] / 2, 0, size[0], size[1], size[2], 0x2a2620)
      for (const side of [-1, 1]) {
        k.box(0, -size[1] / 2, side * 0.182, 0.386, size[1], 0.006, 0x6b5740, { surface: 'satin' })
        k.box(side * 0.182, -size[1] / 2, 0, 0.006, size[1], 0.358, 0x6b5740, { surface: 'satin' })
      }
    })
    const full = light.intensity
    cap.visible = false
    return { run: () => { cap.visible = !cap.visible; light.intensity = cap.visible ? 0 : full } }
  }
  effects['desk-lamp'] = lampSwitch(deskLamp, [office.lampAt.x, office.lampAt.y + 0.015, office.lampAt.z], [0.17, 0.03, 0.13])
  effects['floor-lamp'] = lampSwitch(floor, [office.floorLamp.x, office.floorLamp.y + 0.03, office.floorLamp.z], [0.375, 0.312, 0.375])
  const brew = timed(7)
  let brewing = 0
  effects.coffee = { run: brew.start, tick: (delta) => { brewing = brew.step(delta) } }
  const page = loose(scene, [0.36, 0.735, 4.6], (k) => k.box(0, 0, 0, 0.24, 0.006, 0.2, 0xe4e2d8))
  page.visible = false
  const print = timed(8)
  effects.printer = {
    run: () => { print.start(); page.visible = true },
    tick: (delta) => {
      const k = print.step(delta)
      page.position.x = 0.36 - Math.min(1, (1 - k) * 4) * 0.2
      if (k === 0) page.visible = false
    },
  }
  const boost = timed(8)
  let fan = 5
  effects.cooling = { run: boost.start, tick: (delta) => { fan = 5 + 22 * Math.sin(Math.min(1, boost.step(delta) * 1.4) * Math.PI / 2) } }
  effects.whiteboard = { run: office.nextTip }
  // Two bubbles rise through the cooler's bottle.
  const bubbles = [-0.05, 0.05].map((dx) => loose(scene, [0.85 - 0.135, 1.0, -2.75 + dx], (k) => k.box(0, 0, 0, 0.012, 0.03, 0.03, 0xdcefff, { surface: 'glow', power: 0.7 })))
  bubbles.forEach((b) => (b.visible = false))
  const pour = timed(3)
  effects.cooler = {
    run: pour.start,
    tick: (delta) => {
      const k = pour.step(delta)
      bubbles.forEach((b, i) => {
        b.visible = k > 0
        b.position.y = 1.0 + (((1 - k) * 3 + i * 0.5) % 1) * 0.3
      })
    },
  }
  const book = loose(scene, [-7.72, 0.91, -4.6], (k) => {
    k.box(0, 0, 0, 0.27, 0.32, 0.065, 0xa8442f, { surface: 'satin' })
    k.box(0.137, 0.22, 0, 0.004, 0.028, 0.055, 0xd9b94a, { surface: 'metal' })
  })
  book.visible = false
  const read = timed(5)
  effects.bookshelf = {
    run: () => { read.start(); book.visible = true },
    tick: (delta) => {
      const k = read.step(delta)
      book.position.x = -7.72 + THREE.MathUtils.smoothstep(Math.min(k, 1 - k), 0, 0.2) * 0.2
      if (k === 0) book.visible = false
    },
  }
  const knob = loose(scene, [-2.54, 1.19, 8.45], (k) => k.box(0, 0, 0, 0.022, 0.035, 0.022, 0xc9a45a, { surface: 'metal' }))
  const ring = timed(0.4)
  effects.bell = { run: ring.start, tick: (delta) => { knob.position.y = 1.19 - Math.sin(ring.step(delta) * Math.PI) * 0.018 } }
  effects.clock = { run: office.watchClock }
  // The desk phone: the handset lifts and the line light comes on.
  const handset = loose(scene, [-1.815, 0.84, -3.61], (k) => {
    k.box(0, 0, 0, 0.05, 0.03, 0.22, 0x15171a, { surface: 'satin' })
    for (const z of [-0.085, 0.085]) k.box(0, -0.02, z, 0.055, 0.025, 0.05, 0x15171a, { surface: 'satin' })
  })
  const line = loose(scene, [-1.71, 0.826, -3.55], (k) => k.box(0, 0, 0, 0.02, 0.008, 0.02, 0x5dd68a, { surface: 'glow', power: 1.8 }))
  line.visible = false
  const call = timed(5)
  effects.phone = {
    run: () => { call.start(); line.visible = true },
    tick: (delta) => {
      const k = call.step(delta)
      handset.position.y = 0.84 + THREE.MathUtils.smoothstep(Math.min(k, 1 - k), 0, 0.2) * 0.09
      if (k === 0) line.visible = false
    },
  }
  // It lies on the phone drawn on the desk, as part of it.
  handset.userData.object = 'desk phone'
  handset.visible = vary.has.phone!
  // A paper ball, thrown at the bin by the partition.
  const ball = loose(scene, [-3.0, 0.9, -2.6], (k) => k.box(0, 0, 0, 0.07, 0.07, 0.07, 0xd5d3c8))
  ball.visible = false
  const toss = timed(1.1)
  effects.bin = {
    run: () => { toss.start(); ball.visible = true },
    tick: (delta) => {
      const k = toss.step(delta), t = 1 - k
      ball.position.set(-3.0 - 0.55 * t, 0.9 - 0.62 * t + Math.sin(t * Math.PI) * 0.45, -2.6 - 0.5 * t)
      ball.rotation.set(t * 7, t * 4, 0)
      if (k === 0) ball.visible = false
    },
  }
  let dark = false
  const full = ceilingLights.map((l) => l.intensity)
  const hemisphere = scene.children.find((o): o is THREE.HemisphereLight => o instanceof THREE.HemisphereLight)!
  effects.breaker = {
    run: () => {
      dark = !dark
      ceilingLights.forEach((l, i) => (l.intensity = dark ? 0 : full[i]))
    },
  }

  // ---- what answers the pointer: the real racks and the things, each with corners that show it ----
  const corners = (w: number, h: number, d: number) => {
    const points: number[] = [], half = [w / 2, h / 2, d / 2]
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      const at = [x * half[0], y * half[1], z * half[2]]
      for (let axis = 0; axis < 3; axis++) {
        const to = [...at]
        to[axis] -= Math.sign(at[axis]) * Math.min(0.14, half[axis] * 0.6)
        points.push(...at, ...to)
      }
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  }
  const edge = new THREE.LineBasicMaterial({ color: 0xdfe8dc, transparent: true, opacity: 0.85 })
  const answering = (id: string, at: [number, number, number], size: [number, number, number]) => {
    const target = new THREE.Mesh(new THREE.BoxGeometry(...size))
    target.position.set(...at)
    target.visible = false
    target.userData.id = id
    const outline = new THREE.LineSegments(corners(...size), edge)
    outline.position.set(...at)
    outline.visible = false
    scene.add(target, outline)
    return { id, target, outline }
  }
  const racks = realMachines.map(({ name }) => {
    const x = rackX(name)
    return {
      ...answering(name, [x, (RACK.height + 0.1) / 2, RACK.z], [RACK.width + 0.07, RACK.height + 0.1, RACK.depth + 0.07]),
      name, x, light: point(0xffa01e, 4, x, 1.35, RACK.z + 1.05, 4.2), beacon: servers.beacons.get(name)!,
    }
  })
  const answers = [...racks, ...things.filter((t) => vary.has[t.id] ?? true).map((t) => answering(t.id, t.at, t.size)), ...usable.map((u) => answering(u.id, u.at, u.size))]
  host.dataset.usable = String(answers.length)
  const labelled = new Map<string, { name: string; tip: string }>([...things, ...usable].map((t) => [t.id, t]))
  const byUse = new Map(usable.map((u) => [u.id, u]))
  for (const u of usable) if (u.run) effects[u.id] = { run: u.run, tick: u.tick }
  // Printing is the one old thing that also shows something.
  const printing = effects.printer.run
  effects.printer.run = () => { printing(); options.onOpen('printout') }
  const act = (id: string) => {
    const use = byUse.get(id), opens = use?.opens ?? things.find((t) => t.id === id)?.opens
    const server = use?.server ?? (racks.some((r) => r.name === id) ? id : undefined)
    // A screen needs the mouse; the walker stays where they stand.
    if (server || opens || id === 'printer') document.exitPointerLock?.()
    effects[id]?.run()
    options.sound?.did(use?.sound ?? (id === 'lift-floors' ? 'lift' : id), use?.at)
    if (server) options.onSelect(server)
    else if (use?.opens) options.onOpen(use.opens)
    else if (opens) options.onOpen(id)
  }

  // ---- camera ----
  const camera = new THREE.PerspectiveCamera(30, 1, 0.2, 400)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.rotateSpeed = 0.6
  controls.panSpeed = 0.8
  controls.zoomSpeed = 0.8
  controls.minDistance = 1.2
  controls.maxDistance = 52
  controls.minPolarAngle = 0.12
  controls.maxPolarAngle = 1.52
  controls.screenSpacePanning = false
  controls.zoomToCursor = true

  // ---- walking ----
  const plan = floorPlan(scene)
  const start: [number, number] = [-0.4, 1.0]
  const me = new THREE.Vector3(start[0], EYE, start[1])
  let walking = true, yaw = 0, pitch = 0, aimed: string | undefined
  /** Where the walker was a frame ago. */
  const was = me.clone()
  let since = 0
  /** Where to stand, and what to look at from there, for each place that can be travelled to. */
  const spots: Record<string, [number, number, number, number, number]> = {
    start: [-0.4, 1.0, 4.4, 1.15, -1.6], office: [-1, 1.6, -4.4, 1, -3.2], servers: [4.6, 2.4, 4.3, 1.2, -2], reception: [-1.3, 6.5, -5.4, 1.1, 8.3],
    closet: [3.4, 7.4, 1.6, 1.3, 7.7], desk: [-4.2, -2.2, -4.7, 1.05, -3.9], window: [-4.8, -3.2, -5.9, 1.7, -5.5],
  }
  const travel = (name: ViewName) => {
    const v = viewOf(name, allRooms)
    const rack = realMachines.some((m) => m.name === name)
    const [x, z, lx, ly, lz] = spots[name] ?? (rack ? [rackX(name), RACK.z + 1.7, rackX(name), 1.2, RACK.z] : [
      v.target[0] + Math.sin(v.around) * v.distance * 0.7, v.target[2] + Math.cos(v.around) * v.distance * 0.7, ...v.target])
    const [sx, sz] = plan.nearest(x, z, start)
    me.set(sx, EYE, sz)
    yaw = Math.atan2(sx - lx, sz - lz)
    pitch = THREE.MathUtils.clamp(Math.atan2(ly - EYE, Math.hypot(lx - sx, lz - sz)), -0.6, 0.5)
  }
  const turn = (dx: number, dy: number) => {
    yaw -= dx
    pitch = THREE.MathUtils.clamp(pitch - dy, -1.25, 1.25)
  }

  let width = 1, height = 1, covered = 0, shift = 0, still = options.still
  const isRoom = (name: ViewName) => allRooms.some((r) => r.id === name)
  const open = () => Math.max(0.3, (width - covered) / height)
  /** A narrow window stands further back, so the whole floor stays in sight. In a room it widens the lens instead. */
  const distanceOf = (v: View, name: ViewName) => v.distance * (isRoom(name) ? 1 : Math.max(1, (name === 'overview' ? 1.62 : 1.25) / open()))
  const lensOf = (v: View, name: ViewName) => (v.fov ?? 30) * (isRoom(name) ? THREE.MathUtils.clamp(1.4 / open(), 1, 1.35) : 1)
  let current: ViewName = 'overview'
  let flight: { from: THREE.Spherical; to: THREE.Spherical; fromTarget: THREE.Vector3; toTarget: THREE.Vector3; fromLens: number; toLens: number; t: number; length: number } | undefined
  const lens = (fov: number) => {
    camera.fov = fov
    camera.updateProjectionMatrix()
  }
  /** Where the walker was on going out to the map, to come back to. */
  let parked: { x: number; z: number; yaw: number; pitch: number } | undefined
  const view = (name: ViewName, length = 1.5) => {
    if (walking && name === 'overview' && current !== 'overview') parked = { x: me.x, z: me.z, yaw, pitch }
    current = name
    walking = name !== 'overview'
    controls.enabled = !walking
    camera.near = walking ? 0.06 : 0.2
    if (!walking) dots.hide()
    if (walking) {
      flight = undefined
      travel(name)
      if (name === 'start' && parked) {
        me.set(parked.x, EYE, parked.z)
        yaw = parked.yaw
        pitch = parked.pitch
      }
      camera.clearViewOffset()
      lens(THREE.MathUtils.clamp(64 * Math.max(1, 1.2 / open()), 64, 82))
      return
    }
    document.exitPointerLock?.()
    const v = viewOf(name, allRooms)
    const to = new THREE.Spherical(distanceOf(v, name), v.down, v.around)
    const toTarget = new THREE.Vector3(...v.target)
    if (still || length === 0) {
      controls.target.copy(toTarget)
      camera.position.setFromSpherical(to).add(toTarget)
      lens(lensOf(v, name))
      controls.update()
      flight = undefined
      return
    }
    const from = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target))
    // The short way round.
    while (to.theta - from.theta > Math.PI) from.theta += Math.PI * 2
    while (from.theta - to.theta > Math.PI) from.theta -= Math.PI * 2
    flight = { from, to, fromTarget: controls.target.clone(), toTarget, fromLens: camera.fov, toLens: lensOf(v, name), t: 0, length }
  }
  const stopFlight = () => { flight = undefined }
  controls.addEventListener('start', stopFlight)

  const held = new Set<string>()
  /** A screen or the phone has the input. */
  let taken = false
  const keys = ['w', 'a', 's', 'd', 'q', 'e', '+', '-', '=', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'pageup', 'pagedown', 'shift']
  const down = (e: KeyboardEvent) => {
    if (taken || e.ctrlKey || e.metaKey || e.altKey) return
    const key = e.key.toLowerCase()
    if (walking && (key === 'e' || key === 'enter' || key === ' ')) {
      e.preventDefault()
      if (aimed && !e.repeat) act(aimed)
    } else if (walking && key === 'escape') {
      // The browser gives the mouse back by itself.
    } else if (key === 'enter' || key === ' ') {
      e.preventDefault()
      options.onSelect((racks.find((r) => healed.get(r.name) === Infinity) ?? racks[0]).name)
    }
    else if (key === 'escape') { e.preventDefault(); view('overview')
    }
    else if (key === 'home') { e.preventDefault(); view('overview') }
    else if (keys.includes(key)) { e.preventDefault(); held.add(key); flight = undefined }
  }
  const release = (e: KeyboardEvent) => held.delete(e.key.toLowerCase())
  const forget = () => held.clear()
  host.addEventListener('keydown', down)
  host.addEventListener('keyup', release)
  host.addEventListener('blur', forget)

  // ---- pointer ----
  const ray = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  let over: string | undefined, pressed: { x: number; y: number } | undefined
  const sight = sightOf(scene)
  /** The first thing along the ray that can be seen; on foot, only within an arm or two. */
  const picked = (): string | undefined => {
    // Open doors are looked past, to what is in the lift.
    const hit = ray.intersectObjects(answers.filter((a) => a.id !== 'lift' || !lift.open).map((a) => a.target))[0]
    if (!hit || (walking && (hit.distance >= 3.4 || lift.hides(ray.ray, hit.distance) || !sight(ray.ray, hit.distance)))) return
    return hit.object.userData.id
  }
  const dots = buildMarks(scene, sight)
  let marks: Marks = 'dots', ticket: string | undefined
  const markable = answers.filter((a) => !eggNames.includes(labelled.get(a.id)?.name ?? ''))
    .map((a) => ({ id: a.id, at: a.target.position, size: new THREE.Box3().setFromObject(a.target).getSize(new THREE.Vector3()), server: byUse.get(a.id)?.server ?? (racks.some((r) => r.name === a.id) ? a.id : undefined), ticket: false }))
  /** The ticket's server stands out until it is well again. */
  const ticketed = (server: string | undefined) => !!server && server === ticket && healed.get(server) !== Infinity
  const under = (e: PointerEvent) => {
    const box = renderer.domElement.getBoundingClientRect()
    pointer.set(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1)
    ray.setFromCamera(pointer, camera)
    const id = picked()
    return { id, x: e.clientX - box.left, y: e.clientY - box.top }
  }
  const locked = () => document.pointerLockElement === renderer.domElement
  const hover = (id: string | undefined, x: number, y: number) => {
    if (id !== over) {
      over = id
      renderer.domElement.style.cursor = over ? 'pointer' : ''
      for (const a of answers) a.outline.visible = marks !== 'off' && a.id === over
      edge.color.set(ticketed(byUse.get(over ?? '')?.server ?? over) ? 0xefb85f : 0xedf2fb)
    } else if (!over || walking) return
    options.onHover(over, x, y, labelled.get(over ?? ""))
  }
  /** Turns by how far the captured mouse moved. */
  const look = (x: number, y: number) => turn(x * 0.0022 * (options.feel?.look ?? 1), y * 0.0022 * (options.feel?.look ?? 1))
  const smooth = evenTurn(look)
  const move = (e: PointerEvent) => {
    if (walking) {
      if (taken) return
      // With the mouse captured it looks around; otherwise a drag does.
      // Some browsers send one huge jump now and then. A quick flick of a fine mouse is a few hundred in one frame, and dropping it made the view stick.
      if (locked()) {
        if (Math.abs(e.movementX) < 1000 && Math.abs(e.movementY) < 1000) {
          if (feel.evenMouse) reports(e, smooth.add)
          else look(e.movementX, e.movementY)
        }
      }
      else if (pressed && e.buttons) turn((e.movementX / height) * -1.6 * (options.feel?.look ?? 1), (e.movementY / height) * -1.6 * (options.feel?.look ?? 1))
      return
    }
    const now = e.buttons ? { id: undefined, x: 0, y: 0 } : under(e)
    hover(now.id, now.x, now.y)
  }
  const press = (e: PointerEvent) => { pressed = { x: e.clientX, y: e.clientY }; host.focus({ preventScroll: true }) }
  const click = (e: PointerEvent) => {
    const still = e.button === 0 && pressed && (locked() || Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < 6)
    pressed = undefined
    if (!still) return
    // A click beside an open screen only puts it away and takes the mouse.
    if (walking && taken) {
      options.onDismiss()
      if (e.pointerType === 'mouse') void lock()
      return
    }
    // With a mouse, the first click only takes hold of it; if the browser will not give it, clicks use things.
    if (walking && !locked() && e.pointerType === 'mouse' && refused < 2) return void lock()
    const id = walking && locked() ? aimed : under(e).id
    if (id) act(id)
  }
  let refused = 0
  const lock = async () => {
    const canvas = renderer.domElement
    try {
      // Raw movement is steadier; not every browser or mouse has it.
      try { await canvas.requestPointerLock({ unadjustedMovement: true }) } catch (e) {
        if ((e as Error).name !== 'NotSupportedError') throw e
        await canvas.requestPointerLock()
      }
    } catch {
      refused++
      options.onLook('refused')
    }
  }
  const looking = () => {
    if (locked()) refused = 0
    options.onLook(locked() ? 'locked' : 'free')
  }
  document.addEventListener('pointerlockchange', looking)
  // Alt+Tab or another window: nothing stays held, the mouse included.
  const away = () => {
    held.clear()
    document.exitPointerLock?.()
  }
  window.addEventListener('blur', away)
  renderer.domElement.addEventListener('pointermove', move)
  renderer.domElement.addEventListener('pointerdown', press)
  renderer.domElement.addEventListener('pointerup', click)

  // ---- picture ----
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }))
  composer.addPass(new RenderPass(scene, camera))
  // On a night with rain the windows are drawn after the room, so that they can blur what is behind them.
  const panes: THREE.Mesh[] = []
  if (shadersOn() && night.fall.length) scene.traverse((o) => { if (o.userData.window) panes.push(o as THREE.Mesh) })
  const wet = panes.length ? new WetGlass(panes, camera, time) : undefined
  if (wet) composer.addPass(wet)
  const occlusion = new GTAOPass(scene, camera, 1, 1)
  occlusion.updateGtaoMaterial({ radius: 0.42, distanceExponent: 1.4, thickness: 0.6, scale: 1.35, samples: 16 })
  occlusion.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 })
  // Contact shadows are soft, so they are worked out at half size: at full size they were the dearest thing in the
  // picture, and on a wide screen made frames miss the screen's refresh.
  const sizeOcclusion = occlusion.setSize.bind(occlusion)
  occlusion.setSize = (w, h) => sizeOcclusion(Math.ceil(w / 2), Math.ceil(h / 2))
  // Glass, steam and the sky would read as solid walls to it.
  const unseen: THREE.Object3D[] = []
  scene.traverse((o) => { if (o.userData.glass || o instanceof THREE.Sprite || (o instanceof THREE.Mesh && o.geometry instanceof THREE.SphereGeometry)) unseen.push(o) })
  const occlude = occlusion.render.bind(occlusion)
  occlusion.render = (...args) => {
    const shown = unseen.map((o) => o.visible)
    unseen.forEach((o) => (o.visible = false))
    occlude(...args)
    unseen.forEach((o, i) => (o.visible = shown[i]))
  }
  composer.addPass(occlusion)
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.42, 0.42, 0.92)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())
  // The finish of a photograph of a model: soft top and bottom edges, darker corners, a little grain.
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, time: { value: 0 }, texel: { value: new THREE.Vector2() }, blur: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform float time, blur; uniform vec2 texel; varying vec2 vUv;
      void main() {
        float edge = smoothstep(0.3, 0.52, abs(vUv.y - 0.5)) * blur;
        vec3 color = texture2D(tDiffuse, vUv).rgb;
        if (edge > 0.01) {
          for (int i = 0; i < 12; i++) {
            float a = float(i) * 2.39996, r = sqrt((float(i) + 0.5) / 12.0) * 4.5 * edge;
            color += texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * r * texel).rgb;
          }
          color /= 13.0;
        }
        vec2 from = vUv - 0.5;
        color *= 1.0 - 0.42 * smoothstep(0.32, 0.82, length(from * vec2(1.0, 0.9)));
        // Cool shadows against warm lamps.
        float light = dot(color, vec3(0.2126, 0.7152, 0.0722));
        color += vec3(-0.004, 0.0, 0.01) * (1.0 - smoothstep(0.0, 0.4, light));
        color += (fract(sin(dot(vUv + fract(time), vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.006;
        gl_FragColor = vec4(color, 1.0);
      }`,
  })
  composer.addPass(grade)

  const resize = () => {
    width = Math.max(1, host.clientWidth)
    height = Math.max(1, host.clientHeight)
    renderer.setPixelRatio(ratio)
    renderer.setSize(width, height, false)
    composer.setPixelRatio(ratio)
    composer.setSize(width, height)
    grade.uniforms.texel.value.set(1 / width, 1 / height)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }
  resize()
  const observer = new ResizeObserver(() => {
    resize()
    if (current === 'overview' && !flight) view('overview', 0)
    // A new size empties the picture, and this is after the frame's drawing: draw it again before it is shown.
    if (!ready) return
    if (levels[level].post) composer.render()
    else renderer.render(scene, camera)
  })
  observer.observe(host)

  // ---- quality ----
  // The sky's two lights, the moon and the racks carry the picture; the rest can go on a weaker machine.
  const lamps: { light: THREE.Light; tier: number }[] = []
  scene.traverse((o) => {
    if (!(o instanceof THREE.Light) || o instanceof THREE.HemisphereLight || o instanceof THREE.DirectionalLight) return
    if (racks.some((r) => r.light === o)) return
    lamps.push({ light: o, tier: o instanceof THREE.RectAreaLight || (o instanceof THREE.PointLight && o.intensity <= 5) ? 2 : 1 })
  })
  let flat = 0
  const speed = governor((asked) => {
    const next = thrifty() ? 'low' : asked
    level = next
    const l = levels[next]
    occlusion.enabled = l.occlusion
    // Low has no finishing passes, and keeps the plain panes.
    wet?.use(l.post)
    ratio = Math.min(window.devicePixelRatio, l.ratio)
    // Low draws straight to the screen at less than full size.
    if (next === 'low') ratio = thrifty() ? 0.35 : l.ratio
    for (const lamp of lamps) lamp.light.visible = lamp.tier <= l.tier
    // What the missing lamps gave is put back as plain light.
    flat = next === 'low' ? 0.5 : 0
    if (next !== 'low') localStorage.setItem('veyralabs.night.level2', next)
    resize()
  }, () => options.onStruggle())
  const remembered = () => (Object.keys(levels) as Level[]).find((l) => l === localStorage.getItem('veyralabs.night.level2'))
  const context = renderer.getContext(), named = context.getExtension('WEBGL_debug_renderer_info')
  const start3d = startingLevel(String(context.getParameter(named ? named.UNMASKED_RENDERER_WEBGL : context.RENDERER)))
  speed.choose(options.quality, remembered() ?? start3d)
  // A tool asks for the real picture for a moment, then lets it go again.
  let wanted = options.quality, spare = thrifty()

  // Begin on your feet, inside.
  view(options.feel?.start ?? 'start', 0)
  if (before?.seed === seed) {
    const [x, z] = plan.free(before.x, before.z) ? [before.x, before.z] : plan.nearest(before.x, before.z, start)
    me.set(x, EYE, z)
    yaw = before.yaw
    pitch = before.pitch
  }
  was.copy(me)
  lift.standing(me)
  const keep = () => { if (walking) remember({ seed, x: me.x, z: me.z, yaw, pitch }) }
  window.addEventListener('pagehide', keep)

  // ---- every frame ----
  const rng = random(12)
  const color = new THREE.Color()
  const heading = new THREE.Vector3()
  // Snow falls without a sound.
  const raining = night.fall.speed > 5
  options.sound?.sky({ rain: raining ? night.fall.amount : 0 })
  // Lightning comes with any rain, and more often in a storm.
  let logged = 0, ticked = 0, strike = night.lightning ? 8 : raining ? 30 : Infinity, shown = 0, frames = 0, cpuMs = 0
  const blink = (led: Led, t: number, rate: number) => Math.sin(t * rate + led.phase) + Math.sin(t * rate * 2.7 + led.phase * 3.1) > 0.35

  // Converting a colour from its hex code is slow enough to matter for hundreds of lights every frame.
  const converted = new Map<number, THREE.Color>()
  const linear = (hex: number) => {
    let known = converted.get(hex)
    if (!known) converted.set(hex, (known = new THREE.Color(hex)))
    return known
  }
  const lightLeds = (t: number) => {
    const pulse = still ? 1 : 0.55 + 0.45 * Math.sin(t * 4.2)
    servers.leds.forEach((led, i) => {
      // After a fix the green climbs the rack from the floor.
      const since = led.rack ? t - healed.get(led.rack)! : Infinity
      const well = since > led.position.y * 0.55
      let power: number
      if (!well) {
        color.copy(amber)
        power = led.kind === 'fault' ? 0.5 + 1.9 * pulse : led.kind === 'power' ? 1.7 : !still && blink(led, t, 2.2) ? 0.9 : 0.1
      } else {
        color.copy(linear(led.color))
        if (led.kind === 'fault') color.copy(green)
        power = led.kind === 'activity' || led.kind === 'port' ? (still || blink(led, t, 7) ? 2.1 : 0.25) : led.kind === 'fault' ? 2.2 : 1.6
        if (led.rack && since - led.position.y * 0.55 < 0.35) power = 4.5
      }
      servers.lights.setColorAt(i, color.multiplyScalar(power))
    })
    servers.lights.instanceColor!.needsUpdate = true
    for (const r of racks) {
      const well = t - healed.get(r.name)! > RACK.height * 0.55
      r.beacon.material.color.copy(well ? green : amber).multiplyScalar(well ? 1.1 : 0.35 + 3 * pulse)
      r.light.color.copy(well ? green : amber)
      // Gentler up close, where it would wash out the name plate.
      const near = THREE.MathUtils.smoothstep(camera.position.distanceTo(r.light.position), 3.5, 13)
      r.light.intensity = well ? 1 + near : 1.2 + near * 3 + (1.5 + near * 6) * pulse
    }
  }

  const walk = (delta: number) => {
    const down = (...names: string[]) => names.some((n) => held.has(n))
    turn(((down('arrowright') ? 1 : 0) - (down('arrowleft', 'q') ? 1 : 0)) * delta * 1.9, ((down('pagedown') ? 1 : 0) - (down('pageup') ? 1 : 0)) * delta * 1.2)
    const ahead = (down('w', 'arrowup') ? 1 : 0) - (down('s', 'arrowdown') ? 1 : 0), side = (down('d') ? 1 : 0) - (down('a') ? 1 : 0)
    if (ahead || side) {
      const pace = (delta * (down('shift') ? 3.6 : 2.2) * (options.feel?.walk ?? 1)) / Math.hypot(ahead, side)
      plan.step(me, (-Math.sin(yaw) * ahead + Math.cos(yaw) * side) * pace, (-Math.cos(yaw) * ahead - Math.sin(yaw) * side) * pace)
    }
    lift.gate(was, me)
    was.copy(me)
    camera.position.copy(me)
    host.dataset.at = `${me.x.toFixed(2)},${me.z.toFixed(2)}`
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
    // What is in the middle of the view, within an arm or two.
    ray.setFromCamera(pointer.set(0, 0), camera)
    aimed = taken ? undefined : picked()
    if (marks !== 'dots' || taken) dots.hide()
    // Looking for what is near a few times a second is enough.
    else if ((since += 1) % 6 === 0) {
      for (const m of markable) m.ticket = ticketed(m.server)
      dots.update(camera, markable.filter((m) => m.id !== 'lift' || !lift.open), aimed)
    }
    hover(aimed, width / 2, height / 2)
  }

  const timer = new THREE.Timer()
  timer.connect(document)
  let elapsed = 3
  const update = (delta: number) => {
    elapsed += delta
    const t = elapsed
    if (!still) time.value = t

    if (walking) walk(delta)
    else if (flight) {
      flight.t = Math.min(1, flight.t + delta / flight.length)
      const k = flight.t < 0.5 ? 4 * flight.t ** 3 : 1 - (-2 * flight.t + 2) ** 3 / 2
      const at = new THREE.Spherical(THREE.MathUtils.lerp(flight.from.radius, flight.to.radius, k),
        THREE.MathUtils.lerp(flight.from.phi, flight.to.phi, k), THREE.MathUtils.lerp(flight.from.theta, flight.to.theta, k))
      controls.target.lerpVectors(flight.fromTarget, flight.toTarget, k)
      camera.position.setFromSpherical(at).add(controls.target)
      lens(THREE.MathUtils.lerp(flight.fromLens, flight.toLens, k))
      if (flight.t === 1) flight = undefined
    }
    if (!walking && held.size) {
      const offset = camera.position.clone().sub(controls.target)
      const around = new THREE.Spherical().setFromVector3(offset)
      const step = delta * around.radius * 0.45
      const ahead = new THREE.Vector3(-Math.sin(around.theta), 0, -Math.cos(around.theta))
      const right = new THREE.Vector3(-ahead.z, 0, ahead.x)
      const move = new THREE.Vector3()
      if (held.has('w') || held.has('arrowup')) move.add(ahead)
      if (held.has('s') || held.has('arrowdown')) move.sub(ahead)
      if (held.has('d') || held.has('arrowright')) move.add(right)
      if (held.has('a') || held.has('arrowleft')) move.sub(right)
      controls.target.addScaledVector(move, step)
      around.theta += ((held.has('e') ? 1 : 0) - (held.has('q') ? 1 : 0)) * delta * 1.2
      around.radius = THREE.MathUtils.clamp(around.radius * (1 + ((held.has('-') ? 1 : 0) - (held.has('+') || held.has('=') ? 1 : 0)) * delta), 1.2, 52)
      camera.position.setFromSpherical(around).add(controls.target)
    }
    if (!walking) {
    if (!flight) controls.update(delta)
    else camera.lookAt(controls.target)
    // The camera cannot wander off the floor.
    const kept = controls.target.clone().clamp(new THREE.Vector3(-FLOOR.x, 0, FLOOR.back), new THREE.Vector3(FLOOR.east, 2.6, FLOOR.front))
    camera.position.add(kept.clone().sub(controls.target))
    controls.target.copy(kept)
    camera.position.y = Math.max(camera.position.y, 0.35)
    }

    // A wall between the camera and the room steps out of the way; inside, there is a ceiling overhead.
    const at = camera.position
    const behind: Record<Side, boolean> = { back: !walking && at.z < FLOOR.back, front: !walking && at.z > FLOOR.front, left: !walking && at.x < -FLOOR.x, right: !walking && at.x > FLOOR.east }
    for (const side of Object.keys(behind) as Side[]) walls[side].visible = !behind[side]
    const indoors = walking || (!Object.values(behind).some(Boolean) && at.y < FLOOR.height)
    walls.ceiling.visible = indoors
    // The wall between the floor and the wing stands while the camera is inside or west of it.
    walls.right.visible = indoors || at.x <= FLOOR.x
    annex.east.visible = !behind.right
    hemisphere.intensity += ((dark ? 0.55 : indoors ? 2.3 : 1.25) + flat - hemisphere.intensity) * (still ? 1 : Math.min(1, delta * 2.5))
    // Eyes adjust indoors.
    renderer.toneMappingExposure += ((indoors ? 1.55 : 1.25) - (dark ? 0.15 : 0) - renderer.toneMappingExposure) * (still ? 1 : Math.min(1, delta * 2.5))

    shift += (covered / 2 - shift) * (still ? 1 : Math.min(1, delta * 4))
    if (!walking && Math.abs(shift) > 0.5) camera.setViewOffset(width, height, shift, 0, width, height)
    else camera.clearViewOffset()

    grade.uniforms.blur.value = walking ? 0 : THREE.MathUtils.smoothstep(camera.position.distanceTo(controls.target), 6, 16)
    grade.uniforms.time.value = still ? 0 : t

    lightLeds(t)
    tv.watch(walking && me.z > FLOOR.wing - 1.5 && me.x < FLOOR.x, !still)
    for (const effect of Object.values(effects)) effect.tick?.(delta, t)
    for (const puff of puffs) {
      const age = still ? puff.offset % 1 : (t * 0.22 + puff.offset) % 1
      puff.sprite.position.set(puff.from.x + Math.sin(age * 7 + puff.offset * 9) * 0.035 * age, puff.from.y + age * 0.42, puff.from.z)
      // The coffee machine's mug is the last to be poured, so its steam is the one that thickens.
      const more = puff.from.x < -7 ? 1 + brewing * 2.5 : 1
      puff.sprite.scale.setScalar((0.07 + age * 0.17) * more)
      puff.sprite.material.opacity = Math.sin(age * Math.PI) * 0.13 * more
    }
    if (!still) {
      servers.rotor.rotation.z -= delta * fan
      outside.drive(delta)
      if (t - logged > 1.3) { logged = t; office.logs[rng() < 0.5 ? 0 : 1].advance() }
    }
    // Lightning, far off and not often. Somebody who has asked for less movement still hears the thunder.
    const since = t - strike
    outside.flash.value = still ? 0 : flashAt(since)
    moon.intensity = night.moonPower + outside.flash.value * 5
    if (since >= 0 && since - delta < 0) options.sound?.thunder()
    if (since > 3) strike = t + untilStrike(night.lightning, rng())
    // Orbiting, the listener is at what is looked at, not out where the camera floats; walking, at the eye.
    const ahead = camera.getWorldDirection(heading)
    const ear = walking ? camera.position : controls.target
    options.sound?.listen([ear.x, ear.y, ear.z], [ahead.x, ahead.y, ahead.z], walking)
    if (t - ticked > 15) { ticked = t; office.clock.paint() }

    // From across the building the racks are one tag (named ''); close up each has its own. A tag stays clear
    // of the two panels at the top, and tags that would cover each other are stacked downwards.
    const near = !walking || Math.hypot(me.x - THREE.MathUtils.clamp(me.x, racks[0].x, racks[racks.length - 1].x), me.z - RACK.z) < 3.6
    const inSight = walking ? me.z < FLOOR.wing && me.x < FLOOR.x && Math.hypot(me.x - racks[2].x, me.z - RACK.z) < 9 : !current.startsWith('wing-')
    const placed: { x: number; y: number }[] = []
    const show = (name: string, at: THREE.Vector3, wanted: boolean) => {
      const top = at.project(camera)
      const x = (top.x * 0.5 + 0.5) * width
      let y = Math.max(x < 510 ? 165 : x > width - 540 ? 90 : 40, (-top.y * 0.5 + 0.5) * height)
      const visible = wanted && top.z < 1 && Math.abs(top.x) < 1 && top.y > -1
      if (visible) {
        y = stackTag(placed, x, y)
      }
      options.onLabel(name, x, y, visible)
    }
    for (const r of racks) show(r.name, new THREE.Vector3(r.x, RACK.height + 0.42, RACK.z + 0.3), inSight && near)
    show('', new THREE.Vector3(racks[2].x, RACK.height + 0.42, RACK.z + 0.3), inSight && !near)
  }

  together(scene)

  // The first picture draws the shadows, with every wall up and the ceiling on.
  let ready = false
  const warmed = warmShaders(renderer, scene, camera, levels[level].post).then(() => {
    if (gone) return
    renderer.shadowMap.needsUpdate = true
    culling.warm(() => {
      if (levels[level].post) composer.render()
      else renderer.render(scene, camera)
    })
    lid.visible = false
    ready = true
    // The other way of drawing, which a change of quality needs, is built while the room is already in use.
    return Promise.all([warmShaders(renderer, scene, camera, !levels[level].post), wet && warmShaders(renderer, wet.scene, camera, true)])
  })

  let lost = false
  const fail = () => {
    if (lost) return
    lost = true
    renderer.setAnimationLoop(null)
    document.exitPointerLock?.()
    options.onLost()
  }
  renderer.domElement.addEventListener('webglcontextlost', fail)

  let hidden = false
  const due = everySoOften()
  const meter = rateMeter(host, renderer, () => level)
  let drawn = 0
  const frame = (stamp: number) => {
    // Behind the menu ten pictures a second show a changed setting, and say nothing about speed.
    if (pause.held && stamp - drawn < 100) return
    drawn = stamp
    const frameStarted = performance.now()
    timer.update(stamp)
    if (!ready) return
    const real = timer.getDelta()
    if (hidden) { smooth.clear(); return }
    if (walking && !taken) smooth.frame(stamp)
    else smooth.clear()
    update(Math.min(real, 0.05))
    culling.update(camera)
    // Counted over all the passes of a frame, and left on the page for the budget to be checked against.
    renderer.info.autoReset = false
    renderer.info.reset()
    if (due()) {
      if (levels[level].post) composer.render()
      else renderer.render(scene, camera)
      meter.frame(stamp)
    }
    if (!pause.held) speed.frame(real)
    if (spare !== thrifty()) { spare = !spare; speed.choose(wanted, start3d) }
    cpuMs += performance.now() - frameStarted
    frames++
    shown += real
    if (shown >= 1) {
      const { render, memory } = renderer.info
      const allLights: THREE.Light[] = []
      scene.traverse((o) => { if (o instanceof THREE.Light && o.visible) allLights.push(o) })
      const shadowCasters = allLights.filter((light) => light.castShadow) as (THREE.Light & { shadow: { mapSize: THREE.Vector2 } })[]
      host.dataset.stats = JSON.stringify({
        level, calls: render.calls, triangles: render.triangles, geometries: memory.geometries, textures: memory.textures,
        lights: allLights.length, shadowCasters: shadowCasters.length,
        shadowMaps: shadowCasters.map((light) => `${light.shadow.mapSize.x}x${light.shadow.mapSize.y}`),
        passes: levels[level].post ? composer.passes.filter((pass) => pass.enabled).length : 1,
        pixelRatio: renderer.getPixelRatio(), width, height, cpuFrameMs: +(cpuMs / frames).toFixed(2),
      })
      frames = shown = cpuMs = 0
    }
    host.dataset.ready = 'true'
  }
  const draw = (stamp: number) => {
    try { frame(stamp) } catch (e) {
      console.error(e)
      fail()
    }
  }
  const visibility = () => {
    if (document.hidden) {
      held.clear()
      renderer.setAnimationLoop(null)
    } else renderer.setAnimationLoop(draw)
  }
  document.addEventListener('visibilitychange', visibility)
  if (!document.hidden) renderer.setAnimationLoop(draw)

  // Text painted before the fonts arrived is painted again.
  void document.fonts.load("16px 'JetBrains Mono Variable'").then(() => office.monitor.paint())

  return {
    view: (name) => view(name),
    lock: () => lock(),
    marks: (next, server) => {
      marks = next
      ticket = server
      for (const a of answers) a.outline.visible = marks !== 'off' && a.id === over
    },
    input: (input) => {
      held.clear()
      taken = input === 'screen' || input === 'phone'
      if (!taken) return
      dots.hide()
      document.exitPointerLock?.()
      aimed = undefined
      hover(undefined, 0, 0)
    },
    wing: annex.rooms,
    /** For tools/stage-check.mjs: what goes through, floats or covers writing. */
    audit: () => audit(scene),
    doors: [...through, ...annex.through],
    /** For the measuring scripts: stand somewhere at eye height, facing a heading. */
    stand: (x, z, heading) => {
      if (!walking) view('office')
      me.set(x, EYE, z)
      yaw = heading
      pitch = -0.05
    },
    weather: night.weather,
    hide: (yes) => { hidden = yes },
    cover: (pixels) => {
      covered = pixels
      // On foot the walker stays put; a panel only lies over the picture.
      if (!walking) view(current, 1.1)
    },
    health: (name, next) => {
      if (next === (healed.get(name) !== Infinity)) return
      healed.set(name, next ? elapsed : Infinity)
      office.monitor.paint()
      repaintLaptops()
    },
    quality: (next) => speed.choose(wanted = next, start3d),
    still: (next) => { still = next; if (next) { outside.flash.value = 0; moon.intensity = night.moonPower } },
    dispose: () => {
      keep()
      window.removeEventListener('pagehide', keep)
      document.removeEventListener('pointerlockchange', looking)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('blur', away)
      renderer.domElement.removeEventListener('webglcontextlost', fail)
      renderer.setAnimationLoop(null)
      observer.disconnect()
      document.exitPointerLock?.()
      timer.dispose()
      controls.dispose()
      host.removeEventListener('keydown', down)
      host.removeEventListener('keyup', release)
      host.removeEventListener('blur', forget)
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh
        mesh.geometry?.dispose()
        for (const m of [mesh.material].flat()) {
          if (!m) continue
          ;(m as THREE.MeshBasicMaterial).map?.dispose()
          m.dispose()
        }
        if (o instanceof THREE.Light) o.dispose()
      })
      unbake()
      disposeScreens()
      tv.dispose()
      environment.dispose()
      pmrem.dispose()
      for (const pass of composer.passes) pass.dispose()
      composer.dispose()
      gone = true
      meter.dispose()
      renderer.domElement.remove()
      // Not while shaders are still being built: the wait for them looks at what would be gone.
      void warmed.then(() => {
        renderer.dispose()
        renderer.forceContextLoss()
      })
    },
  }
}
