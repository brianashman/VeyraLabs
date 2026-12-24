/**
 * Machines that can carry a job. Each shows what it is told: `setState` sets its lamps and screen, `setOpen` moves a
 * door or a tray, `setPart` slides a part out or takes it away, and `part` hands the part to a scene that wants to hold
 * it. Each stands on its own origin facing +z (the key cabinet on the middle of its back). The shapes were sketched
 * with Gemini and rebuilt here; a video wall and an analyst desk are in dataprops.ts already.
 */
import * as THREE from 'three'
import { box, cyl, face, fuse, m, words } from './dataprops'

type V = [number, number, number]
export type Where = 'in' | 'out' | 'gone'
export type Machine<S extends string> = {
  group: THREE.Group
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
  for (const a of [-x, x]) for (const b of [-z, z]) cyl(g, 0.022, h, rubber, a, h / 2, b)
}
/** Floor, roof, back and two sides: open at the front, so what is inside can be seen and taken out. */
function shell(g: THREE.Object3D, w: number, h: number, d: number, y: number, t = 0.022) {
  for (const at of [y + t / 2, y + h - t / 2]) box(g, [w, t, d], body, 0, at)
  box(g, [w, h - t * 2, t], deep, 0, y + h / 2, -d / 2 + t / 2)
  for (const s of [-1, 1]) box(g, [t, h - t * 2, d], side, (s * (w - t)) / 2, y + h / 2)
}

type Light = 'ok' | 'warn' | 'fail' | 'off'
function lamp(into: THREE.Object3D, x: number, y: number, z: number, r = 0.011, up = false) {
  const mesh = cyl(into, r, 0.01, m.lampOff, x, y, z, up ? 0 : Math.PI / 2, 0, 10)
  mesh.userData.keep = true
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
const sign = (into: THREE.Object3D, w: number, h: number, line: string, x: number, y: number, z: number) =>
  face(into, w, h, words(256, Math.round((256 * h) / w), [line], '#e8ecf0', '#2a3038'), x, y, z)

type Spec<S> = {
  first: S
  /** Parts that come out, and the way each travels to be clear of the machine. */
  parts?: Record<string, { object: THREE.Object3D; travel: V; door?: string }>
  doors?: Record<string, (v: number) => void>
  show: (now: { state: S; blink: boolean; time: number; dt: number; has: (part: string) => boolean; open: (door: string) => number; text: string }) => void
}
function machine<S extends string>(group: THREE.Group, spec: Spec<S>): Machine<S> {
  const parts = Object.entries(spec.parts ?? {}).map(([name, p]) => ({ name, ...p, home: p.object.position.clone(), where: 'in' as Where, now: 0 }))
  const doors = new Map(Object.entries(spec.doors ?? {}).map(([name, apply]) => [name, { apply, now: 0, want: 0 }]))
  let state = spec.first, text = '', time = 0
  const run = (dt: number) => {
    time += dt
    for (const d of doors.values()) {
      d.now = step(d.now, d.want, dt / 0.35)
      d.apply(ease(d.now))
    }
    for (const p of parts) {
      p.now = step(p.now, p.where === 'in' ? 0 : 1, dt / 0.35)
      p.object.position.set(...p.travel).multiplyScalar(ease(p.now)).add(p.home)
      p.object.visible = p.where !== 'gone'
    }
    spec.show({
      state, time, dt, text, blink: Math.sin(time * 7) > 0,
      has: (name) => (parts.find((p) => p.name === name)?.where ?? 'in') === 'in',
      open: (name) => doors.get(name)?.now ?? 0,
    })
  }
  const setOpen = (name: string, v: number) => {
    const door = doors.get(name)
    if (door) door.want = clamp(v)
  }
  run(0)
  return {
    group,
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
    }
  }
  for (const t of corner ? [0.08, 0.92] : [0.08, 0.92]) {
    for (const off of [-0.29, 0.29]) {
      const p = at(t, off)
      box(g, [0.055, y - 0.04, 0.055], body, p.x, (y - 0.04) / 2 + 0.02, p.z)
      cyl(g, 0.045, 0.02, rubber, p.x, 0.01, p.z)
    }
  }
  // Motor, button and beacon all hang on the outer rail, where a hand reaches.
  const fix = (t: number, out: number) => {
    const p = at(t, wide / 2 + out), holder = sub(g, p.x, 0, p.z)
    holder.rotation.y = p.turn
    return holder
  }
  const drive = fix(0.78, 0.11)
  box(drive, [0.24, 0.06, 0.13], deep, 0, y - 0.08, -0.04)
  cyl(drive, 0.08, 0.22, paint(0x3a70a8), 0, y - 0.09, 0.04, 0, Math.PI / 2, 10)
  const fan = box(drive, [0.015, 0.11, 0.02], yellow, 0.122, y - 0.09, 0.04)
  fan.userData.keep = true
  fuse(drive)
  const stop = fix(0.16, 0.06)
  box(stop, [0.05, 0.06, 0.06], deep, 0, y + 0.02, -0.02)
  box(stop, [0.11, 0.11, 0.07], yellow, 0, y + 0.1, 0)
  const button = cyl(stop, 0.032, 0.035, red, 0, y + 0.1, 0.05, Math.PI / 2, 0, 10)
  button.userData.keep = true
  const post = fix(0.03, 0.06)
  box(post, [0.04, 0.05, 0.07], deep, 0, y, -0.025)
  cyl(post, 0.016, 0.3, pale, 0, y + 0.17, 0)
  const lamps = [0, 1, 2].map((i) => lamp(post, 0, y + 0.34 + i * 0.045, 0, 0.026, true))
  const plate = fix(0.5, 0.056)
  sign(plate, 0.42, 0.09, name, 0, y - 0.005, 0)
  const cartons = Array.from({ length: corner ? 2 : 3 }, (_, i) => {
    const carton = sub(g)
    box(carton, [0.26, 0.2, 0.26], card, 0, 0.1)
    box(carton, [0.265, 0.008, 0.045], cream, 0, 0.204)
    return { carton, t: i / (corner ? 2 : 3) }
  })
  fuse(g)
  return machine<ConveyorState>(g, {
    first: 'ok',
    doors: { estop: (v) => (button.position.z = 0.05 - v * 0.022) },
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
/** A floor cabinet with a glass door, a switch and a power supply that come out. */
export function networkCabinet(map = ['PORT MAP', 'P3 CAMERA?', 'P6 SCANNERS', '(OUT OF DATE)']) {
  const g = new THREE.Group(), w = 0.72, h = 1.62, d = 0.62, y = 0.04
  feet(g, 0.3, 0.25, y)
  shell(g, w, h, d, y, 0.03)
  for (const x of [-0.27, 0.27]) for (const z of [-0.18, 0.18]) box(g, [0.03, h - 0.14, 0.03], pale, x, y + h / 2, z)
  for (const at of [1.02, 0.42]) box(g, [0.52, 0.015, 0.36], pale, 0, y + at)
  box(g, [0.5, 0.06, 0.08], deep, 0, y + 1.26, 0.15)
  for (let i = 0; i < 8; i++) box(g, [0.028, 0.024, 0.012], i % 3 ? yellow : paint(0x3a70a8), -0.175 + i * 0.05, y + 1.26, 0.195)

  const hub = sub(g, 0, y + 1.07, 0.04)
  box(hub, [0.48, 0.08, 0.3], side)
  for (let i = 0; i < 8; i++) box(hub, [0.026, 0.022, 0.014], deep, -0.175 + i * 0.05, -0.012, 0.152)
  const ports = Array.from({ length: 8 }, (_, i) => lamp(hub, -0.175 + i * 0.05, 0.022, 0.155, 0.007))
  const psu = sub(g, 0, y + 0.48, 0.04)
  box(psu, [0.46, 0.1, 0.28], body)
  box(psu, [0.14, 0.018, 0.03], orange, 0, 0, 0.152)
  const psuLamp = lamp(psu, 0.17, 0.02, 0.145)

  const leaf = sub(g, -w / 2, y, d / 2 + 0.012)
  for (const x of [0.025, w - 0.025]) box(leaf, [0.05, h - 0.04, 0.022], side, x, h / 2)
  for (const at of [h - 0.05, 0.05]) box(leaf, [w - 0.1, 0.06, 0.022], side, w / 2, at)
  box(leaf, [w - 0.1, h - 0.14, 0.006], m.glass, w / 2, h / 2)
  cyl(leaf, 0.012, 0.14, pale, w - 0.035, h * 0.52, 0.035)
  face(leaf, 0.24, 0.16, words(256, 170, map, '#e8ecf0', '#2a3038'), w / 2, 0.34, 0.016)
  fuse(leaf)
  const power = lamp(g, -0.22, y + h - 0.015, d / 2 + 0.005), net = lamp(g, -0.17, y + h - 0.015, d / 2 + 0.005)
  fuse(g)
  return machine<CabinetState>(g, {
    first: 'ok',
    parts: { switch: { object: hub, travel: [0, 0, 0.36], door: 'door' }, psu: { object: psu, travel: [0, 0, 0.36], door: 'door' } },
    doors: { door: (v) => (leaf.rotation.y = -v * 1.95) },
    show: ({ state, blink, time, has }) => {
      const on = has('psu') && state !== 'off' && state !== 'failed', linked = on && has('switch')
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
  box(g, [w - 0.008, 0.18, 0.024], deep, 0, y + h - 0.11, d / 2 - 0.012)
  const write = screen(g, 0.14, 0.07, -0.04, y + h - 0.095, d / 2 + 0.002)
  const bars = Array.from({ length: 5 }, (_, i) => {
    const bar = box(g, [0.012, 0.016 + i * 0.006, 0.008], m.lampOff, 0.055 + i * 0.017, y + h - 0.1 + i * 0.003, d / 2 + 0.003)
    bar.userData.keep = true
    return bar
  })
  cyl(g, 0.016, 0.018, paint(0x3c945c), -0.08, y + h - 0.165, d / 2 + 0.008, Math.PI / 2, 0, 10)

  const battery = sub(g, 0, y + 0.12, 0.02)
  box(battery, [0.19, 0.18, 0.32], paint(0x4b5560))
  box(battery, [0.196, 0.025, 0.326], yellow, 0, 0.04)
  box(battery, [0.1, 0.02, 0.028], orange, 0, 0, 0.172)
  const flap = sub(g, 0, y + 0.02, d / 2 + 0.005)
  box(flap, [w - 0.036, 0.21, 0.018], side, 0, 0.105)
  for (const at of [0.07, 0.11, 0.15]) box(flap, [0.16, 0.014, 0.008], deep, 0, at, 0.012)
  fuse(flap)
  fuse(g)
  return machine<UpsState>(g, {
    first: 'ok',
    parts: { battery: { object: battery, travel: [0, 0, 0.36], door: 'door' } },
    doors: { door: (v) => (flap.rotation.x = v * 1.55) },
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
  for (const x of [-w / 2 - 0.07, w / 2 + 0.07]) {
    box(g, [0.14, h, 0.16], side, x, h / 2)
    cyl(g, 0.055, 0.62, yellow, x, 0.31, 0.22, 0, 0, 10)
    cyl(g, 0.058, 0.06, deep, x, 0.56, 0.22, 0, 0, 10)
  }
  box(g, [w + 0.28, 0.28, 0.24], body, 0, h + 0.14, 0.04)
  const bx = w / 2 + 0.25, by = 1.25
  box(g, [0.2, 0.3, 0.1], pale, bx, by, 0.08)
  for (const [i, colour] of [0x3c945c, 0xb83c3c, 0x3a70a8].entries()) cyl(g, 0.024, 0.02, paint(colour), bx, by + 0.07 - i * 0.07, 0.14, Math.PI / 2, 0, 10)
  const beacon = lamp(g, bx, by + 0.18, 0.09, 0.034, true)
  const tall = h / 10
  const slats = Array.from({ length: 10 }, (_, i) => box(g, [w - 0.02, tall - 0.01, 0.045], i === 0 ? yellow : i % 2 ? body : side, 0, (i + 0.5) * tall))
  for (const slat of slats) slat.userData.keep = true
  fuse(g)
  let lift = 0, stuck = false
  const door = machine<ShutterState>(g, {
    first: 'ok',
    doors: {
      door: (v) => {
        lift = stuck ? Math.min(v, 0.35) : v
        slats.forEach((slat, i) => {
          const at = (i + 0.5) * tall + lift * (h - 0.12)
          slat.position.y = Math.min(h, at)
          slat.visible = at < h + 0.02
        })
      },
    },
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
  box(g, [w, 0.025, d], pale, 0, y + 0.0125)
  box(g, [w, h, 0.04], pale, 0, y + h / 2, -d / 2 + 0.02)
  for (const x of [-w / 2 + 0.02, w / 2 - 0.02]) box(g, [0.04, h, d], pale, x, y + h / 2)
  box(g, [w, 0.04, d * 0.52], cream, 0, y + h - 0.02, -d / 2 + d * 0.26)
  box(g, [w - 0.12, 0.018, 0.24], deep, 0, y + h - 0.07, 0.02).rotation.x = 0.12
  box(g, [0.22, 0.05, 0.11], side, 0.13, y + h - 0.012, d / 2 - 0.06).rotation.x = 0.35
  const write = screen(g, 0.16, 0.062, 0.13, y + h + 0.0215, d / 2 - 0.058, 0.35 - Math.PI / 2)
  const light = lamp(g, 0.005, y + h - 0.005, d / 2 - 0.04, 0.012, true)

  const tray = sub(g, 0, y + 0.028, 0)
  box(tray, [w - 0.09, 0.08, 0.025], side, 0, 0.04, 0.235)
  box(tray, [w - 0.1, 0.016, 0.42], deep, 0, 0.01, 0.015)
  box(tray, [w - 0.14, 0.032, 0.34], cream, 0, 0.034, 0.02)
  fuse(tray)
  const toner = sub(g, 0, y + 0.22, 0.05)
  cyl(toner, 0.045, 0.34, rubber, 0, 0, 0, 0, Math.PI / 2, 10)
  box(toner, [0.08, 0.026, 0.05], paint(0x3a70a8), 0, 0.03, 0.04)
  const flap = sub(g, 0, y + 0.13, d / 2 - 0.008)
  box(flap, [w - 0.08, 0.2, 0.022], pale, 0, 0.1)
  box(flap, [0.08, 0.018, 0.018], side, 0, 0.17, 0.018)
  fuse(flap)
  const sheet = sub(g, -0.09, y + h - 0.035, 0.11)
  box(sheet, [0.21, 0.006, 0.24], m.white).rotation.x = 0.22
  fuse(g)
  const made = machine<PrinterState>(g, {
    first: 'ok',
    parts: { toner: { object: toner, travel: [0, 0, 0.3], door: 'tonerDoor' }, jam: { object: sheet, travel: [0, 0.06, 0.2] } },
    doors: { tray: (v) => (tray.position.z = v * 0.24), tonerDoor: (v) => (flap.rotation.x = v * 1.45) },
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
  feet(g, 0.08, 0.18, y)
  for (const at of [y + t / 2, y + h - t / 2]) box(g, [w, t, d], body, 0, at)
  for (const z of [-d / 2 + t / 2, d / 2 - t / 2]) box(g, [w, h - t * 2, t], body, 0, y + h / 2, z)
  box(g, [t, h - t * 2, d], side, -w / 2 + t / 2, y + h / 2)
  box(g, [0.012, 0.28, 0.26], paint(0x2e6e4e), -w / 2 + 0.026, y + 0.27, -0.03)
  for (let i = 0; i < 4; i++) box(g, [0.14, 0.012, 0.008], deep, 0, y + 0.08 + i * 0.032, d / 2 + 0.003)
  const power = lamp(g, -0.04, y + h - 0.06, d / 2 + 0.006), fault = lamp(g, 0.01, y + h - 0.06, d / 2 + 0.006)

  const ram = sub(g, -0.055, y + 0.29, 0.03)
  box(ram, [0.02, 0.12, 0.028], paint(0x3c945c))
  box(ram, [0.022, 0.012, 0.03], yellow, 0, -0.054)
  const drive = sub(g, 0.01, y + 0.19, 0.12)
  box(drive, [0.12, 0.04, 0.14], pale)
  box(drive, [0.11, 0.008, 0.02], orange, 0, 0.022, 0.05)
  const psu = sub(g, -0.01, y + 0.07, -0.12)
  box(psu, [0.15, 0.095, 0.15], paint(0x4b5560))
  cyl(psu, 0.032, 0.006, deep, 0.077, 0, 0, 0, Math.PI / 2, 10)
  const fan = sub(g, -0.045, y + 0.37, -0.15)
  box(fan, [0.02, 0.1, 0.1], deep)
  const blades = sub(fan, 0.014)
  for (const a of [0, Math.PI / 2]) box(blades, [0.008, 0.084, 0.016], pale).rotation.x = a
  const panel = sub(g, w / 2, y + h / 2, -d / 2 + 0.01)
  box(panel, [0.016, h - 0.032, d - 0.02], side, 0.008, 0, d / 2 - 0.01)
  box(panel, [0.014, 0.09, 0.024], pale, 0.022, 0, d - 0.06)
  fuse(panel)
  fuse(g)
  const out: V = [0.24, 0, 0]
  return machine<TowerState>(g, {
    first: 'ok',
    parts: Object.fromEntries(Object.entries({ ram, drive, psu, fan }).map(([name, object]) => [name, { object, travel: out, door: 'sidePanel' }])),
    doors: { sidePanel: (v) => (panel.rotation.y = v * 1.9) },
    show: ({ state, blink, dt, has }) => {
      const on = state !== 'off' && has('psu')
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
export function fileServer(label = 'C: 61% FREE') {
  const g = new THREE.Group(), w = 0.26, h = 0.34, d = 0.38, y = 0.018
  feet(g, 0.09, 0.14, y)
  shell(g, w, h, d, y, 0.018)
  box(g, [w - 0.036, 0.014, d - 0.04], pale, 0, y + 0.17)
  box(g, [0.18, 0.055, 0.2], pale, 0, y + 0.09, 0.04)
  const backup = sub(g, 0, y + 0.23, 0.05)
  box(backup, [0.16, 0.07, 0.22], side)
  box(backup, [0.08, 0.022, 0.024], orange, 0, 0, 0.12)
  const busy = lamp(backup, 0.058, 0.018, 0.114, 0.008)
  const door = sub(g, -w / 2 + 0.01, y + 0.02, d / 2 + 0.006)
  box(door, [w - 0.02, h - 0.04, 0.018], deep, (w - 0.02) / 2, (h - 0.04) / 2)
  sign(door, 0.17, 0.052, label, (w - 0.02) / 2, 0.08, 0.011)
  const power = lamp(door, 0.04, h - 0.07, 0.012), net = lamp(door, 0.075, h - 0.07, 0.012)
  fuse(door)
  fuse(g)
  return machine<FileServerState>(g, {
    first: 'ok',
    parts: { backupDrive: { object: backup, travel: [0, 0, 0.28], door: 'bayDoor' } },
    doors: { bayDoor: (v) => (door.rotation.y = -v * 1.9) },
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
  const g = new THREE.Group()
  box(g, [0.24, 0.045, 0.2], paint(0x4b5560), 0, 0.0225)
  box(g, [0.24, 0.07, 0.11], paint(0x4b5560), 0, 0.06, -0.042).rotation.x = 0.35
  for (const z of [-0.075, 0.065]) box(g, [0.06, 0.03, 0.028], side, -0.082, z < 0 ? 0.095 : 0.058, z)
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) box(g, [0.024, 0.012, 0.02], pale, 0.015 + c * 0.034, 0.05, 0.015 + r * 0.025)
  const write = screen(g, 0.11, 0.05, 0.048, 0.106, -0.028, 0.35 - Math.PI / 2)
  const light = lamp(g, 0.102, 0.098, -0.005, 0.008, true)
  const handset = sub(g, -0.082, 0.11, -0.005)
  handset.rotation.x = 0.26
  box(handset, [0.042, 0.024, 0.19], rubber)
  for (const z of [-0.085, 0.085]) box(handset, [0.056, 0.038, 0.05], deep, 0, -0.008, z)
  fuse(handset)
  fuse(g)
  return machine<PhoneState>(g, {
    first: 'ok',
    parts: { handset: { object: handset, travel: [-0.05, 0.14, 0.04] } },
    show: ({ state, blink, text }) => {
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
  for (const r of [1, 2]) box(g, [w - 0.05, 0.018, d - 0.04], pale, 0, y + t + r * ch, -0.01)
  const doors: Record<string, (v: number) => void> = {}
  for (let i = 0; i < 6; i++) {
    const col = i % 2, row = 2 - Math.floor(i / 2), floor = y + t + row * ch
    box(g, [0.22, 0.09, 0.22], i % 2 ? cream : card, (col - 0.5) * cw, floor + 0.055, -0.02)
    const leaf = sub(g, -w / 2 + t + col * cw, floor, d / 2 + 0.008)
    box(leaf, [cw - 0.008, ch - 0.008, 0.022], side, cw / 2, ch / 2)
    box(leaf, [0.018, 0.075, 0.022], pale, cw - 0.045, ch / 2, 0.022)
    sign(leaf, 0.075, 0.056, `0${i + 1}`, 0.075, ch - 0.08, 0.012)
    fuse(leaf)
    doors[`door${i + 1}`] = (v) => (leaf.rotation.y = -v * 1.85)
  }
  const light = lamp(g, 0, y + h + 0.005, d / 2 - 0.06, 0.018, true)
  fuse(g)
  return machine<LockerState>(g, {
    first: 'ok',
    doors,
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
  for (const at of [0.11, -0.09]) box(inside, [w - 0.06, 0.024, 0.014], pale, 0, at, -0.04)
  const keys: Record<string, { object: THREE.Object3D; travel: V; door: string }> = {}
  tags.slice(0, 4).forEach((tag, i) => {
    const x = i % 2 ? 0.1 : -0.1, at = i < 2 ? 0.11 : -0.09
    cyl(inside, 0.006, 0.032, m.brass, x, at, -0.022, Math.PI / 2, 0, 6)
    sign(inside, 0.09, 0.04, tag, x, at + 0.045, -0.03)
    const key = sub(inside, x, at - 0.01, -0.008)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.004, 6, 10), m.brass)
    key.add(ring)
    box(key, [0.012, 0.068, 0.005], pale, 0, -0.042)
    box(key, [0.03, 0.044, 0.008], i % 2 ? yellow : paint(0x3a70a8), 0.02, -0.03, 0.004)
    keys[`key${i + 1}`] = { object: key, travel: [0, 0, 0.22], door: 'door' }
  })
  fuse(inside)
  const leaf = sub(g, -w / 2, 0, d + 0.01)
  box(leaf, [w, h, 0.02], side, w / 2)
  cyl(leaf, 0.016, 0.018, m.brass, w - 0.05, 0, 0.016, Math.PI / 2, 0, 10)
  sign(leaf, 0.18, 0.06, 'KEYS', w / 2, h / 2 - 0.1, 0.012)
  const light = lamp(leaf, w - 0.05, h / 2 - 0.04, 0.014)
  fuse(leaf)
  return machine<KeyState>(g, {
    first: 'ok',
    parts: keys,
    doors: { door: (v) => (leaf.rotation.y = -v * 1.95) },
    show: ({ state, blink, has }) => {
      const missing = [1, 2, 3, 4].some((i) => !has(`key${i}`))
      const bad = state === 'openAlarm' || state === 'failed', watch = state === 'warning' || state === 'missingKey' || missing
      light(state === 'off' ? 'off' : bad ? (blink ? 'fail' : 'off') : watch ? (blink ? 'warn' : 'off') : 'ok')
    },
  })
}
