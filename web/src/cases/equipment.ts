/**
 * Machines that can carry a job. Each shows what it is told: `setState` sets its lamps and screen, `setOpen` moves a
 * door or a tray, `setPart` slides a part out or takes it away, and `part` hands the part to a scene that wants to hold
 * it. Each stands on its own origin facing +z (the key cabinet on the middle of its back). The shapes were sketched
 * with Gemini and rebuilt here; a video wall and an analyst desk are in dataprops.ts already.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { bev, box, cable, cyl, drawn, face, fuse, label, m, mover, type Movers, plug, port, screw, slots, socket } from './dataprops'

type V = [number, number, number]
export type Where = 'in' | 'out' | 'gone'
export type Machine<S extends string> = {
  group: THREE.Group
  /** Every part that moves in place, by name; `setOpen` is the same as `movers[name].set`. */
  movers: Movers
  setState: (state: S) => void
  setOpen: (name: string, v: number) => void
  setPart: (name: string, where: Where) => void
  part: (name: string) => THREE.Object3D | undefined
  setText: (text: string) => void
  tick: (dt: number) => void
}

const paints = new Map<number, THREE.MeshStandardMaterial>()
function paint(color: number) {
  let found = paints.get(color)
  if (!found) paints.set(color, (found = new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.15, flatShading: true })))
  return found
}
// Lighter than the racks' metal: these are seen close, in rooms that are not bright.
const body = paint(0x5d6977), side = paint(0x75828f), deep = paint(0x3d4650), pale = paint(0xcfd4da), cream = paint(0xe0dbd0)
const orange = paint(0xcc6432), yellow = paint(0xd4a63a), red = paint(0xb83c3c), card = paint(0xb08a62), rubber = paint(0x333a43)

const clamp = (v: number) => THREE.MathUtils.clamp(v, 0, 1)
const ease = (v: number) => v * v * (3 - 2 * v)
const step = (now: number, want: number, by: number) => now + Math.sign(want - now) * Math.min(Math.abs(want - now), by)

function sub(into: THREE.Object3D, x = 0, y = 0, z = 0) {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  into.add(g)
  return g
}
const feet = (g: THREE.Object3D, x: number, z: number, h = 0.02) => {
  for (const a of [-x, x]) for (const b of [-z, z]) {
    cyl(g, 0.022, h * 0.7, rubber, a, h * 0.35, b, 0, 0, 10)
    cyl(g, 0.009, h * 0.4, pale, a, h * 0.85, b)
  }
}
/** Floor, roof, back and two sides: open at the front, so what is inside can be seen and taken out. */
function shell(g: THREE.Object3D, w: number, h: number, d: number, y: number, t = 0.022) {
  for (const at of [y + t / 2, y + h - t / 2]) bev(g, [w, t, d], body, 0, at, 0, 0.006)
  box(g, [w - t * 2, h - t * 2, t], deep, 0, y + h / 2, -d / 2 + t / 2)
  for (const s of [-1, 1]) bev(g, [t, h - t * 2, d], side, (s * (w - t)) / 2, y + h / 2, 0, 0.004)
}

type Light = 'ok' | 'warn' | 'fail' | 'off'
function lamp(into: THREE.Object3D, x: number, y: number, z: number, r = 0.011, up = false, name = 'light') {
  const mesh = cyl(into, r, 0.01, m.lampOff, x, y, z, up ? 0 : Math.PI / 2, 0, 10)
  mesh.userData.keep = true
  mesh.name = name
  return (light: Light) => {
    mesh.material = light === 'ok' ? m.lampOk : light === 'warn' ? m.lampWarn : light === 'fail' ? m.lampFail : m.lampOff
  }
}

/** A small display, redrawn only when its words change. */
function screen(into: THREE.Object3D, w: number, h: number, x: number, y: number, z: number, tilt = 0) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = Math.round((256 * h) / w)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  face(into, w, h, map, x, y, z).rotation.x = tilt
  let shown = ''
  return (ink: string, ...lines: string[]) => {
    const key = ink + lines.join('|')
    if (key === shown) return
    shown = key
    const g = canvas.getContext('2d')!
    g.fillStyle = '#1c232b'
    g.fillRect(0, 0, canvas.width, canvas.height)
    const row = canvas.height / (lines.length + 0.4)
    g.textBaseline = 'middle'
    lines.forEach((line, i) => {
      g.fillStyle = i ? '#d8dde3' : ink
      g.font = `700 ${Math.round(row * (i ? 0.56 : 0.8))}px "Source Sans 3 Variable", sans-serif`
      g.fillText(line, 14, row * (i + 0.7), 228)
    })
    map.needsUpdate = true
  }
}
const GOOD = '#62d48c', WATCH = '#f0b84c', BAD = '#f07070'
const sign = (into: THREE.Object3D, w: number, h: number, line: string, x: number, y: number, z: number) => label(into, w, h, [line], x, y, z)

type Spec<S> = {
  first: S
  /** Parts that come out, and the way each travels to be clear of the machine. */
  parts?: Record<string, { object: THREE.Object3D; travel: V; door?: string }>
  movers?: Movers
  show: (now: { state: S; blink: boolean; time: number; dt: number; has: (part: string) => boolean; open: (door: string) => number; text: string }) => void
}
function machine<S extends string>(group: THREE.Group, spec: Spec<S>): Machine<S> {
  const parts = Object.entries(spec.parts ?? {}).map(([name, p]) => ({ name, ...p, home: p.object.position.clone(), where: 'in' as Where, now: 0 }))
  const movers = spec.movers ?? {}
  let state = spec.first, text = '', time = 0
  const run = (dt: number) => {
    time += dt
    for (const k in movers) movers[k].tick(dt)
    for (const p of parts) {
      p.now = step(p.now, p.where === 'in' ? 0 : 1, dt / 0.35)
      p.object.position.set(...p.travel).multiplyScalar(ease(p.now)).add(p.home)
      p.object.visible = p.where !== 'gone'
    }
    spec.show({
      state, time, dt, text, blink: Math.sin(time * 7) > 0,
      has: (name) => (parts.find((p) => p.name === name)?.where ?? 'in') === 'in',
      open: (name) => movers[name]?.value() ?? 0,
    })
  }
  const setOpen = (name: string, v: number) => movers[name]?.set(clamp(v))
  run(0)
  return {
    group,
    movers,
    setState: (s) => { state = s; run(0) },
    setOpen,
    setPart: (name, where) => {
      const p = parts.find((x) => x.name === name)
      if (!p) return
      p.where = where
      if (where !== 'in' && p.door) setOpen(p.door, 1)
      run(0)
    },
    part: (name) => parts.find((p) => p.name === name)?.object,
    setText: (t) => { text = t; run(0) },
    tick: run,
  }
}

export type ConveyorState = 'ok' | 'off' | 'warning' | 'failed' | 'jammed'
/** A belt with cartons riding it, straight or turning a quarter. Its mushroom button is the door 'estop'. */
export function conveyor(shape: 'straight' | 'corner' = 'straight', name = shape === 'corner' ? 'LINE B CORNER' : 'BAY CONVEYOR 01') {
  const g = new THREE.Group(), y = 0.78, wide = 0.64, corner = shape === 'corner'
  // The corner turns about (-0.6, -0.6); `at` gives the place and heading a share of the way along either shape.
  const radius = 0.6, mid = -0.6
  const at = (t: number, off = 0) => {
    if (!corner) return { x: -0.9 + t * 1.8, z: off, turn: 0 }
    const a = (1 - t) * (Math.PI / 2)
    return { x: mid + Math.cos(a) * (radius + off), z: mid + Math.sin(a) * (radius + off), turn: Math.PI / 2 - a }
  }
  const pieces = corner ? 8 : 1, long = (off: number) => (corner ? ((radius + off) * Math.PI) / 2 / pieces + 0.012 : 1.8)
  const along = (t: number, off: number, size: V, material: THREE.Material, height: number) => {
    const p = at(t, off)
    box(g, size, material, p.x, height, p.z).rotation.y = p.turn
  }
  for (let i = 0; i < pieces; i++) {
    const t = (i + 0.5) / pieces
    along(t, 0, [long(wide / 2), 0.03, wide], deep, y - 0.01)
    along(t, 0, [long(wide / 2), 0.022, wide - 0.02], rubber, y + 0.018)
    for (const off of [-wide / 2 - 0.025, wide / 2 + 0.025]) {
      along(t, off, [long(off), 0.11, 0.05], side, y)
      along(t, off, [long(off), 0.024, 0.02], yellow, y + 0.066)
      along(t, off, [long(off), 0.012, 0.056], pale, y - 0.05)
    }
  }
  // Seams across the belt, a roller at each end, and the bolts that hold the rails.
  for (let i = 1; i < 16; i++) {
    const p = at(i / 16)
    box(g, [0.006, 0.002, wide - 0.03], deep, p.x, y + 0.03, p.z).rotation.y = p.turn
  }
  for (const t of [0, 1]) {
    const p = at(t), end = sub(g, p.x, y, p.z)
    end.rotation.y = p.turn
    cyl(end, 0.034, wide - 0.02, pale, 0, 0.002, 0, Math.PI / 2, 0, 10)
    for (const s of [-1, 1]) cyl(end, 0.014, 0.07, deep, 0, 0.002, s * (wide / 2 + 0.01), Math.PI / 2, 0, 8)
    for (const part of [...end.children]) { end.updateMatrix(); part.updateMatrix(); part.applyMatrix4(end.matrix); g.add(part) }
    g.remove(end)
  }
  for (let i = 0; i <= 8; i++) for (const off of [-wide / 2 - 0.052, wide / 2 + 0.052]) {
    const p = at(0.04 + i * 0.115, off)
    cyl(g, 0.007, 0.006, pale, p.x, y + 0.025, p.z, Math.PI / 2, 0, 6).rotation.y = p.turn
  }
  for (const t of corner ? [0.08, 0.92] : [0.08, 0.92]) {
    for (const off of [-0.29, 0.29]) {
      const p = at(t, off)
      bev(g, [0.055, y - 0.07, 0.055], body, p.x, (y - 0.07) / 2 + 0.035, p.z)
      cyl(g, 0.016, 0.03, pale, p.x, 0.027, p.z)
      cyl(g, 0.045, 0.014, rubber, p.x, 0.007, p.z, 0, 0, 10)
      bev(g, [0.075, 0.05, 0.075], deep, p.x, y - 0.075, p.z)
    }
    const a = at(t, -0.29), b = at(t, 0.29)
    box(g, [0.032, 0.032, 0.56], body, (a.x + b.x) / 2, 0.2, (a.z + b.z) / 2).rotation.y = a.turn
  }
  // Motor, button and beacon all hang on the outer rail, where a hand reaches.
  const fix = (t: number, out: number) => {
    const p = at(t, wide / 2 + out), holder = sub(g, p.x, 0, p.z)
    holder.rotation.y = p.turn
    return holder
  }
  const drive = fix(0.78, 0.11)
  bev(drive, [0.11, 0.11, 0.13], deep, -0.11, y - 0.085, 0, 0.018)
  cyl(drive, 0.074, 0.17, paint(0x3a70a8), 0.035, y - 0.09, 0.04, 0, Math.PI / 2, 12)
  for (let i = 0; i < 6; i++) cyl(drive, 0.083, 0.008, paint(0x3a70a8), -0.02 + i * 0.023, y - 0.09, 0.04, 0, Math.PI / 2, 12)
  cyl(drive, 0.079, 0.02, pale, 0.125, y - 0.09, 0.04, 0, Math.PI / 2, 12)
  bev(drive, [0.07, 0.035, 0.06], side, 0.035, y - 0.005, 0.045)
  cable(drive, [[0.035, y - 0.005, 0.07], [-0.04, y - 0.01, 0.1], [-0.11, y - 0.14, 0.04], [-0.13, y - 0.24, -0.05]], rubber, 0.012)
  const fan = box(drive, [0.012, 0.11, 0.02], yellow, 0.141, y - 0.09, 0.04)
  fan.userData.keep = true
  fuse(drive)
  const stop = fix(0.16, 0.06)
  box(stop, [0.05, 0.06, 0.06], deep, 0, y + 0.02, -0.02)
  bev(stop, [0.11, 0.11, 0.07], yellow, 0, y + 0.1, 0, 0.012)
  for (const x of [-0.042, 0.042]) for (const up of [-0.042, 0.042]) screw(stop, x, y + 0.1 + up, 0.036)
  cyl(stop, 0.038, 0.008, deep, 0, y + 0.1, 0.038, Math.PI / 2, 0, 12)
  // The mushroom head: a wide domed cap on the travelling stem.
  const movers: Movers = {}
  const button = cyl(stop, 0.032, 0.035, red, 0, y + 0.1, 0.05, Math.PI / 2, 0, 12)
  button.geometry = new THREE.CylinderGeometry(0.026, 0.038, 0.035, 12)
  button.userData.keep = true
  const post = fix(0.03, 0.06)
  box(post, [0.04, 0.05, 0.07], deep, 0, y, -0.025)
  cyl(post, 0.016, 0.46, pale, 0, y + 0.25, 0, 0, 0, 10)
  for (let i = 0; i < 4; i++) cyl(post, 0.03, 0.009, deep, 0, y + 0.318 + i * 0.045, 0, 0, 0, 12)
  cyl(post, 0.018, 0.012, deep, 0, y + 0.486, 0)
  const lamps = [0, 1, 2].map((i) => lamp(post, 0, y + 0.34 + i * 0.045, 0, 0.026, true))
  const plate = fix(0.5, 0.056)
  bev(plate, [0.44, 0.084, 0.006], pale, 0, y - 0.005, -0.004, 0.002)
  sign(plate, 0.42, 0.074, name, 0, y - 0.005, 0.0005)
  for (const x of [-0.205, 0.205]) screw(plate, x, y - 0.005, 0.001, 'z', 0.006)
  const cartons = Array.from({ length: corner ? 2 : 3 }, (_, i) => {
    const carton = sub(g)
    bev(carton, [0.26, 0.2, 0.26], card, 0, 0.1, 0, 0.008)
    box(carton, [0.265, 0.004, 0.045], cream, 0, 0.202)
    for (const s of [-1, 1]) box(carton, [0.003, 0.06, 0.045], cream, s * 0.131, 0.17)
    box(carton, [0.1, 0.065, 0.002], pale, 0.045, 0.09, 0.131)
    for (let b = 0; b < 9; b++) box(carton, [b % 3 ? 0.003 : 0.006, 0.026, 0.001], rubber, 0.01 + b * 0.0085, 0.078, 0.1325)
    fuse(carton)
    return { carton, t: i / (corner ? 2 : 3) }
  })
  fuse(g)
  return machine<ConveyorState>(g, {
    first: 'ok',
    movers: (mover(movers, 'estop', button, 'press', 'z', 0, -0.022, 0.12), movers),
    show: ({ state, blink, time, dt, open }) => {
      const speed = open('estop') > 0.5 ? 0 : state === 'ok' ? 1 : state === 'warning' ? 0.45 : 0
      fan.rotation.x += dt * 8 * speed
      for (const [i, c] of cartons.entries()) {
        c.t = (c.t + dt * 0.18 * speed) % 1
        const p = at(0.08 + c.t * 0.84)
        const shake = state === 'jammed' && i === 0 ? Math.sin(time * 22) * 0.008 : 0
        c.carton.position.set(p.x + shake, y + 0.03, p.z)
        c.carton.rotation.y = p.turn + (state === 'jammed' && i === 0 ? 0.5 : 0)
      }
      lamps[0](state === 'ok' ? 'ok' : 'off')
      lamps[1](state === 'jammed' || (state === 'warning' && blink) ? 'warn' : 'off')
      lamps[2](state === 'failed' && blink ? 'fail' : 'off')
    },
  })
}

export type CabinetState = 'ok' | 'off' | 'warning' | 'failed' | 'noNetwork'
/** A floor cabinet with a glass door, a patch panel, a switch and a power supply that come out. */
export function networkCabinet(map = ['PORT MAP', 'P3 CAMERA?', 'P6 SCANNERS', '(OUT OF DATE)']) {
  const g = new THREE.Group(), w = 0.72, h = 1.62, d = 0.62, y = 0.04
  const blue = paint(0x3a70a8)
  feet(g, 0.3, 0.25, y)
  shell(g, w, h, d, y, 0.03)
  // Rails with a hole for every screw, and vents and screws down the sides.
  for (const x of [-0.27, 0.27]) for (const z of [-0.18, 0.18]) {
    box(g, [0.03, h - 0.14, 0.012], pale, x, y + h / 2, z)
    for (let i = 0; i < 30; i++) box(g, [0.008, 0.008, 0.001], deep, x, y + 0.14 + i * 0.047, z + 0.0065)
  }
  for (const s of [-1, 1]) {
    for (const at of [0.34, 1.38]) slots(g, s * (w / 2 + 0.001), y + at, 0, 7, 9, 0.055, 0.026, 0.036, 0.009, 'x')
    for (const at of [0.08, h - 0.08]) for (const z of [-0.26, 0.26]) screw(g, s * (w / 2 + 0.001), y + at, z, 'x', 0.008)
  }
  for (const at of [1.02, 0.42]) {
    bev(g, [0.52, 0.012, 0.36], pale, 0, y + at - 0.002)
    for (const x of [-0.27, 0.27]) box(g, [0.02, 0.03, 0.36], pale, x, y + at - 0.012)
  }
  // The patch panel: eight numbered ports, each with its colour tab.
  const px = (i: number) => -0.175 + i * 0.05
  bev(g, [0.54, 0.072, 0.08], deep, 0, y + 1.26, 0.15)
  for (let i = 0; i < 8; i++) {
    port(g, px(i), y + 1.254, 0.19, 1.35)
    box(g, [0.022, 0.005, 0.002], i % 3 ? yellow : blue, px(i), y + 1.272, 0.191)
  }
  // The port numbers are one printed strip.
  drawn(g, 0.4, 0.012, 1024, (c, W, H) => {
    c.fillStyle = '#e8ecf0'
    c.fillRect(0, 0, W, H)
    c.fillStyle = '#2a3038'
    c.font = `700 ${H - 6}px sans-serif`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    for (let i = 0; i < 8; i++) c.fillText(String(i + 1), W / 2 + (px(i) / 0.4) * W, H / 2 + 1)
  }, 0, y + 1.284, 0.1915)
  for (const x of [-0.252, 0.252]) screw(g, x, y + 1.26, 0.191, 'z', 0.008)

  const hub = sub(g, 0, y + 1.07, 0.04)
  bev(hub, [0.48, 0.08, 0.3], side, 0, 0, 0, 0.005)
  bev(hub, [0.47, 0.07, 0.006], deep, 0, 0, 0.149, 0.002)
  for (let i = 0; i < 8; i++) port(hub, px(i), 0.008, 0.152, 1.35)
  for (const x of [-0.228, 0.228]) screw(hub, x, 0, 0.153, 'z', 0.007)
  slots(hub, 0, 0.0405, 0, 18, 6, 0.022, 0.028, 0.014, 0.008, 'y')
  sign(hub, 0.026, 0.013, 'SW1', -0.211, -0.024, 0.1545)
  const ports = Array.from({ length: 8 }, (_, i) => lamp(hub, px(i), -0.022, 0.153, 0.007, false, `light-port${i + 1}`))
  for (const x of [-0.236, 0.236]) box(hub, [0.008, 0.012, 0.19], pale, x, -0.038, -0.14)
  fuse(hub)
  // Leads from the panel down to the switch, bowed out towards the door.
  const movers: Movers = {}
  const leads = Array.from({ length: 8 }, (_, i) => {
    const lead = sub(g)
    const colour = i % 3 ? yellow : blue, x = px(i)
    const top = plug(lead, x, y + 1.254, 0.19, colour, 1.2)
    const low = plug(lead, x, y + 1.078, 0.192, colour, 1.2)
    cable(lead, [top, [x, y + 1.235, 0.25], [x + (i % 2 ? 0.008 : -0.008), y + 1.17, 0.262 + (i % 3) * 0.008], [x, y + 1.098, 0.25], low], colour, 0.0045)
    lead.name = `lead${i + 1}`
    return fuse(lead)
  })

  const psu = sub(g, 0, y + 0.48, 0.04)
  bev(psu, [0.46, 0.1, 0.28], body, 0, 0, 0, 0.006)
  bev(psu, [0.45, 0.09, 0.006], side, 0, 0, 0.139, 0.002)
  box(psu, [0.14, 0.012, 0.008], orange, 0, 0, 0.162)
  for (const x of [-0.064, 0.064]) box(psu, [0.012, 0.012, 0.022], orange, x, 0, 0.151)
  socket(psu, -0.17, 0, 0.142, 1.3)
  bev(psu, [0.028, 0.04, 0.008], deep, -0.11, 0, 0.145)
  const rocker = sub(psu, -0.11, 0, 0.15)
  box(rocker, [0.018, 0.028, 0.006], red).rotation.x = 0.14
  mover(movers, 'powerSwitch', rocker, 'hinge', 'x', 0, -0.28, 0.1)
  slots(psu, 0.11, -0.012, 0.143, 7, 3, 0.012, 0.016, 0.006, 0.01)
  sign(psu, 0.08, 0.018, '48 V  300 W', 0.11, 0.028, 0.1435)
  const psuLamp = lamp(psu, 0.19, 0.02, 0.143, 0.011, false, 'light-psu')
  for (const x of [-0.234, 0.234]) box(psu, [0.008, 0.012, 0.19], pale, x, -0.046, -0.13)
  fuse(psu)
  cable(g, [[0.18, y + 0.46, -0.1], [0.24, y + 0.38, -0.2], [0.2, y + 0.14, -0.23], [0.08, y + 0.04, -0.24]], rubber, 0.012)

  const leaf = sub(g, -w / 2, y, d / 2 + 0.012)
  for (const x of [0.025, w - 0.025]) bev(leaf, [0.05, h - 0.04, 0.022], side, x, h / 2)
  for (const at of [h - 0.05, 0.05]) bev(leaf, [w - 0.1, 0.06, 0.022], side, w / 2, at)
  box(leaf, [w - 0.1, h - 0.14, 0.006], m.glass, w / 2, h / 2)
  for (const at of [0.2, h / 2, h - 0.2]) cyl(leaf, 0.011, 0.09, pale, 0.002, at, 0.012)
  bev(leaf, [0.034, 0.18, 0.008], deep, w - 0.028, h * 0.52, 0.015)
  const latch = sub(leaf, w - 0.028, h * 0.52 + 0.035, 0.028)
  bev(latch, [0.02, 0.13, 0.018], pale, 0, -0.053, 0)
  mover(movers, 'latch', latch, 'turn', 'z', 0, -1.4)
  cyl(leaf, 0.008, 0.008, m.brass, w - 0.028, h * 0.52 + 0.068, 0.022, Math.PI / 2)
  label(leaf, 0.24, 0.16, map, w / 2, 0.34, 0.016)
  fuse(leaf)
  const power = lamp(g, -0.22, y + h - 0.015, d / 2 + 0.005, 0.011, false, 'light-power'), net = lamp(g, -0.17, y + h - 0.015, d / 2 + 0.005, 0.011, false, 'light-network')
  fuse(g)
  return machine<CabinetState>(g, {
    first: 'ok',
    parts: {
      switch: { object: hub, travel: [0, 0, 0.36], door: 'door' }, psu: { object: psu, travel: [0, 0, 0.36], door: 'door' },
      ...Object.fromEntries(leads.map((object, i) => [`lead${i + 1}`, { object, travel: [0, 0, 0.06] as V, door: 'door' }])),
    },
    movers: (mover(movers, 'door', leaf, 'hinge', 'y', 0, -1.95, 0.45), movers),
    show: ({ state, blink, time, has }) => {
      const on = has('psu') && state !== 'off' && state !== 'failed', linked = on && has('switch')
      leads.forEach((lead, i) => (lead.visible &&= has('switch') && has(`lead${i + 1}`) !== false))
      psuLamp(on ? 'ok' : state === 'failed' && blink ? 'fail' : 'off')
      power(on ? 'ok' : state === 'failed' && blink ? 'fail' : 'off')
      net(!on ? 'off' : !linked || state === 'noNetwork' ? (blink ? 'warn' : 'off') : 'ok')
      ports.forEach((port, i) => port(!linked ? 'off' : state === 'noNetwork' || (state === 'warning' && i === 5) ? (blink ? 'warn' : 'off') : Math.sin(time * 5 + i * 2) > -0.6 ? 'ok' : 'off'))
    },
  })
}

export type UpsState = 'ok' | 'off' | 'warning' | 'failed' | 'onBattery' | 'worn'
/** A battery backup with a screen, five load bars and a battery behind a flap. */
export function ups() {
  const g = new THREE.Group(), w = 0.28, h = 0.44, d = 0.48, y = 0.02
  feet(g, 0.1, 0.18, y)
  shell(g, w, h, d, y)
  box(g, [w - 0.044, 0.018, d - 0.06], pale, 0, y + 0.24)
  // The front panel: a raised bezel round the screen and the load bars.
  bev(g, [w - 0.008, 0.18, 0.024], deep, 0, y + h - 0.11, d / 2 - 0.012, 0.008)
  bev(g, [0.156, 0.084, 0.004], rubber, -0.04, y + h - 0.095, d / 2 - 0.0005, 0.001)
  bev(g, [0.096, 0.062, 0.003], rubber, 0.089, y + h - 0.092, d / 2 - 0.0005, 0.001)
  sign(g, 0.08, 0.012, 'LOAD', 0.089, y + h - 0.137, d / 2 + 0.0012)
  sign(g, 0.09, 0.016, 'BACKUP 1500', 0.06, y + h - 0.168, d / 2 + 0.001)
  for (const x of [-0.128, 0.128]) for (const at of [h - 0.03, h - 0.19]) screw(g, x, y + at, d / 2 + 0.001, 'z', 0.004)
  const write = screen(g, 0.14, 0.07, -0.04, y + h - 0.095, d / 2 + 0.002)
  const bars = Array.from({ length: 5 }, (_, i) => {
    const bar = box(g, [0.012, 0.016 + i * 0.006, 0.008], m.lampOff, 0.055 + i * 0.017, y + h - 0.1 + i * 0.003, d / 2 + 0.003)
    bar.userData.keep = true
    return bar
  })
  // The power button, a part of its own: a ring, the cap and its mark.
  const movers: Movers = {}
  const button = sub(g, -0.08, y + h - 0.165, d / 2 + 0.004)
  cyl(button, 0.02, 0.006, pale, 0, 0, 0, Math.PI / 2, 0, 16)
  cyl(button, 0.015, 0.014, paint(0x3c945c), 0, 0, 0.005, Math.PI / 2, 0, 12)
  box(button, [0.0025, 0.009, 0.001], m.white, 0, 0.003, 0.0125)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0065, 0.0011, 4, 14, Math.PI * 1.6), m.white)
  ring.position.z = 0.0125
  ring.rotation.z = Math.PI * 0.7
  button.add(ring)
  fuse(button)
  mover(movers, 'powerButton', button, 'press', 'z', 0, -0.007, 0.08)
  // Vents and screws down the sides, a seam round the case.
  for (const s of [-1, 1]) {
    slots(g, s * (w / 2 + 0.001), y + 0.13, -0.04, 9, 7, 0.034, 0.02, 0.022, 0.007, 'x')
    for (const z of [-0.2, 0.2]) for (const at of [0.04, h - 0.04]) screw(g, s * (w / 2 + 0.001), y + at, z, 'x', 0.006)
    box(g, [0.001, 0.003, d - 0.04], deep, s * (w / 2 + 0.0005), y + 0.25)
  }
  slots(g, 0, y + h + 0.001, -0.1, 8, 6, 0.028, 0.032, 0.018, 0.009, 'y')
  // The back: four outlets, the inlet and the mains lead.
  const back = sub(g, 0, 0, -d / 2)
  back.rotation.y = Math.PI
  bev(back, [w - 0.04, 0.3, 0.008], side, 0, y + 0.2, 0.002, 0.002)
  for (let i = 0; i < 4; i++) socket(back, i % 2 ? 0.055 : -0.055, y + 0.29 - Math.floor(i / 2) * 0.06, 0.006, 1.4)
  socket(back, -0.055, y + 0.11, 0.006, 1.6)
  port(back, 0.05, y + 0.12, 0.007)
  const mains = sub(back)
  plug(mains, -0.055, y + 0.11, 0.008, rubber, 1.8)
  fuse(mains)
  mover(movers, 'mains', mains, 'slide', 'z', 0, 0.04, 0.2)
  cable(back, [[-0.055, y + 0.11, 0.06], [-0.05, y + 0.06, 0.09], [-0.02, y, 0.08], [0.06, 0.008, 0.07]], rubber, 0.01)
  fuse(back)

  const battery = sub(g, 0, y + 0.12, 0.02)
  battery.name = 'battery'
  bev(battery, [0.19, 0.18, 0.32], paint(0x4b5560), 0, 0, 0, 0.012)
  bev(battery, [0.196, 0.025, 0.326], yellow, 0, 0.04, 0, 0.005)
  bev(battery, [0.1, 0.012, 0.014], orange, 0, 0, 0.183)
  for (const x of [-0.044, 0.044]) box(battery, [0.012, 0.012, 0.022], orange, x, 0, 0.17)
  for (const [x, colour] of [[-0.055, red], [0.055, rubber]] as const) {
    cyl(battery, 0.016, 0.014, colour, x, 0.096, 0.1, 0, 0, 10)
    cyl(battery, 0.007, 0.014, m.brass, x, 0.108, 0.1, 0, 0, 6)
  }
  sign(battery, 0.13, 0.03, '12 V  9 Ah', 0, -0.045, 0.1615)
  fuse(battery)
  const flap = sub(g, 0, y + 0.02, d / 2 + 0.005)
  bev(flap, [w - 0.036, 0.21, 0.018], side, 0, 0.105, 0, 0.006)
  for (const at of [0.055, 0.082, 0.109, 0.136]) box(flap, [0.17, 0.009, 0.003], deep, 0, at, 0.0095)
  bev(flap, [0.08, 0.024, 0.008], deep, 0, 0.182, 0.01, 0.003)
  for (const x of [-0.09, 0.09]) cyl(flap, 0.007, 0.04, pale, x, 0.004, 0.006, 0, Math.PI / 2)
  sign(flap, 0.07, 0.016, 'BATTERY', 0, 0.162, 0.0095)
  fuse(flap)
  fuse(g)
  return machine<UpsState>(g, {
    first: 'ok',
    parts: { battery: { object: battery, travel: [0, 0, 0.36], door: 'door' } },
    movers: (mover(movers, 'door', flap, 'hinge', 'x', 0, 1.55, 0.35), movers),
    show: ({ state, blink, has, text }) => {
      const full = has('battery')
      const [ink, head, foot] = state === 'off' ? ['#76828e', 'OFF', ''] : !full ? [BAD, 'NO BATTERY', '0%  ERROR']
        : state === 'worn' ? [WATCH, 'REPLACE BATT', 'runtime 0 min'] : state === 'onBattery' ? [WATCH, 'ON BATTERY', '72%  11 min'] : state === 'warning' ? [WATCH, 'LOAD HIGH', '100%  230 V']
          : state === 'failed' ? [BAD, 'FAULT', '100%  230 V'] : [GOOD, 'ONLINE', '100%  230 V']
      write(ink, state === 'off' ? head : text || head, foot)
      const count = state === 'off' ? 0 : state === 'warning' ? 5 : state === 'onBattery' ? 3 : state === 'worn' ? 1 : 2
      const colour = state === 'failed' ? m.lampFail : state === 'ok' ? m.lampOk : m.lampWarn
      bars.forEach((bar, i) => (bar.material = i < count && !((state === 'onBattery' || state === 'worn') && blink) ? colour : m.lampOff))
    },
  })
}

export type ShutterState = 'ok' | 'off' | 'warning' | 'failed' | 'obstructed'
/** A roll-up loading door with its button box. Open it with 'door'; obstructed stops it a third of the way. */
export function loadingDoor() {
  const g = new THREE.Group(), w = 2.4, h = 2.2
  for (const [k, x] of [-w / 2 - 0.07, w / 2 + 0.07].entries()) {
    const inward = k ? -1 : 1
    bev(g, [0.14, h, 0.16], side, x, h / 2, 0, 0.012)
    // The channel the slats run in, and the bolts into the wall.
    box(g, [0.022, h, 0.05], deep, x + inward * 0.066, h / 2, 0.012)
    for (let i = 0; i < 6; i++) screw(g, x - inward * 0.035, 0.18 + i * 0.38, 0.081, 'z', 0.012)
    bev(g, [0.2, 0.012, 0.2], deep, x, 0.006, 0)
    cyl(g, 0.055, 0.62, yellow, x, 0.31, 0.22, 0, 0, 12)
    cyl(g, 0.058, 0.06, deep, x, 0.52, 0.22, 0, 0, 12)
    cyl(g, 0.058, 0.06, deep, x, 0.38, 0.22, 0, 0, 12)
    cyl(g, 0.036, 0.025, yellow, x, 0.632, 0.22, 0, 0, 12)
    cyl(g, 0.085, 0.012, deep, x, 0.006, 0.22, 0, 0, 12)
  }
  bev(g, [w + 0.28, 0.28, 0.24], body, 0, h + 0.14, 0.04, 0.02)
  for (const x of [-0.9, 0, 0.9]) {
    box(g, [0.006, 0.26, 0.002], deep, x, h + 0.14, 0.161)
    for (const at of [0.04, 0.24]) screw(g, x + 0.05, h + at, 0.161, 'z', 0.01)
  }
  const bx = w / 2 + 0.25, by = 1.25
  bev(g, [0.2, 0.3, 0.1], pale, bx, by, 0.08, 0.016)
  const movers: Movers = {}
  for (const [i, colour] of [0x3c945c, 0xb83c3c, 0x3a70a8].entries()) {
    const at = by + 0.075 - i * 0.075
    cyl(g, 0.03, 0.008, deep, bx - 0.035, at, 0.132, Math.PI / 2, 0, 12)
    const press = sub(g, bx - 0.035, at, 0.142)
    cyl(press, 0.022, 0.024, paint(colour), 0, 0, 0, Math.PI / 2, 0, 12)
    mover(movers, ['up', 'stop', 'down'][i], press, 'press', 'z', 0, -0.012, 0.08)
    sign(g, 0.07, 0.028, ['UP', 'STOP', 'DOWN'][i], bx + 0.04, at, 0.131)
  }
  cable(g, [[bx, by + 0.15, 0.08], [bx + 0.01, 1.7, 0.05], [bx - 0.02, 2.15, 0.05], [w / 2 + 0.1, h + 0.14, 0.06]], deep, 0.014)
  cyl(g, 0.04, 0.02, deep, bx, by + 0.165, 0.09, 0, 0, 10)
  const beacon = lamp(g, bx, by + 0.18, 0.09, 0.034, true, 'light-beacon')
  const tall = h / 10
  // Each slat is two ribbed halves; the lowest carries the rubber seal's colour and the lift handle.
  const half = new THREE.BoxGeometry(w - 0.02, tall / 2 - 0.012, 0.045)
  const ribbed = mergeGeometries([half.clone().translate(0, tall / 4 - 0.002, 0), half.clone().translate(0, -tall / 4 + 0.002, 0), new THREE.BoxGeometry(w - 0.02, tall - 0.004, 0.025)])
  const slats = Array.from({ length: 10 }, (_, i) => {
    const slat = new THREE.Mesh(ribbed, i === 0 ? yellow : i % 2 ? body : side)
    slat.position.y = (i + 0.5) * tall
    g.add(slat)
    return slat
  })
  for (const x of [-0.16, 0.16]) box(slats[0], [0.02, 0.02, 0.05], deep, x, 0, 0.04)
  box(slats[0], [0.36, 0.025, 0.025], deep, 0, 0, 0.066)
  box(slats[0], [w - 0.03, 0.03, 0.055], rubber, 0, -tall / 2 + 0.012, 0)
  for (const x of [-w / 2 + 0.16, w / 2 - 0.16]) box(slats[0], [0.16, 0.09, 0.004], deep, x, 0, 0.026)
  for (const slat of slats) slat.userData.keep = true
  fuse(g)
  let lift = 0, stuck = false
  const door = machine<ShutterState>(g, {
    first: 'ok',
    movers: (mover(movers, 'door', slats[0], 'slide', 'y', 0, h - 0.12, 1.4, (v) => {
      lift = stuck ? Math.min(v, 0.35) : v
      slats.forEach((slat, i) => {
        const at = (i + 0.5) * tall + lift * (h - 0.12)
        slat.position.y = Math.min(h, at)
        slat.visible = at < h + 0.02
      })
    }), movers),
    show: ({ state, blink }) => {
      stuck = state === 'obstructed'
      beacon(state === 'off' ? 'off' : state === 'failed' ? (blink ? 'fail' : 'off') : state === 'ok' ? 'ok' : blink ? 'warn' : 'off')
    },
  })
  return door
}

export type PrinterState = 'ok' | 'off' | 'warning' | 'failed' | 'jammed' | 'lowToner'
/** A desk printer: a paper tray, a front flap with the toner behind it, and a jammed sheet when it is jammed. */
export function printer(address = '192.168.20.31') {
  const g = new THREE.Group(), w = 0.52, h = 0.42, d = 0.46, y = 0.02
  feet(g, 0.21, 0.18, y)
  bev(g, [w, 0.025, d], pale, 0, y + 0.0125, 0, 0.008)
  bev(g, [w, h, 0.04], pale, 0, y + h / 2, -d / 2 + 0.02, 0.014)
  for (const x of [-w / 2 + 0.02, w / 2 - 0.02]) bev(g, [0.04, h, d], pale, x, y + h / 2, 0, 0.016)
  bev(g, [w, 0.04, d * 0.52], cream, 0, y + h - 0.02, -d / 2 + d * 0.26, 0.016)
  bev(g, [w - 0.12, 0.014, 0.24], deep, 0, y + h - 0.07, 0.02, 0.003).rotation.x = 0.12
  // Output guides, the folding stop, and the rear paper support.
  for (let i = 0; i < 5; i++) box(g, [0.008, 0.005, 0.2], side, -0.14 + i * 0.07, y + h - 0.061, 0.02).rotation.x = 0.12
  bev(g, [0.2, 0.012, 0.05], side, -0.06, y + h - 0.072, 0.16, 0.004).rotation.x = -0.14
  bev(g, [0.3, 0.09, 0.012], side, -0.02, y + h + 0.035, -d / 2 + 0.045, 0.005).rotation.x = -0.25
  // Control panel: a tilted pod with the display and its keys.
  bev(g, [0.24, 0.05, 0.12], side, 0.12, y + h - 0.012, d / 2 - 0.06, 0.012).rotation.x = 0.35
  const movers: Movers = {}
  const keys = sub(g, 0.12, y + h - 0.012, d / 2 - 0.06)
  keys.rotation.x = 0.35
  for (let i = 0; i < 3; i++) {
    const key = sub(keys, 0.098, 0.027, -0.03 + i * 0.026)
    cyl(key, 0.007, 0.006, i === 2 ? paint(0x3c945c) : pale, 0, 0, 0, 0, 0, 10)
    mover(movers, `key${i + 1}`, key, 'press', 'y', 0, -0.003, 0.08)
  }
  bev(keys, [0.174, 0.004, 0.072], deep, -0.008, 0.025, 0, 0.001)
  fuse(keys)
  const write = screen(g, 0.158, 0.062, 0.113, y + h + 0.0158, d / 2 - 0.05, 0.35 - Math.PI / 2)
  const light = lamp(g, -0.02, y + h - 0.005, d / 2 - 0.04, 0.012, true, 'light-status')
  // Side vents, the back's network and power, and a model badge.
  for (const s of [-1, 1]) slots(g, s * (w / 2 + 0.001), y + 0.12, -0.08, 9, 6, 0.024, 0.02, 0.012, 0.01, 'x')
  const back = sub(g, 0, 0, -d / 2)
  back.rotation.y = Math.PI
  bev(back, [0.2, 0.09, 0.006], side, 0.08, y + 0.09, 0.001, 0.002)
  port(back, 0.04, y + 0.09, 0.004, 1.3)
  plug(back, 0.04, y + 0.09, 0.005, paint(0x3a70a8), 1.3)
  cable(back, [[0.04, y + 0.09, 0.044], [0.035, y + 0.05, 0.075], [-0.02, 0.008, 0.09], [-0.12, 0.008, 0.07]], paint(0x3a70a8), 0.006)
  socket(back, 0.13, y + 0.09, 0.004, 1.3)
  fuse(back)
  sign(g, 0.11, 0.022, 'LP-420', -w / 2 + 0.02, y + h - 0.04, d / 2 + 0.001).scale.x = 0.3

  const tray = sub(g, 0, y + 0.028, 0)
  bev(tray, [w - 0.09, 0.08, 0.025], side, 0, 0.04, 0.235, 0.008)
  bev(tray, [0.14, 0.026, 0.008], deep, 0, 0.052, 0.247, 0.003)
  box(tray, [w - 0.1, 0.016, 0.42], deep, 0, 0.01, 0.015)
  for (const x of [-(w - 0.11) / 2, (w - 0.11) / 2]) box(tray, [0.008, 0.036, 0.4], side, x, 0.034, 0.02)
  box(tray, [w - 0.14, 0.032, 0.34], cream, 0, 0.034, 0.02)
  for (const at of [0.028, 0.036, 0.044]) box(tray, [w - 0.139, 0.0012, 0.341], side, 0, at, 0.02)
  for (const x of [-0.195, 0.195]) box(tray, [0.014, 0.022, 0.05], paint(0x3a70a8), x, 0.052, -0.02)
  sign(tray, 0.05, 0.022, 'A4', w / 2 - 0.09, 0.03, 0.2485)
  fuse(tray)
  const toner = sub(g, 0, y + 0.22, 0.05)
  cyl(toner, 0.045, 0.32, rubber, 0, 0, 0, 0, Math.PI / 2, 12)
  for (const x of [-0.17, 0.17]) {
    bev(toner, [0.028, 0.1, 0.1], deep, x, 0, 0, 0.012)
    cyl(toner, 0.022, 0.012, m.brass, x * 1.13, 0, 0, 0, Math.PI / 2, 8)
  }
  bev(toner, [0.09, 0.022, 0.05], paint(0x3a70a8), 0, 0.044, 0.028, 0.008)
  sign(toner, 0.12, 0.028, 'TONER  85A', 0, -0.004, 0.0458)
  fuse(toner)
  const flap = sub(g, 0, y + 0.13, d / 2 - 0.008)
  bev(flap, [w - 0.08, 0.2, 0.022], pale, 0, 0.1, 0, 0.008)
  bev(flap, [0.11, 0.022, 0.01], deep, 0, 0.172, 0.011, 0.003)
  bev(flap, [w - 0.16, 0.004, 0.003], side, 0, 0.12, 0.011, 0.001)
  fuse(flap)
  const sheet = sub(g, -0.09, y + h - 0.035, 0.11)
  box(sheet, [0.21, 0.003, 0.14], m.white, 0, 0, -0.05).rotation.x = 0.22
  // Crumpled: the free end kinks up and over.
  box(sheet, [0.2, 0.003, 0.06], m.white, 0.006, 0.006, 0.047).rotation.set(-0.35, 0.12, 0.08)
  box(sheet, [0.18, 0.003, 0.05], m.white, -0.004, 0.028, 0.089).rotation.set(-0.7, -0.1, -0.12)
  fuse(sheet)
  fuse(g)
  const made = machine<PrinterState>(g, {
    first: 'ok',
    parts: { toner: { object: toner, travel: [0, 0, 0.3], door: 'tonerDoor' }, jam: { object: sheet, travel: [0, 0.06, 0.2] } },
    movers: (mover(movers, 'tray', tray, 'slide', 'z', 0, 0.24, 0.35), mover(movers, 'tonerDoor', flap, 'hinge', 'x', 0, 1.45, 0.35), movers),
    show: ({ state, blink, has, text }) => {
      const jam = state === 'jammed' && has('jam'), none = !has('toner')
      sheet.visible &&= state === 'jammed'
      const [ink, head] = jam ? [BAD, 'PAPER JAM'] : none ? [BAD, 'NO TONER'] : state === 'failed' ? [BAD, 'ERROR 50']
        : state === 'lowToner' ? [WATCH, 'LOW TONER'] : state === 'warning' ? [WATCH, 'CHECK TRAY'] : [GOOD, 'READY']
      if (state === 'off') write('#76828e', 'SLEEP', '')
      else write(ink, text || head, jam ? 'PULL THE SHEET' : address)
      light(state === 'off' ? 'off' : ink === BAD ? (blink ? 'fail' : 'off') : ink === WATCH ? (blink ? 'warn' : 'off') : 'ok')
    },
  })
  return made
}

export type TowerState = 'ok' | 'off' | 'warning' | 'failed' | 'overheating' | 'noBoot'
/** A tower PC whose side opens on a board with a memory stick, a drive, a power supply and a fan. */
export function workstation() {
  const g = new THREE.Group(), w = 0.22, h = 0.46, d = 0.46, y = 0.018, t = 0.018
  const board = paint(0x2e6e4e)
  feet(g, 0.08, 0.18, y)
  for (const at of [y + t / 2, y + h - t / 2]) bev(g, [w, t, d], body, 0, at, 0, 0.006)
  for (const z of [-d / 2 + t / 2, d / 2 - t / 2]) bev(g, [w, h - t * 2, t], body, 0, y + h / 2, z, 0.006)
  box(g, [t, h - t * 2, d - t], side, -w / 2 + t / 2, y + h / 2)
  // Front: a face plate with an optical drive, two USB sockets and an air intake.
  bev(g, [w - 0.02, h - 0.03, 0.006], deep, 0, y + h / 2, d / 2 + 0.001, 0.002)
  bev(g, [0.16, 0.04, 0.004], side, 0, y + h - 0.11, d / 2 + 0.005, 0.001)
  const movers: Movers = {}
  const optical = sub(g, -0.005, y + h - 0.105, d / 2 + 0.001)
  box(optical, [0.13, 0.005, 0.012], rubber)
  mover(movers, 'tray', optical, 'slide', 'z', 0, 0.11, 0.4)
  box(g, [0.014, 0.006, 0.003], pale, 0.06, y + h - 0.12, d / 2 + 0.0075)
  for (const x of [-0.045, -0.015]) { box(g, [0.022, 0.009, 0.002], pale, x, y + h - 0.16, d / 2 + 0.005); box(g, [0.017, 0.004, 0.001], paint(0x3a70a8), x, y + h - 0.16, d / 2 + 0.0065) }
  slots(g, 0, y + 0.13, d / 2 + 0.0045, 9, 9, 0.018, 0.02, 0.011, 0.01)
  const press = sub(g, -0.04, y + h - 0.06, d / 2 + 0.006)
  cyl(press, 0.016, 0.008, pale, 0, 0, 0, Math.PI / 2, 0, 14)
  mover(movers, 'powerButton', press, 'press', 'z', 0, -0.003, 0.08)
  // The board and what is soldered to it.
  box(g, [0.006, 0.3, 0.3], board, -w / 2 + 0.023, y + 0.27, -0.03)
  for (const at of [0.14, 0.4]) for (const z of [-0.165, 0.105]) screw(g, -w / 2 + 0.027, y + at, z, 'x', 0.005)
  const bx = -w / 2 + 0.026
  box(g, [0.006, 0.075, 0.075], pale, bx + 0.002, y + 0.33, -0.05)
  for (let i = 0; i < 8; i++) box(g, [0.045, 0.062, 0.003], m.steel, bx + 0.026, y + 0.33, -0.079 + i * 0.0083)
  for (const z of [0.004, 0.056]) box(g, [0.008, 0.125, 0.008], deep, bx + 0.003, y + 0.29, z)
  for (const at of [0.17, 0.195]) box(g, [0.01, 0.008, 0.16], deep, bx + 0.004, y + at, -0.05)
  for (let i = 0; i < 5; i++) cyl(g, 0.006, 0.018, rubber, bx + 0.01, y + 0.245, -0.12 + i * 0.016, 0, Math.PI / 2)
  for (const z of [-0.11, 0.06]) box(g, [0.016, 0.022, 0.022], rubber, bx + 0.008, y + 0.38, z)
  // The back: ports, expansion slot covers.
  const back = sub(g, 0, 0, -d / 2)
  back.rotation.y = Math.PI
  bev(back, [0.05, 0.14, 0.004], pale, 0.06, y + 0.34, 0.001, 0.001)
  port(back, 0.06, y + 0.38, 0.002, 1.2)
  for (let i = 0; i < 4; i++) box(back, [0.022, 0.009, 0.002], i < 2 ? paint(0x3a70a8) : deep, 0.06, y + 0.35 - i * 0.022, 0.004)
  for (let i = 0; i < 4; i++) box(back, [0.13, 0.014, 0.003], pale, 0, y + 0.24 - i * 0.026, 0.001)
  socket(back, 0.05, y + 0.07, 0.001, 1.3)
  fuse(back)
  const power = lamp(g, -0.04, y + h - 0.06, d / 2 + 0.014, 0.006, false, 'light-power'), fault = lamp(g, 0.01, y + h - 0.06, d / 2 + 0.006, 0.011, false, 'light-fault')

  const ram = sub(g, -0.055, y + 0.29, 0.03)
  box(ram, [0.03, 0.118, 0.005], paint(0x3c945c))
  for (let i = 0; i < 6; i++) box(ram, [0.022, 0.012, 0.008], rubber, 0.001, -0.042 + i * 0.017)
  box(ram, [0.004, 0.11, 0.006], yellow, -0.015)
  fuse(ram)
  const drive = sub(g, 0.01, y + 0.19, 0.12)
  bev(drive, [0.12, 0.034, 0.14], pale, 0, 0, 0, 0.006)
  box(drive, [0.08, 0.001, 0.09], m.white, 0, 0.0175)
  box(drive, [0.11, 0.008, 0.02], orange, 0, 0.022, 0.05)
  for (const s of [-1, 1]) for (const z of [-0.045, 0.045]) screw(drive, s * 0.061, 0, z, 'x', 0.004)
  fuse(drive)
  const psu = sub(g, -0.01, y + 0.07, -0.12)
  bev(psu, [0.15, 0.095, 0.15], paint(0x4b5560), 0, 0, 0, 0.008)
  cyl(psu, 0.038, 0.004, deep, 0.076, 0, 0, 0, Math.PI / 2, 14)
  for (const a of [0, 1, 2, 3]) box(psu, [0.002, 0.074, 0.004], pale, 0.079).rotation.x = (a * Math.PI) / 4
  sign(psu, 0.09, 0.022, '450 W', 0, 0.022, 0.0755)
  fuse(psu)
  const fan = sub(g, -0.045, y + 0.37, -0.15)
  for (const s of [-1, 1]) {
    bev(fan, [0.024, 0.014, 0.104], deep, 0, s * 0.045, 0, 0.003)
    bev(fan, [0.024, 0.076, 0.014], deep, 0, 0, s * 0.045, 0.003)
  }
  fuse(fan)
  const blades = sub(fan, 0.008)
  cyl(blades, 0.014, 0.012, side, 0, 0, 0, 0, Math.PI / 2, 10)
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2
    box(blades, [0.004, 0.028, 0.016], pale, 0, Math.cos(a) * 0.024, Math.sin(a) * 0.024).rotation.set(a, 0.5, 0, 'XYZ')
  }
  fuse(blades)
  // Leads to each part, gone while the part is out.
  const lead = (points: V[][], colours: THREE.Material[]) => {
    const held = sub(g)
    points.forEach((p, i) => {
      cable(held, p, colours[i], 0.0045)
      bev(held, [0.014, 0.01, 0.016], rubber, ...p[p.length - 1], 0.002)
    })
    return fuse(held)
  }
  const leads = {
    drive: lead([[[bx, y + 0.17, 0.02], [-0.03, y + 0.15, 0.04], [-0.01, y + 0.16, 0.06], [0, y + 0.19, 0.045]]], [red]),
    psu: lead([
      [[0, y + 0.1, -0.05], [0.01, y + 0.15, -0.02], [-0.04, y + 0.2, 0.09], [bx + 0.008, y + 0.24, 0.1]],
      [[-0.03, y + 0.1, -0.05], [-0.02, y + 0.14, 0.01], [0.03, y + 0.15, 0.04], [0.035, y + 0.18, 0.045]],
    ], [yellow, rubber]),
    fan: lead([[[-0.045, y + 0.32, -0.13], [-0.06, y + 0.3, -0.12], [bx + 0.008, y + 0.38, -0.11]]], [rubber]),
  }
  const panel = sub(g, w / 2, y + h / 2, -d / 2 + 0.01)
  bev(panel, [0.016, h - 0.032, d - 0.02], side, 0.008, 0, d / 2 - 0.01, 0.006)
  bev(panel, [0.004, h - 0.1, d - 0.09], side, 0.017, 0, d / 2 - 0.01, 0.002)
  slots(panel, 0.0195, -0.08, d / 2 - 0.01, 10, 7, 0.022, 0.02, 0.012, 0.009, 'x')
  bev(panel, [0.012, 0.09, 0.024], pale, 0.024, 0, d - 0.06, 0.004)
  for (const [i, up] of [-0.17, 0.17].entries()) {
    const thumb = sub(panel, 0.02, up, 0.025)
    cyl(thumb, 0.012, 0.01, pale, 0, 0, 0, 0, Math.PI / 2, 8)
    box(thumb, [0.002, 0.003, 0.016], deep, 0.0055)
    mover(movers, `screw${i + 1}`, thumb, 'turn', 'x', 0, Math.PI * 2, 0.6)
  }
  fuse(panel)
  fuse(g)
  const out: V = [0.24, 0, 0]
  return machine<TowerState>(g, {
    first: 'ok',
    parts: Object.fromEntries(Object.entries({ ram, drive, psu, fan }).map(([name, object]) => [name, { object, travel: out, door: 'sidePanel' }])),
    movers: (mover(movers, 'sidePanel', panel, 'hinge', 'y', 0, 1.9, 0.45), movers),
    show: ({ state, blink, dt, has }) => {
      const on = state !== 'off' && has('psu')
      for (const [name, held] of Object.entries(leads)) held.visible = has(name)
      if (on && has('fan') && state !== 'failed') blades.rotation.x += dt * (state === 'overheating' ? 20 : 10)
      power(on ? 'ok' : 'off')
      const hot = state === 'overheating' || state === 'warning' || !has('fan')
      const dead = state === 'noBoot' || state === 'failed' || !has('ram') || !has('drive') || !has('psu')
      fault(state === 'off' || !blink ? 'off' : dead ? 'fail' : hot ? 'warn' : 'off')
    },
  })
}

export type FileServerState = 'ok' | 'off' | 'warning' | 'failed' | 'noNetwork' | 'rebuilding'
/** A small server with a backup drive that slides out from behind its front door. */
export function fileServer(label_ = 'C: 61% FREE') {
  const g = new THREE.Group(), w = 0.26, h = 0.34, d = 0.38, y = 0.018
  feet(g, 0.09, 0.14, y)
  shell(g, w, h, d, y, 0.018)
  box(g, [w - 0.036, 0.014, d - 0.04], pale, 0, y + 0.17)
  // Below: the board with its heatsink, a supply and their leads. Above: the runners the drive slides on.
  box(g, [0.19, 0.006, 0.26], paint(0x2e6e4e), -0.01, y + 0.03, -0.01)
  for (let i = 0; i < 7; i++) box(g, [0.004, 0.034, 0.06], m.steel, -0.05 + i * 0.01, y + 0.052, -0.03)
  bev(g, [0.18, 0.055, 0.08], paint(0x4b5560), 0, y + 0.062, -0.12, 0.006)
  bev(g, [0.12, 0.03, 0.08], pale, 0.03, y + 0.05, 0.07, 0.004)
  cable(g, [[0.05, y + 0.07, -0.08], [0.085, y + 0.11, -0.02], [0.06, y + 0.07, 0.07]], yellow, 0.005)
  cable(g, [[0, y + 0.05, 0.08], [-0.08, y + 0.08, 0.05], [-0.07, y + 0.036, -0.02]], red, 0.004)
  for (const x of [-0.086, 0.086]) box(g, [0.008, 0.008, 0.24], pale, x, y + 0.19, 0.04)
  for (const s of [-1, 1]) slots(g, s * (w / 2 + 0.001), y + 0.1, -0.06, 8, 6, 0.024, 0.018, 0.012, 0.008, 'x')
  slots(g, 0, y + h + 0.001, -0.07, 9, 5, 0.022, 0.028, 0.012, 0.01, 'y')
  const back = sub(g, 0, 0, -d / 2)
  back.rotation.y = Math.PI
  cyl(back, 0.052, 0.003, deep, 0, y + 0.23, 0.001, Math.PI / 2, 0, 16)
  for (const a of [0, 1, 2, 3]) box(back, [0.1, 0.004, 0.002], pale, 0, y + 0.23, 0.0035).rotation.z = (a * Math.PI) / 4
  for (const x of [0.05, 0.015]) port(back, x, y + 0.09, 0.001, 1.2)
  plug(back, 0.05, y + 0.09, 0.002, paint(0x3a70a8), 1.2)
  cable(back, [[0.05, y + 0.09, 0.036], [0.048, y + 0.05, 0.06], [0.01, 0.008, 0.07], [-0.08, 0.008, 0.06]], paint(0x3a70a8), 0.005)
  socket(back, -0.06, y + 0.07, 0.001)
  fuse(back)
  const backup = sub(g, 0, y + 0.23, 0.05)
  bev(backup, [0.16, 0.07, 0.22], side, 0, 0, 0, 0.006)
  bev(backup, [0.152, 0.062, 0.006], deep, 0, 0, 0.112, 0.002)
  const movers: Movers = {}
  const grip = sub(backup, 0, -0.004, 0.122)
  bev(grip, [0.082, 0.012, 0.012], orange, 0, 0, 0.012, 0.004)
  mover(movers, 'latch', grip, 'hinge', 'x', 0, 0.8, 0.15)
  for (const x of [-0.035, 0.035]) box(backup, [0.01, 0.012, 0.02], orange, x, -0.004, 0.122)
  slots(backup, -0.01, 0.022, 0.1155, 9, 1, 0.009, 0, 0.004, 0.012)
  sign(backup, 0.09, 0.018, 'BACKUP', -0.012, -0.022, 0.1155)
  const busy = lamp(backup, 0.058, 0.018, 0.114, 0.008, false, 'light-drive')
  fuse(backup)
  const door = sub(g, -w / 2 + 0.01, y + 0.02, d / 2 + 0.006)
  bev(door, [w - 0.02, h - 0.04, 0.018], deep, (w - 0.02) / 2, (h - 0.04) / 2, 0, 0.008)
  bev(door, [w - 0.06, h - 0.08, 0.004], body, (w - 0.02) / 2, (h - 0.04) / 2, 0.01, 0.001)
  slots(door, (w - 0.02) / 2, 0.165, 0.0125, 9, 6, 0.018, 0.016, 0.011, 0.007)
  sign(door, 0.17, 0.052, label_, (w - 0.02) / 2, 0.066, 0.0125)
  for (const at of [0.05, h - 0.09]) cyl(door, 0.007, 0.05, pale, 0, at, 0.008)
  const lock = sub(door, w - 0.04, (h - 0.04) / 2, 0.015)
  cyl(lock, 0.01, 0.008, m.brass, 0, 0, 0, Math.PI / 2, 0, 10)
  box(lock, [0.002, 0.01, 0.001], rubber, 0, 0, 0.005)
  mover(movers, 'lock', lock, 'turn', 'z', 0, -Math.PI / 2, 0.2)
  const power = lamp(door, 0.04, h - 0.07, 0.014, 0.011, false, 'light-power'), net = lamp(door, 0.075, h - 0.07, 0.014, 0.011, false, 'light-network')
  fuse(door)
  fuse(g)
  return machine<FileServerState>(g, {
    first: 'ok',
    parts: { backupDrive: { object: backup, travel: [0, 0, 0.28], door: 'bayDoor' } },
    movers: (mover(movers, 'bayDoor', door, 'hinge', 'y', 0, -1.9, 0.4), movers),
    show: ({ state, blink, has }) => {
      const on = state !== 'off'
      power(!on ? 'off' : state === 'failed' ? 'fail' : 'ok')
      net(!on ? 'off' : state === 'noNetwork' ? (blink ? 'warn' : 'off') : state === 'warning' ? 'warn' : 'ok')
      busy(!on || !has('backupDrive') ? 'off' : state === 'rebuilding' ? (blink ? 'warn' : 'off') : 'ok')
    },
  })
}

export type PhoneState = 'ok' | 'off' | 'warning' | 'failed' | 'ringing' | 'onCall' | 'noNetwork'
/** A desk phone. Its handset is a part: 'out' holds it off the cradle. */
export function deskPhone(extension = 'EXT 204') {
  const g = new THREE.Group(), grey = paint(0x4b5560)
  bev(g, [0.24, 0.045, 0.2], grey, 0, 0.0225, 0, 0.012)
  bev(g, [0.232, 0.07, 0.11], grey, 0, 0.056, -0.042, 0.012).rotation.x = 0.35
  bev(g, [0.132, 0.008, 0.066], deep, 0.048, 0.0985, -0.0305, 0.002).rotation.x = 0.35
  for (const z of [-0.075, 0.065]) bev(g, [0.062, 0.03, 0.03], side, -0.082, z < 0 ? 0.095 : 0.058, z, 0.008)
  for (const x of [-0.094, -0.07]) box(g, [0.008, 0.006, 0.008], rubber, x, 0.074, 0.065)
  // Twelve keys, each printed, then the line keys and a speaker.
  const movers: Movers = {}
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
    const key = sub(g, 0.015 + c * 0.034, 0.048, 0.026 + r * 0.021), k = '123456789*0#'[r * 3 + c]
    bev(key, [0.025, 0.012, 0.018], pale, 0, 0, 0, 0.004)
    mover(movers, `key-${k === '*' ? 'star' : k === '#' ? 'hash' : k}`, key, 'press', 'y', 0, -0.004, 0.08)
  }
  drawn(g, 0.102, 0.084, 256, (c, W, H) => {
    c.fillStyle = '#2a3038'
    c.font = '700 40px sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    for (let i = 0; i < 12; i++) c.fillText('123456789*0#'[i], ((i % 3) + 0.5) * (W / 3), (Math.floor(i / 3) + 0.5) * (H / 4))
  }, 0.049, 0.0545, 0.0575, true).rotation.x = -Math.PI / 2
  for (let i = 0; i < 3; i++) bev(g, [0.014, 0.008, 0.012], i === 0 ? paint(0x3c945c) : i === 2 ? red : side, -0.026, 0.047, 0.012 + i * 0.026, 0.002)
  slots(g, -0.028, 0.0455, 0.086, 7, 3, 0.007, 0.006, 0.004, 0.003, 'y')
  cable(g, [[0.05, 0.02, -0.1], [0.07, 0.012, -0.16], [0.14, 0.008, -0.17]], side, 0.004)
  const write = screen(g, 0.11, 0.05, 0.048, 0.106, -0.028, 0.35 - Math.PI / 2)
  const light = lamp(g, 0.104, 0.098, -0.005, 0.007, true, 'light-message')
  const handset = sub(g, -0.082, 0.11, -0.005)
  handset.rotation.x = 0.26
  bev(handset, [0.04, 0.022, 0.15], rubber, 0, 0.008, 0, 0.009)
  for (const z of [-0.082, 0.082]) {
    bev(handset, [0.056, 0.032, 0.052], deep, 0, -0.002, z, 0.012)
    cyl(handset, 0.022, 0.012, rubber, 0, -0.022, z, 0, 0, 10)
    slots(handset, 0, -0.0285, z, 3, 3, 0.009, 0.009, 0.004, 0.004, 'y', deep)
  }
  fuse(handset)
  // The curly lead: short while the handset rests, drawn out while it is held.
  const curl = (from: V, via: V, to: V, turns: number) => {
    const path = new THREE.QuadraticBezierCurve3(new THREE.Vector3(...from), new THREE.Vector3(...via), new THREE.Vector3(...to))
    const points = Array.from({ length: turns * 6 + 1 }, (_, i): V => {
      const p = path.getPoint(i / (turns * 6)), a = (i / 6) * Math.PI * 2
      return [p.x + Math.cos(a) * 0.008, p.y + Math.sin(a) * 0.008, p.z + (i % 6) * 0.0004]
    })
    const mesh = cable(g, points, rubber, 0.0026)
    mesh.userData.keep = true
    return mesh
  }
  const resting = curl([-0.082, 0.083, 0.095], [-0.17, -0.01, 0.1], [-0.12, 0.02, -0.02], 9)
  const stretched = curl([-0.13, 0.22, 0.13], [-0.22, 0, 0.12], [-0.12, 0.02, -0.02], 11)
  fuse(g)
  return machine<PhoneState>(g, {
    first: 'ok',
    parts: { handset: { object: handset, travel: [-0.05, 0.14, 0.04] } },
    movers,
    show: ({ state, blink, text, has }) => {
      resting.visible = has('handset')
      stretched.visible = !has('handset')
      const line = { ok: 'READY', off: '', warning: '3 MESSAGES', failed: 'NOT REGISTERED', ringing: 'INCOMING', onCall: 'ON CALL', noNetwork: 'NO NETWORK' }[state]
      const bad = state === 'failed' || state === 'noNetwork'
      if (state === 'off') write('#76828e', '', '')
      else write(bad ? BAD : state === 'ringing' ? WATCH : '#8ad4f5', text || extension, line)
      light(state === 'off' ? 'off' : state === 'ringing' ? (blink ? 'warn' : 'off') : bad ? (blink ? 'fail' : 'off') : 'ok')
    },
  })
}

export type LockerState = 'ok' | 'off' | 'warning' | 'failed' | 'unlocked' | 'tampered'
/** Six numbered lockers, doors 'door1' to 'door6', each with something in it. */
export function evidenceLocker() {
  const g = new THREE.Group(), w = 0.96, h = 1.62, d = 0.44, y = 0.04, t = 0.028
  const cw = (w - t * 2) / 2, ch = (h - t * 2) / 3
  feet(g, 0.4, 0.16, y)
  shell(g, w, h, d, y, t)
  box(g, [0.018, h - t * 2, d - 0.04], pale, 0, y + h / 2, -0.01)
  for (const s of [-1, 1]) {
    for (const at of [0.1, 0.62, 1.14, h - 0.1]) screw(g, s * (w / 2 + 0.001), y + at, 0.15, 'x', 0.008)
    slots(g, s * (w / 2 + 0.001), y + h - 0.24, -0.04, 6, 7, 0.04, 0.022, 0.026, 0.008, 'x')
  }
  for (const r of [1, 2]) box(g, [w - 0.05, 0.018, d - 0.04], pale, 0, y + t + r * ch, -0.01)
  const movers: Movers = {}
  for (let i = 0; i < 6; i++) {
    const col = i % 2, row = 2 - Math.floor(i / 2), floor = y + t + row * ch
    bev(g, [0.22, 0.09, 0.22], i % 2 ? cream : card, (col - 0.5) * cw, floor + 0.055, -0.02, 0.008)
    box(g, [0.035, 0.004, 0.222], red, (col - 0.5) * cw + 0.04, floor + 0.101, -0.02)
    sign(g, 0.1, 0.045, `BAG 0${i + 1}`, (col - 0.5) * cw - 0.03, floor + 0.05, 0.0915)
    const leaf = sub(g, -w / 2 + t + col * cw, floor, d / 2 + 0.008)
    bev(leaf, [cw - 0.008, ch - 0.008, 0.022], side, cw / 2, ch / 2, 0, 0.006)
    slots(leaf, cw / 2, 0.09, 0.0115, 1, 5, 0, 0.018, cw * 0.55, 0.007)
    for (const at of [0.08, ch - 0.08]) cyl(leaf, 0.008, 0.06, pale, 0.004, at, 0.012)
    bev(leaf, [0.036, 0.11, 0.006], deep, cw - 0.045, ch / 2, 0.012, 0.002)
    const latch = sub(leaf, cw - 0.045, ch / 2 + 0.012, 0.026)
    bev(latch, [0.016, 0.07, 0.02], pale, 0, -0.024, 0, 0.005)
    mover(movers, `latch${i + 1}`, latch, 'turn', 'z', 0, -1.3, 0.2)
    cyl(leaf, 0.01, 0.008, m.brass, cw - 0.045, ch / 2 + 0.037, 0.018, Math.PI / 2, 0, 10)
    box(leaf, [0.002, 0.009, 0.001], rubber, cw - 0.045, ch / 2 + 0.037, 0.0225)
    sign(leaf, 0.075, 0.056, `0${i + 1}`, 0.075, ch - 0.08, 0.012)
    fuse(leaf)
    mover(movers, `door${i + 1}`, leaf, 'hinge', 'y', 0, -1.85, 0.4)
  }
  const light = lamp(g, 0, y + h + 0.005, d / 2 - 0.06, 0.018, true, 'light-alarm')
  fuse(g)
  return machine<LockerState>(g, {
    first: 'ok',
    movers,
    show: ({ state, blink }) =>
      light(state === 'off' ? 'off' : state === 'ok' ? 'ok' : !blink ? 'off' : state === 'tampered' || state === 'failed' ? 'fail' : 'warn'),
  })
}

export type KeyState = 'ok' | 'off' | 'warning' | 'failed' | 'missingKey' | 'openAlarm'
/** A wall cabinet with four tagged keys, parts 'key1' to 'key4', behind its door. */
export function keyCabinet(tags = ['RACK', 'BAY', 'MED', 'SEC']) {
  const g = new THREE.Group(), w = 0.44, h = 0.56, d = 0.14
  const inside = sub(g, 0, 0, d / 2)
  shell(inside, w, h, d, -h / 2, 0.02)
  for (const at of [0.11, -0.09]) {
    bev(inside, [w - 0.06, 0.024, 0.014], pale, 0, at, -0.04, 0.004)
    for (const x of [-0.175, 0.175]) screw(inside, x, at, -0.032)
  }
  const keys: Record<string, { object: THREE.Object3D; travel: V; door: string }> = {}
  tags.slice(0, 4).forEach((tag, i) => {
    const x = i % 2 ? 0.1 : -0.1, at = i < 2 ? 0.11 : -0.09
    cyl(inside, 0.006, 0.032, m.brass, x, at, -0.022, Math.PI / 2, 0, 6)
    sign(inside, 0.09, 0.04, tag, x, at + 0.045, -0.0495)
    const key = sub(inside, x, at - 0.01, -0.008)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.004, 6, 10), m.brass)
    key.add(ring)
    cyl(key, 0.012, 0.005, pale, 0, -0.022, 0, Math.PI / 2, 0, 8)
    box(key, [0.006, 0.05, 0.004], pale, 0, -0.052)
    for (const [at, long] of [[-0.058, 0.009], [-0.068, 0.006], [-0.075, 0.009]]) box(key, [long, 0.005, 0.004], pale, 0.003 + long / 2, at)
    bev(key, [0.03, 0.044, 0.008], i % 2 ? yellow : paint(0x3a70a8), 0.022, -0.03, 0.004, 0.003)
    box(key, [0.02, 0.014, 0.001], m.white, 0.022, -0.036, 0.0085)
    fuse(key)
    keys[`key${i + 1}`] = { object: key, travel: [0, 0, 0.22], door: 'door' }
  })
  fuse(inside)
  const leaf = sub(g, -w / 2, 0, d + 0.01)
  bev(leaf, [w, h, 0.02], side, w / 2, 0, 0, 0.006)
  bev(leaf, [w - 0.05, h - 0.05, 0.004], side, w / 2, 0, 0.0085, 0.001)
  for (const up of [-h / 2 + 0.08, h / 2 - 0.08]) cyl(leaf, 0.008, 0.08, pale, 0.002, up, 0.012)
  cyl(leaf, 0.022, 0.006, pale, w - 0.05, 0, 0.014, Math.PI / 2, 0, 12)
  const movers: Movers = {}
  const lock = sub(leaf, w - 0.05, 0, 0.018)
  cyl(lock, 0.016, 0.018, m.brass, 0, 0, 0, Math.PI / 2, 0, 10)
  box(lock, [0.003, 0.016, 0.001], rubber, 0, 0, 0.0095)
  mover(movers, 'lock', lock, 'turn', 'z', 0, -Math.PI / 2, 0.2)
  sign(leaf, 0.18, 0.06, 'KEYS', w / 2, h / 2 - 0.1, 0.012)
  const light = lamp(leaf, w - 0.05, h / 2 - 0.04, 0.014, 0.011, false, 'light-alarm')
  fuse(leaf)
  return machine<KeyState>(g, {
    first: 'ok',
    parts: keys,
    movers: (mover(movers, 'door', leaf, 'hinge', 'y', 0, -1.95, 0.45), movers),
    show: ({ state, blink, has }) => {
      const missing = [1, 2, 3, 4].some((i) => !has(`key${i}`))
      const bad = state === 'openAlarm' || state === 'failed', watch = state === 'warning' || state === 'missingKey' || missing
      light(state === 'off' ? 'off' : bad ? (blink ? 'fail' : 'off') : watch ? (blink ? 'warn' : 'off') : 'ok')
    },
  })
}
