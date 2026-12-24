/**
 * Data center and physical security props, seen up close or worked: doors that open, drives that pull out, lamps that
 * show a state. Each is a group standing on its own origin (the middle of its foot, or of its back for a thing that
 * hangs on a wall), facing +z. `tick(dt)` moves whatever moves. Parts that never move are joined per material, so a
 * prop costs a handful of draws. The shapes were sketched with Gemini and rebuilt here.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const solid = (color: number, roughness = 0.6, metalness = 0.2) => new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: true })
const glassy = (color: number, opacity: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.12, metalness: 0.1, transparent: true, opacity, depthWrite: false })
const lit = (color: number) => new THREE.MeshBasicMaterial({ color })

export const m = {
  dark: solid(0x2a3038), slate: solid(0x3f4a57), steel: solid(0x8b99a8, 0.4, 0.6), bright: solid(0xc2ccd6, 0.3, 0.7),
  white: solid(0xd0d7df), brown: solid(0x5c5349), tan: solid(0x9b8d7a), wood: solid(0x7a624a), glass: glassy(0x98b6cc, 0.28),
  warmGlass: glassy(0xaca496, 0.22), blue: solid(0x3c6f9c), amber: solid(0xc48a3a), green: solid(0x3f8f66), brass: solid(0xb89650, 0.4, 0.7),
  lampOk: lit(0x4ee08a), lampWarn: lit(0xefa53a), lampFail: lit(0xff5a48), lampOff: lit(0x3a4148),
}

type V = [number, number, number]
const unit = new THREE.BoxGeometry(1, 1, 1)

/** A box of the given size with its middle at the given place. */
export function box(into: THREE.Object3D, [w, h, d]: V, material: THREE.Material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(unit, material)
  mesh.scale.set(w, h, d)
  mesh.position.set(x, y, z)
  into.add(mesh)
  return mesh
}
export function cyl(into: THREE.Object3D, r: number, h: number, material: THREE.Material, x = 0, y = 0, z = 0, rx = 0, rz = 0, sides = 8) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, sides), material)
  mesh.position.set(x, y, z)
  mesh.rotation.set(rx, 0, rz)
  into.add(mesh)
  return mesh
}

/** Join a group's own plain meshes, one per material. Groups inside it (the parts that move) are left alone. */
export function fuse<T extends THREE.Object3D>(group: T): T {
  const by = new Map<THREE.Material, THREE.Mesh[]>()
  for (const child of group.children) {
    if (!(child instanceof THREE.Mesh) || child instanceof THREE.InstancedMesh || child.userData.keep) continue
    const material = child.material as THREE.Material
    by.set(material, [...(by.get(material) ?? []), child])
  }
  for (const [material, meshes] of by) {
    if (meshes.length < 2) continue
    const parts = meshes.map((mesh) => {
      mesh.updateMatrix()
      const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()
      return g.applyMatrix4(mesh.matrix)
    })
    group.add(new THREE.Mesh(mergeGeometries(parts), material))
    for (const mesh of meshes) group.remove(mesh)
    for (const part of parts) part.dispose()
  }
  return group
}
const sub = (into: THREE.Object3D, x = 0, y = 0, z = 0) => {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  into.add(g)
  return g
}

/** A flat face with something drawn on it, lit by itself. */
export function face(into: THREE.Object3D, w: number, h: number, map: THREE.Texture, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map }))
  mesh.position.set(x, y, z)
  into.add(mesh)
  return mesh
}
export function words(w: number, h: number, lines: string[], back: string, ink: string) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')!
  g.fillStyle = back
  g.fillRect(0, 0, w, h)
  g.fillStyle = ink
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const size = Math.floor(h / (lines.length + 1.2))
  g.font = `700 ${size}px "Source Sans 3 Variable", sans-serif`
  lines.forEach((t, i) => g.fillText(t, w / 2, (h * (i + 1)) / (lines.length + 1), w - 12))
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

/** Something that goes from 0 to 1 and back over a short time: a door, a drive, a tile. */
function slide(apply: (v: number) => void, seconds = 0.4) {
  let now = 0, want = 0
  apply(0)
  return {
    set: (v: number) => { want = THREE.MathUtils.clamp(v, 0, 1) },
    get: () => want,
    tick(dt: number) {
      if (now === want) return
      now += Math.sign(want - now) * Math.min(Math.abs(want - now), dt / seconds)
      apply(now * now * (3 - 2 * now))
    },
  }
}

export type Openable = { group: THREE.Group; setOpen: (v: number) => void; tick: (dt: number) => void }
const openable = (group: THREE.Group, apply: (v: number) => void): Openable => {
  const s = slide(apply)
  return { group, setOpen: s.set, tick: s.tick }
}
/** A door on a left-hand hinge at x = `left`, swinging towards +z. */
export function hinged(group: THREE.Group, left: number, z: number, angle: number, make: (leaf: THREE.Group) => void) {
  const leaf = sub(group, left, 0, z)
  make(leaf)
  fuse(leaf)
  fuse(group)
  return openable(group, (v) => (leaf.rotation.y = -v * angle))
}

/** 1. A rack with a glass door and room for 42 units. */
export function glassRack(): Openable {
  const g = new THREE.Group(), w = 0.62, h = 2.02, d = 0.88, t = 0.032
  for (const y of [t / 2, h - t / 2]) box(g, [w, t, d], m.dark, 0, y)
  for (const s of [-1, 1]) box(g, [t, h - t * 2, d], m.slate, (s * (w - t)) / 2, h / 2)
  box(g, [w - t * 2, h - t * 2, t], m.slate, 0, h / 2, -d / 2 + t / 2)
  for (const x of [-0.24, 0.24]) for (const z of [d / 2 - 0.08, -d / 2 + 0.1]) box(g, [0.025, 1.88, 0.025], m.bright, x, h / 2, z)
  const dw = w - t * 2, dh = h - t * 2
  return hinged(g, -w / 2 + t, d / 2 + 0.006, 1.65, (leaf) => {
    for (const x of [0.019, dw - 0.019]) box(leaf, [0.038, dh, 0.022], m.dark, x, h / 2, 0.011)
    for (const y of [h / 2 + dh / 2 - 0.019, h / 2 - dh / 2 + 0.019]) box(leaf, [dw - 0.076, 0.038, 0.022], m.dark, dw / 2, y, 0.011)
    box(leaf, [dw - 0.084, dh - 0.084, 0.008], m.glass, dw / 2, h / 2, 0.011)
    cyl(leaf, 0.012, 0.16, m.bright, dw - 0.025, h / 2, 0.036)
  })
}

export type DriveState = 'ok' | 'busy' | 'failed' | 'empty'
export type Server = {
  group: THREE.Group
  pullDrive: (i: number) => void
  insertDrive: (i: number) => void
  setDrive: (i: number, state: DriveState) => void
  setPower: (on: boolean) => void
  tick: (dt: number) => void
}

/** A server chassis open at the front, one bay and one sled with depth for each drive. */
function server(width: number, height: number, depth: number, body: THREE.Material, columns: number, states: DriveState[], extra?: (g: THREE.Group) => void): Server {
  const g = new THREE.Group(), rows = Math.ceil(states.length / columns)
  const bayW = (width - 0.08) / columns, bayH = (height - 0.008) / rows, bayD = 0.16, front = depth / 2
  // The shell round the bays, then the solid rear half.
  box(g, [width, height, depth - bayD], body, 0, height / 2, -bayD / 2)
  for (const y of [0.002, height - 0.002]) box(g, [width, 0.004, bayD], body, 0, y, front - bayD / 2)
  for (const s of [-1, 1]) box(g, [0.004, height, bayD], body, s * (width / 2 - 0.002), height / 2, front - bayD / 2)
  // The solid strip to the right carries the power lamp.
  box(g, [0.072, height - 0.008, bayD], body, width / 2 - 0.038, height / 2, front - bayD / 2)
  for (let c = 1; c < columns; c++) box(g, [0.004, height - 0.008, bayD], body, -width / 2 + 0.004 + c * bayW, height / 2, front - bayD / 2)
  for (let r = 1; r < rows; r++) box(g, [width - 0.08, 0.004, bayD], body, -0.036, 0.004 + r * bayH, front - bayD / 2)
  for (const s of [-1, 1]) box(g, [0.012, 0.018, depth - 0.04], m.bright, s * (width / 2 + 0.012), height / 2)
  extra?.(g)
  const power = box(g, [0.012, 0.012, 0.006], m.lampOk, width / 2 - 0.035, height / 2 - (rows > 1 ? 0.03 : 0), front + 0.004)
  power.userData.keep = true
  fuse(g)

  const sleds = states.map((_, i) => {
    const column = i % columns, row = rows - 1 - Math.floor(i / columns)
    const sled = sub(g, -width / 2 + 0.004 + (column + 0.5) * bayW, 0.004 + (row + 0.5) * bayH, front)
    const tall = bayH - 0.01
    box(sled, [bayW - 0.01, tall, 0.012], m.steel, 0, 0, 0.006)
    box(sled, [bayW - 0.016, tall - 0.008, 0.14], m.slate, 0, 0, -0.07)
    box(sled, [bayW * 0.5, 0.006, 0.006], m.dark, -bayW * 0.1, -tall / 2 + 0.008, 0.015)
    fuse(sled)
    const lamp = box(sled, [0.008, 0.008, 0.006], m.lampOk, bayW / 2 - 0.016, tall / 2 - 0.01, 0.015)
    return { sled, lamp, out: slide((v) => (sled.position.z = front + v * 0.15), 0.3) }
  })
  let on = true, clock = 0
  const light = () => {
    power.material = on ? m.lampOk : m.lampOff
    sleds.forEach(({ sled, lamp }, i) => {
      const state = states[i]
      sled.visible = state !== 'empty'
      lamp.material = !on ? m.lampOff : state === 'ok' ? m.lampOk : state === 'busy' ? (Math.floor(clock * 8) % 2 ? m.lampOff : m.lampWarn) : Math.floor(clock * 4) % 2 ? m.lampOff : m.lampFail
    })
  }
  light()
  return {
    group: g,
    pullDrive: (i) => sleds[i]?.out.set(1),
    insertDrive: (i) => sleds[i]?.out.set(0),
    setDrive: (i, state) => { if (sleds[i]) { states[i] = state; light() } },
    setPower: (yes) => { on = yes; light() },
    tick(dt) {
      clock += dt
      for (const s of sleds) s.out.tick(dt)
      light()
    },
  }
}

/** 2. A thin server with four drives. */
export const thinServer = (states: DriveState[] = ['ok', 'ok', 'busy', 'ok']) => server(0.44, 0.044, 0.54, m.dark, 4, [...states])

/** 7. A large old server with eight drives, a handle and a name on a small display. */
export const largeServer = (name = 'NODE-OLD04', states: DriveState[] = ['ok', 'busy', 'ok', 'failed', 'ok', 'ok', 'empty', 'ok']) =>
  server(0.48, 0.176, 0.58, m.brown, 4, [...states], (g) => {
    cyl(g, 0.009, 0.14, m.brass, -0.258, 0.088, 0.318)
    face(g, 0.06, 0.03, words(192, 96, [name], '#20262d', '#f0c06d'), 0.204, 0.13, 0.296)
  })

/** 3. A glass wall section with a pair of doors that slide apart, across x. */
export function aisleDoor(width = 1.6, height = 2.05): Openable {
  const g = new THREE.Group(), side = width * 0.22, leaf = width / 2 - side
  box(g, [width, 0.08, 0.09], m.white, 0, height - 0.04)
  for (const s of [-1, 1]) {
    box(g, [0.06, height - 0.08, 0.08], m.white, s * (width / 2 - 0.03), (height - 0.08) / 2)
    box(g, [side - 0.06, height - 0.12, 0.012], m.glass, s * (width / 2 - 0.06 - (side - 0.06) / 2), (height - 0.08) / 2)
  }
  const leaves = [-1, 1].map((s) => {
    const l = sub(g, (s * leaf) / 2, 0, 0.03)
    box(l, [leaf - 0.01, height - 0.14, 0.018], m.glass, 0, (height - 0.1) / 2)
    box(l, [0.025, 0.3, 0.03], m.steel, -s * (leaf / 2 - 0.05), 1.05, 0.012)
    return l
  })
  fuse(g)
  return openable(g, (v) => leaves.forEach((l, i) => (l.position.x = (i ? 1 : -1) * (leaf / 2 + v * leaf * 0.92))))
}

/** 4. A cable tray hung at `y`, with three runs of cable along x. */
export function trayRun(length: number, y: number) {
  const g = new THREE.Group()
  box(g, [length, 0.018, 0.26], m.bright, 0, y)
  for (const z of [-0.125, 0.125]) box(g, [length, 0.06, 0.014], m.bright, 0, y + 0.03, z)
  ;[m.blue, m.amber, m.green].forEach((c, i) => cyl(g, 0.016, length - 0.02, c, 0, y + 0.026, (i - 1) * 0.05, 0, Math.PI / 2))
  return { group: fuse(g) }
}

/** 5. A control desk with a curved row of three screens. */
export function controlDesk(screens: THREE.Texture[]) {
  const g = new THREE.Group()
  box(g, [1.65, 0.04, 0.72], m.white, 0, 0.74)
  for (const x of [-0.7, 0.7]) box(g, [0.08, 0.72, 0.62], m.slate, x, 0.36)
  screens.slice(0, 3).forEach((map, i) => {
    const s = sub(g, (i - 1) * 0.5, 0.766, i === 1 ? -0.18 : -0.1)
    s.rotation.y = (1 - i) * 0.35
    box(s, [0.14, 0.016, 0.1], m.dark, 0, 0.008)
    box(s, [0.032, 0.16, 0.028], m.dark, 0, 0.09, -0.02)
    box(s, [0.46, 0.27, 0.024], m.dark, 0, 0.28)
    fuse(s)
    face(s, 0.42, 0.23, map, 0, 0.28, 0.014)
  })
  return { group: fuse(g) }
}

/** 6. A tall old cabinet, hollow, with shelves behind a vented door and a handwritten label. */
export function oldCabinet(label = 'Old DB - do not unplug'): Openable {
  const g = new THREE.Group(), w = 0.66, h = 1.98, d = 0.78
  for (const s of [-1, 1]) box(g, [0.025, h, d - 0.03], m.brown, s * (w / 2 - 0.0125), h / 2, -0.015)
  for (const y of [0.04, h - 0.02]) box(g, [w, 0.04, d - 0.03], m.brown, 0, y, -0.015)
  box(g, [w - 0.05, h - 0.08, 0.02], m.dark, 0, h / 2, -d / 2 + 0.01)
  for (const [i, y] of [0.4, 0.85, 1.3, 1.65].entries()) {
    box(g, [w - 0.05, 0.018, d - 0.08], m.steel, 0, y, -0.02)
    box(g, [0.42 - i * 0.03, 0.09 + (i % 2) * 0.08, 0.5], i % 2 ? m.tan : m.slate, (i % 2 ? 0.05 : -0.04), y + 0.055 + (i % 2) * 0.04, -0.02)
    box(g, [0.014, 0.014, 0.006], i === 2 ? m.lampWarn : m.lampOk, -0.12, y + 0.05, 0.235)
  }
  return hinged(g, -w / 2, d / 2 - 0.009, 1.5, (leaf) => {
    box(leaf, [w, h, 0.028], m.tan, w / 2, h / 2, 0.014)
    for (let i = 0; i < 6; i++) box(leaf, [0.38, 0.022, 0.01], m.dark, w / 2, 0.41 + i * 0.05, 0.032)
    face(leaf, 0.3, 0.11, words(384, 140, [label], '#e5dcc5', '#2a3038'), w / 2, 1.55, 0.03)
  })
}

/** 8. A tape library, hollow behind its window, with cartridges on shelves and an arm that fetches them. */
export function tapeLibrary(width = 0.78) {
  const g = new THREE.Group(), h = 1.68, d = 0.62, low = 0.36, high = 1.48
  box(g, [width, low, d], m.brown, 0, low / 2)
  box(g, [width, h - high, d], m.brown, 0, (h + high) / 2)
  for (const s of [-1, 1]) box(g, [0.08, high - low, d], m.brown, s * (width / 2 - 0.04), (low + high) / 2)
  box(g, [width - 0.16, high - low, 0.03], m.dark, 0, (low + high) / 2, -d / 2 + 0.015)
  const inner = width - 0.2
  for (let row = 0; row < 6; row++) {
    const y = low + 0.03 + row * 0.18
    box(g, [width - 0.16, 0.012, 0.22], m.steel, 0, y, -d / 2 + 0.14)
    for (let i = 0, x = -inner / 2; x <= inner / 2; i++, x += 0.085) {
      if ((i * 7 + row * 3) % 6 === 0) continue
      box(g, [0.07, 0.11, 0.16], [m.blue, m.blue, m.amber, m.green][(i + row) % 4], x, y + 0.062, -d / 2 + 0.13)
      box(g, [0.045, 0.03, 0.004], m.white, x, y + 0.08, -d / 2 + 0.213)
    }
  }
  box(g, [width - 0.16, high - low, 0.008], m.warmGlass, 0, (low + high) / 2, d / 2 - 0.02).userData.keep = true
  fuse(g)
  const rail = sub(g, 0, 0, 0.04)
  cyl(rail, 0.012, high - low, m.bright, 0, (low + high) / 2)
  const hand = sub(rail, 0, 0.6, 0)
  cyl(hand, 0.045, 0.07, m.brass)
  for (const x of [-0.03, 0.03]) box(hand, [0.012, 0.025, 0.14], m.bright, x, 0, -0.09)
  let slot = 0, clock = 0
  const from = new THREE.Vector2(0, 0.6), to = new THREE.Vector2(0, 0.6)
  const moveToSlot = (i: number) => {
    slot = i
    from.set(rail.position.x, hand.position.y)
    to.set((((i * 0.618) % 1) - 0.5) * (inner - 0.1), low + 0.09 + (i % 6) * 0.18)
    clock = 0
  }
  return {
    group: g, moveToSlot,
    /** Left alone, the arm goes on to another slot every couple of seconds. */
    tick(dt: number) {
      clock += dt
      if (clock > 2.4) moveToSlot(slot + 1)
      const p = Math.min(1, clock * 1.8), e = p * p * (3 - 2 * p)
      rail.position.x = THREE.MathUtils.lerp(from.x, to.x, e)
      hand.position.y = THREE.MathUtils.lerp(from.y, to.y, e)
    },
  }
}

/** 9. A raised floor tile that lifts off its pedestals and shows the cables. */
export function floorTile(): Openable {
  const g = new THREE.Group()
  box(g, [0.6, 0.004, 0.6], m.dark, 0, 0.002)
  ;[m.blue, m.amber, m.green].forEach((c, i) => cyl(g, 0.02, 0.58, c, 0, 0.026, (i - 1) * 0.12, 0, Math.PI / 2))
  for (const x of [-0.27, 0.27]) for (const z of [-0.27, 0.27]) cyl(g, 0.018, 0.05, m.steel, x, 0.025, z)
  fuse(g)
  const tile = sub(g)
  box(tile, [0.585, 0.03, 0.585], m.tan, 0, 0.065)
  for (let i = 0; i < 4; i++) box(tile, [0.4, 0.002, 0.03], m.dark, 0, 0.081, -0.12 + i * 0.08)
  fuse(tile)
  return openable(g, (v) => { tile.position.set(v * 0.5, v * 0.05, 0); tile.rotation.z = -v * 0.12 })
}

/** 10. A wire gate in a frame, padlocked. Its hinge is on the left. */
export function cageGate(width = 1.4, height = 1.9): Openable {
  const g = new THREE.Group()
  for (const s of [-1, 1]) box(g, [0.05, height, 0.05], m.slate, (s * width) / 2, height / 2)
  box(g, [width, 0.05, 0.05], m.slate, 0, height)
  const inner = width - 0.08
  return hinged(g, -width / 2 + 0.03, 0, 1.45, (leaf) => {
    for (const y of [0.08, height / 2, height - 0.1]) box(leaf, [inner, 0.04, 0.035], m.slate, inner / 2, y)
    for (let x = 0.02; x <= inner; x += (inner - 0.04) / 8) cyl(leaf, 0.009, height - 0.18, m.steel, x, height / 2 - 0.01, 0, 0, 0, 6)
    box(leaf, [0.06, 0.08, 0.03], m.brass, inner - 0.08, 0.96, 0.03)
  })
}

/** 11. A workbench with spare drives, screwdrivers and a server with its lid off. */
export function workbench() {
  const g = new THREE.Group()
  box(g, [1.5, 0.05, 0.72], m.wood, 0, 0.78)
  for (const x of [-0.66, 0.66]) for (const z of [-0.28, 0.28]) box(g, [0.055, 0.76, 0.055], m.slate, x, 0.38, z)
  for (const x of [-0.52, -0.36]) box(g, [0.11, 0.028, 0.15], m.steel, x, 0.82, 0.1)
  for (let i = 0; i < 3; i++) {
    cyl(g, 0.011, 0.07, m.amber, -0.48 + i * 0.04, 0.817, -0.1, Math.PI / 2)
    cyl(g, 0.004, 0.11, m.bright, -0.48 + i * 0.04, 0.817, -0.19, Math.PI / 2)
  }
  box(g, [0.46, 0.012, 0.44], m.brown, 0.34, 0.811)
  for (const s of [-1, 1]) {
    box(g, [0.012, 0.08, 0.44], m.brown, 0.34 + s * 0.224, 0.845)
    box(g, [0.46, 0.08, 0.012], m.brown, 0.34, 0.845, s * 0.214)
  }
  box(g, [0.16, 0.008, 0.16], m.green, 0.28, 0.822, -0.04)
  for (let i = 0; i < 4; i++) box(g, [0.012, 0.05, 0.14], m.bright, 0.42 + i * 0.022, 0.842, 0.05)
  return { group: fuse(g) }
}

/** 12. A floor-standing cooling unit: a fan turning in a round housing, and its temperature. */
export function coolingUnit(body: THREE.Material = m.tan, temperature = '19.5°C') {
  const g = new THREE.Group()
  box(g, [0.84, 1.88, 0.56], body, 0, 0.94)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 6, 16), m.slate)
  ring.position.set(0, 1.3, 0.3)
  g.add(ring)
  cyl(g, 0.29, 0.012, m.dark, 0, 1.3, 0.286, Math.PI / 2, 0, 16)
  for (let i = 0; i < 9; i++) box(g, [0.66, 0.018, 0.012], m.slate, 0, 0.14 + i * 0.045, 0.286)
  face(g, 0.28, 0.14, words(256, 128, [temperature], '#2a3038', '#9ad1ad'), 0, 0.72, 0.284)
  fuse(g)
  const fan = sub(g, 0, 1.3, 0.305)
  cyl(fan, 0.05, 0.03, m.steel, 0, 0, 0, Math.PI / 2)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    box(fan, [0.09, 0.22, 0.008], m.steel, -Math.sin(a) * 0.15, Math.cos(a) * 0.15).rotation.set(0, 0, a)
  }
  fuse(fan)
  // Guard bars in front of the blades.
  for (let i = 0; i < 4; i++) box(g, [0.6, 0.008, 0.008], m.dark, 0, 1.3, 0.335).rotation.z = (i * Math.PI) / 4
  return { group: fuse(g), tick: (dt: number) => { fan.rotation.z -= dt * 4.5 } }
}

export type ReaderState = 'idle' | 'granted' | 'denied' | 'offline'
/** 13. A card reader for a wall. Its origin is the middle of its back. */
export function cardReader() {
  const g = new THREE.Group()
  box(g, [0.09, 0.15, 0.032], m.dark, 0, 0, 0.016)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.004, 4, 12), m.steel)
  ring.position.set(0, -0.022, 0.034)
  g.add(ring)
  const lamp = box(g, [0.064, 0.014, 0.008], m.lampWarn, 0, 0.05, 0.035)
  let state: ReaderState = 'idle', clock = 0
  const show = () => (lamp.material = state === 'idle' ? m.lampWarn : state === 'granted' ? m.lampOk : state === 'denied' && Math.floor(clock * 10) % 2 === 0 ? m.lampFail : m.lampOff)
  return { group: g, setState: (s: ReaderState) => { state = s; show() }, tick: (dt: number) => { clock += dt; show() } }
}

/** 14. An employee's badge on its lanyard, hanging from its origin. */
export function badge(name: string, role: string) {
  const g = new THREE.Group()
  for (const s of [-1, 1]) box(g, [0.012, 0.13, 0.003], m.blue, s * 0.022, -0.055).rotation.z = s * 0.34
  box(g, [0.094, 0.14, 0.004], m.white, 0, -0.18)
  face(g, 0.088, 0.134, words(256, 384, ['ACCESS ID', name, role], '#e6eaef', '#2a3038'), 0, -0.18, 0.003)
  return { group: fuse(g) }
}

/** 15. A door in its frame with a closer and a handle, glass or solid, hinged on the left. */
export function securityDoor(glass = true): Openable {
  const g = new THREE.Group(), w = 0.94, h = 2.02
  for (const s of [-1, 1]) box(g, [0.06, h, 0.12], m.slate, (s * w) / 2, h / 2)
  box(g, [w + 0.06, 0.06, 0.12], m.slate, 0, h)
  box(g, [0.22, 0.055, 0.06], m.steel, -0.22, h - 0.08, 0.06)
  const dw = w - 0.06
  return hinged(g, -w / 2 + 0.03, 0, 1.55, (leaf) => {
    box(leaf, [dw, h - 0.04, 0.042], glass ? m.glass : m.brown, dw / 2, h / 2)
    cyl(leaf, 0.014, 0.22, m.bright, dw - 0.1, h / 2, 0.055)
    for (const y of [h / 2 - 0.09, h / 2 + 0.09]) box(leaf, [0.02, 0.02, 0.04], m.bright, dw - 0.1, y, 0.035)
  })
}

/** 16. A bullet or dome camera. Its origin is where it is fixed to the ceiling or an arm; it hangs from there. */
export function cctv(kind: 'bullet' | 'dome') {
  const g = new THREE.Group()
  cyl(g, 0.05, 0.02, m.white, 0, -0.01, 0, 0, 0, 12)
  const head = sub(g, 0, kind === 'dome' ? -0.04 : -0.11)
  let lamp: THREE.Mesh
  if (kind === 'bullet') {
    cyl(g, 0.012, 0.09, m.steel, 0, -0.06)
    cyl(head, 0.042, 0.18, m.white, 0, 0, 0.03, Math.PI / 2, 0, 10)
    cyl(head, 0.028, 0.02, m.dark, 0, 0, 0.125, Math.PI / 2, 0, 10)
    lamp = box(head, [0.012, 0.012, 0.008], m.lampOk, 0, 0.045, 0.08)
  } else {
    cyl(g, 0.078, 0.036, m.white, 0, -0.035, 0, 0, 0, 12)
    head.add(new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), m.dark))
    head.position.y = -0.05
    cyl(head, 0.018, 0.02, m.steel, 0, -0.025, 0.045, Math.PI / 2 - 0.4)
    lamp = box(g, [0.012, 0.01, 0.008], m.lampOk, 0, -0.035, 0.078)
  }
  return {
    group: g,
    setOnline: (on: boolean) => { lamp.material = on ? m.lampOk : m.lampFail },
    /** Turn to a point in the scene. */
    lookAt: (x: number, y: number, z: number) => { head.lookAt(x, y, z) },
  }
}

/** 17. A door controller on a wall, its board and labelled terminals behind a hinged lid. */
export function doorController(): Openable {
  const g = new THREE.Group()
  box(g, [0.36, 0.44, 0.02], m.slate, 0, 0, 0.01)
  for (const s of [-1, 1]) {
    box(g, [0.012, 0.44, 0.08], m.slate, s * 0.174, 0, 0.06)
    box(g, [0.36, 0.012, 0.08], m.slate, 0, s * 0.214, 0.06)
  }
  face(g, 0.3, 0.36, words(256, 300, ['12V +', 'GND', 'LOCK', 'REX', 'DOOR SENSE'], '#335c44', '#e8edf2'), 0, 0, 0.022)
  for (let i = 0; i < 5; i++) box(g, [0.04, 0.022, 0.02], m.brass, 0.12, 0.12 - i * 0.06, 0.032)
  return hinged(g, -0.18, 0.102, 1.7, (leaf) => {
    box(leaf, [0.36, 0.44, 0.016], m.steel, 0.18, 0, 0.008)
    cyl(leaf, 0.012, 0.012, m.dark, 0.32, 0, 0.02, Math.PI / 2)
  })
}

/** 18. Six screens on a floor stand, each showing its own texture. */
export function monitorWall(screens: THREE.Texture[]) {
  const g = new THREE.Group()
  box(g, [1.74, 0.86, 0.08], m.dark, 0, 1.05, -0.02)
  for (const x of [-0.55, 0.55]) {
    box(g, [0.1, 0.66, 0.1], m.slate, x, 0.33, -0.02)
    box(g, [0.14, 0.03, 0.4], m.slate, x, 0.015, -0.02)
  }
  fuse(g)
  for (let i = 0; i < 6; i++) {
    const map = screens[i] ?? words(256, 160, [`CAM ${i + 1}`], '#2a3340', '#9ad1ad')
    face(g, 0.5, 0.34, map, -0.54 + (i % 3) * 0.54, i < 3 ? 1.24 : 0.86, 0.026)
  }
  return { group: g }
}

/** A rack's worth of thin servers as two instanced meshes, however many there are. */
export function serverStack(count = 40) {
  const g = new THREE.Group()
  const bodies = new THREE.InstancedMesh(unit, m.slate, count), sleds = new THREE.InstancedMesh(unit, m.steel, count * 4)
  const lamps = new THREE.InstancedMesh(unit, lit(0xffffff), count * 4)
  const at = new THREE.Matrix4(), tint = new THREE.Color()
  for (let u = 0; u < count; u++) {
    const y = u * 0.047 + 0.022
    bodies.setMatrixAt(u, at.makeScale(0.44, 0.042, 0.54).setPosition(0, y, 0))
    for (let i = 0; i < 4; i++) {
      const n = u * 4 + i, x = -0.15 + i * 0.09
      sleds.setMatrixAt(n, at.makeScale(0.08, 0.032, 0.012).setPosition(x, y, 0.276))
      lamps.setMatrixAt(n, at.makeScale(0.008, 0.008, 0.004).setPosition(x + 0.026, y + 0.006, 0.285))
      lamps.setColorAt(n, tint.set(u % 5 === 0 && i === 1 ? 0xefa53a : 0x4ee08a))
    }
  }
  for (const mesh of [bodies, sleds, lamps]) {
    mesh.userData.seeThrough = true
    mesh.computeBoundingSphere()
    g.add(mesh)
  }
  return { group: g }
}

/** Stand a prop in a scene. */
export function put<T extends { group: THREE.Group }>(scene: THREE.Scene, prop: T, x: number, y: number, z: number, turn = 0): T {
  prop.group.position.set(x, y, z)
  prop.group.rotation.y = turn
  scene.add(prop.group)
  return prop
}
