/**
 * The north end of the server floor: customer cages, a storage row, a closed hot aisle, a row still being built,
 * and the service corridor to the power room. None of it can be worked; `feedroom` adds what can.
 */
import * as THREE from 'three'
import { stageOf } from '../../stage/stage'
import { own, Kit, panel, random } from '../../night/kit'
import { screenMaterial, sign } from '../../night/textures'
import * as props from '../dataprops'
import { slidingDoor } from '../fittings'
import * as small from '../smallprops'
import { fill as equip, type Unit } from '../../night/racktypes'
import type { Draw } from '../../night/parts'
import { machines } from './gemini/machines'
import { flatten } from '../../night/flatten'
import { blue, green } from './front'

/** How far the hall reaches, for walking. */
export const BOUNDS = { x: 13.4, east: 14.4, back: -45.6, front: 9.5 }
/** Where the old hall ended, and where the floor beyond it ends now. */
export const NORTH = -21
export const FAR = -45
/** The doorway from the server floor into the service corridor. */
export const CORRIDOR = { z: -6.6, width: 1.4 }
/** Customer cage 2: its gate faces south. */
export const CAGE = { x: 3.7, z: -7.4, width: 5, depth: 2.8, gate: 1.3 }

export type Led = { x: number; y: number; z: number; turn: number; color: number; phase: number }

export type Parts = {
  wall: (x: number, z: number, w: number, d: number) => void
  pane: (x: number, y: number, z: number, w: number, h: number, d: number) => void
  stops: [number, number, number, number][]
  leds: Led[]
  camera: THREE.Camera
}

const steel = 0x8a98a5, dark = 0x29323b, STRIP = 0xf4f9ff

/** How near a cabinet is before its close-up detail is drawn: beyond this the plainer one reads the same. */
const NEAR = 5, PATCH = 4

export function build(scene: THREE.Scene, main: Kit, { wall, pane, stops, leds, camera }: Parts) {
  // The close-up detail, a patch of floor at a time. A patch is only made when somebody first comes near it, so it
  // costs the loading of the hall nothing, and only what is near is ever drawn.
  type Patch = { box: THREE.Box3; cabinets: ((d: Draw) => void)[]; group?: THREE.Group }
  const patches = new Map<string, Patch>()
  /** What a cabinet shows from close by: the night office's own servers in front, and the fittings behind and beside. */
  const closeUp = (x: number, z: number, turn: number, mix: Unit[] | undefined) => {
    const key = `${Math.floor(x / PATCH)} ${Math.floor(z / PATCH)}`
    let patch = patches.get(key)
    if (!patch) patches.set(key, (patch = { box: new THREE.Box3(), cabinets: [] }))
    patch.box.expandByPoint(new THREE.Vector3(x - 0.45, 0, z - 0.45)).expandByPoint(new THREE.Vector3(x + 0.45, 2.2, z + 0.45))
    patch.cabinets.push((d) => detail(d, x, z, turn, mix))
  }
  const detail = (d: Draw, x: number, z: number, turn: number, mix: Unit[] | undefined) => {
    const at = d.kit.at(x, 0, z, turn)
    if (mix) {
      const from = d.leds.length
      equip(d, at, 0.1, 2.12, 0.49, 0.45, 0.2, mix)
      for (const l of d.leds.slice(from)) d.kit.box(l.position.x, l.position.y, l.position.z, l.w, l.h, 0.004, l.color, { surface: 'glow', power: 1.6, turn: l.turn })
    }
    // The rear door: mesh, hinges, a handle, the fan tray behind it and a label.
    for (let u = -0.22; u < 0.23; u += 0.04) at.box(u, 0.14, -0.458, 0.005, 1.94, 0.004, 0x52606b, { surface: 'metal' })
    for (const y of [0.3, 1.1, 1.9]) at.box(-0.27, y, -0.466, 0.022, 0.09, 0.018, 0x9aa7b3, { surface: 'metal' })
    at.box(0.22, 0.98, -0.47, 0.028, 0.2, 0.022, 0xd5dce2, { surface: 'metal' })
    for (const y of [0.55, 1.45]) for (let i = 0; i < 8; i++) {
      at.box(Math.cos(i * 0.785) * 0.1, y + Math.sin(i * 0.785) * 0.1, -0.447, 0.07, 0.024, 0.004, 0x6b7a86, { surface: 'metal', roll: i * 0.785 + 1.57 })
    }
    at.box(0.05, 1.86, -0.464, 0.2, 0.07, 0.003, 0xe3e8ec, { surface: 'satin' })
    for (let i = 0; i < 7; i++) at.box(-0.02 + i * 0.022, 1.877, -0.467, i % 3 ? 0.008 : 0.014, 0.034, 0.002, 0x1b232b)
    // The sides: a vent low down and another high, and the asset tag.
    for (const s of [-1, 1]) {
      for (let k = 0; k < 7; k++) for (const y of [0.18, 1.72]) at.box(s * 0.309, y + k * 0.045, 0, 0.003, 0.014, 0.6, 0x0f151b)
      at.box(s * 0.309, 1.36, 0.22, 0.003, 0.09, 0.2, 0xe3e8ec, { surface: 'satin' })
      at.box(s * 0.311, 1.385, 0.22, 0.002, 0.025, 0.16, 0x1d5d85)
    }
    // Cables down from the tray into the top.
    for (const [u, c] of [[-0.14, blue], [-0.05, 0x1b1f23], [0.06, 0xe8702a]] as const) at.box(u, 2.19, -0.24, 0.022, 0.55, 0.022, c, { surface: 'satin' })
  }
  // Where the cabinets and cages go: the far floor is drawn apart, so it is skipped when out of view.
  let kit = main, blinking = true
  const rng = random(17)
  const moving: ((dt: number) => void)[] = []
  const board = (w: number, h: number, text: string, back: string, ink: string, x: number, y: number, z: number, turn = 0) =>
    panel(scene, w, h, screenMaterial(sign(text, back, ink, Math.round(w * 500), Math.round(h * 500), Math.round(h * 300)), 0.95), new THREE.Vector3(x, y, z), turn)

  /** A cabinet 0.6 wide and 0.9 deep that faces `turn`, filled one of four ways. */
  const cabinet = (x: number, z: number, turn: number, fill: 'mixed' | 'thin' | 'disks' | 'bare', shell = dark) => {
    const at = kit.at(x, 0, z, turn)
    for (const s of [-0.29, 0.29]) at.box(s, 0, 0, 0.025, 2.2, 0.9, shell, { surface: 'metal' })
    for (const y of [0, 2.15]) at.box(0, y, 0, 0.6, 0.05, 0.9, shell, { surface: 'metal' })
    // Pressed panels on each side, so the end of a row is a door and not a slab.
    for (const s of [-1, 1]) if (fill !== 'bare') for (const v of [-0.22, 0.22]) at.box(s * 0.303, 0.14, v, 0.003, 1.94, 0.38, 0x3c4a57, { surface: 'metal' })
    closeUp(x, z, turn, fill === 'bare' ? undefined : fill === 'disks' ? ['storage', 'storage', 'storage', 'server', 'vent'] : fill === 'thin' ? ['server', 'server', 'switch', 'patch', 'server', 'vent'] : ['server', 'server', 'server', 'storage', 'switch', 'vent', 'blank'])
    if (fill === 'bare') {
      for (const u of [-0.25, 0.25]) for (const v of [-0.35, 0.35]) at.box(u, 0.05, v, 0.03, 2.1, 0.03, steel, { surface: 'metal' })
      return
    }
    // A framed door at the back, with its cable runs.
    at.box(0, 0.05, -0.43, 0.575, 2.1, 0.02, 0x1c242c, { surface: 'satin' })
    for (const u of [-0.262, 0.262]) at.box(u, 0.05, -0.452, 0.04, 2.11, 0.014, 0x647380, { surface: 'metal' })
    for (const y of [0.05, 1.1, 2.11]) at.box(0, y, -0.452, 0.49, 0.05, 0.014, 0x647380, { surface: 'metal' })
    for (const [u, c] of [[-0.17, blue], [-0.14, 0xf2c230], [-0.11, 0xdfe5ea]] as const) at.box(u, 0.12, -0.444, 0.014, 1.98, 0.008, c, { surface: 'satin' })
    for (const s of [-0.268, 0.268]) at.box(s, 0.05, 0.44, 0.032, 2.1, 0.024, 0x9aa7b3, { surface: 'metal' })
    for (let y = 0.1; y < 2.05;) {
      const tall = fill === 'thin' ? 0.075 : fill === 'disks' ? 0.3 : [0.075, 0.15, 0.3][Math.floor(rng() * 3)]
      if (y + tall > 2.14) break
      at.box(0, y, 0.19, 0.578, tall - 0.014, 0.46, fill === 'disks' ? 0x3a4650 : [0xc4ccd3, 0x9aa5ae, 0x59646f, 0x2f3a44][Math.floor(rng() * (fill === 'mixed' ? 4 : 2))], { surface: 'metal', jitter: 0.04 })
      if (fill === 'disks') for (let i = -3; i <= 3; i++) at.box(i * 0.072, y + 0.04, 0.424, 0.058, tall - 0.09, 0.012, 0x8a98a5, { surface: 'metal' })
      else at.box(0.08, y + 0.015, 0.422, 0.28, 0.03, 0.006, 0x2a343d)
      if (rng() < 0.8) {
        const color = rng() < 0.75 ? green : blue
        const p = at.point(-0.22, y + 0.03, 0.428)
        // Far off, a steady light reads the same as a blinking one and costs nothing each frame.
        if (blinking) leds.push({ x: p.x, y: p.y, z: p.z, turn, color, phase: rng() * 100 })
        else at.box(-0.22, y + 0.024, 0.427, 0.018, 0.012, 0.004, color, { surface: 'glow' })
      }
      y += tall
    }
  }
  const tray = (x: number, z: number, length: number) => {
    for (const s of [-0.17, 0.17]) kit.box(x, 2.72, z + s, length, 0.06, 0.025, steel, { surface: 'metal' })
    ;[blue, 0xf2c230, 0xdfe5ea].forEach((c, k) => kit.box(x, 2.735, z - 0.09 + k * 0.09, length, 0.035, 0.05, c, { surface: 'satin' }))
    for (let u = -length / 2 + 0.4; u < length / 2; u += 1.6) {
      kit.box(x + u, 2.76, z, 0.03, 0.025, 0.38, steel, { surface: 'metal' })
      kit.box(x + u, 2.78, z, 0.02, 0.82, 0.02, steel, { surface: 'metal' })
    }
  }

  // Customer cages: barred, with a rail at hand height, each with its own mixed kit. The second one's gate is separate.
  const cage = (x: number, gated: boolean, z = CAGE.z, name = gated ? 'CAGE 2 · A4 / B4' : 'CAGE 1 · A3 / B3') => {
    const { width, depth, gate } = CAGE, front = z, back = z - depth
    const bars = (cx: number, cz: number, length: number, along: boolean) => {
      for (const y of [0.06, 1.2, 2.3]) kit.box(cx, y, cz, along ? length : 0.05, 0.05, along ? 0.05 : length, steel, { surface: 'metal' })
      for (let s = -length / 2; s <= length / 2 + 0.001; s += length / Math.round(length / 0.13)) kit.box(cx + (along ? s : 0), 0, cz + (along ? 0 : s), 0.018, 2.35, 0.018, steel, { surface: 'metal' })
    }
    for (const s of [-1, 1]) bars(x + s * width / 2, (front + back) / 2, depth, false)
    bars(x, back, width, true)
    const side = (width - gate) / 2
    for (const s of [-1, 1]) bars(x + s * (gate / 2 + side / 2), front, side, true)
    if (!gated) {
      bars(x, front, gate, true)
      for (const u of [-1.5, -0.85, -0.2, 0.9, 1.55]) cabinet(x + u, z - 1.7, 0, 'mixed', 0x2f3a44)
    } else for (const u of [-1.7, 1.05, 1.7]) cabinet(x + u, z - 1.7, 0, 'mixed', 0x59646f)
    kit.box(x - width / 2 + 0.75, 2.02, front + 0.019, 1.1, 0.26, 0.02, dark, { surface: 'metal' })
    board(1.04, 0.22, name, '#c9a227', '#201c12', x - width / 2 + 0.75, 2.15, front + 0.03)
    tray(x, z - 1.7, width)
  }
  cage(-3.2, false)
  cage(CAGE.x, true)

  // Storage: a row of disk shelves, wall to wall but for the main aisle.
  for (let x = -5.1; x < 6.4; x += 0.62) if (x < -0.6 || x > 1.2) cabinet(x, -12.1, 0, 'disks')
  tray(-3, -12.1, 4.4); tray(3.8, -12.1, 4.8)
  kit.box(-5.48, 1.75, -12.1, 0.16, 0.3, 0.6, dark)
  board(0.56, 0.24, 'STORAGE', '#e8f4fb', '#1d5d85', -5.566, 1.9, -12.1, -Math.PI / 2)

  // The hot aisle: two rows back to back, closed over, with a door at each end.
  const hot = { south: -14, north: -17, x0: -4.6, x1: 5 }
  const middle = (hot.south + hot.north) / 2
  for (let x = hot.x0 + 0.31; x < hot.x1 + 0.31; x += 0.62) {
    cabinet(x, hot.south - 0.45, 0, 'thin')
    cabinet(x, hot.north + 0.45, Math.PI, 'thin')
  }
  const width = Math.ceil((hot.x1 - hot.x0) / 0.62) * 0.62, centre = hot.x0 + width / 2, gap = hot.south - hot.north - 1.8
  for (const x of [hot.x0, hot.x0 + width]) {
    for (const s of [-1, 1]) kit.box(x, 0, middle + s * (gap / 2 + 0.01), 0.08, 2.4, 0.06, steel, { surface: 'metal' })
    kit.box(x, 2.35, middle, 0.08, 0.1, gap + 0.08, steel, { surface: 'metal' })
    slidingDoor(scene, x, middle, gap - 0.04, () => true)
  }
  for (const x of [hot.x0, hot.x0 + width]) kit.box(x, 2.45, middle, 0.06, 0.32, gap + 0.24, 0x52616f, { surface: 'satin' })
  for (let x = hot.x0 + 0.2; x < hot.x0 + width; x += 1.2) kit.box(x, 2.2, middle, 0.05, 0.04, gap + 0.1, steel, { surface: 'metal' })
  pane(centre, 2.23, middle, width, 0.015, gap + 0.1)
  for (let x = hot.x0 + 0.3; x < hot.x0 + width; x += 0.6) kit.box(x, 0.001, middle, 0.56, 0.003, gap - 0.1, 0xd9925a)
  board(0.9, 0.24, 'HOT AISLE', '#8a3b1c', '#ffeeda', hot.x0 - 0.046, 2.61, middle, -Math.PI / 2)

  // The row being built: bare frames, marked places, and what the installers left.
  for (let x = -5; x < 6; x += 0.62) if (x < -0.6 || x > 1.2) {
    for (const s of [-1, 1]) {
      kit.box(x, 0.001, -19 + s * 0.45, 0.56, 0.003, 0.035, 0xd9b21f)
      kit.box(x + s * 0.26, 0.002, -19, 0.035, 0.003, 0.9, 0xd9b21f)
    }
  }
  for (const x of [-4.38, -3.76, 3.82]) cabinet(x, -19, 0, 'bare', steel)
  const still: THREE.Object3D[] = []
  const stage = stageOf(scene)
  stage.prop('cable reel', small.cableReel(), [-2, 0, -19], 0, { mass: 4, name: 'the cable reel' })
  stage.prop('second cable reel', small.cableReel(0x3c6f9c, 0xc9b432), [-1.55, 0, -18.7], 0, { mass: 4, name: 'the cable reel' })
  for (const [i, [x, y, z]] of [[2.2, 0, -19.1], [2.62, 0, -18.95], [2.35, 0.24, -19.08]].entries()) stage.prop(`box of rails ${i + 1}`, small.parcel(['RAILS'], 0.36, 0.24, 0.3), [x, y, z], rng() * 0.2, { mass: 4, name: 'the box of rails' })
  props.put(scene, small.hardHat(), 3.82, 2.2, -19, 0.6)
  stage.prop('coiled lead', small.coiledLead(), [2.35, 0.48, -19.08], 0, { mass: 0.3, name: 'the coiled lead' })
  flatten(scene, still)

  // Left out by the day's work: a server lift, a tool cart and the floor cleaner.
  const tyre = 0x1b1f23, red = 0xa8362c, blueSteel = 0x2b5f8f
  const wheels = (x: number, z: number, w: number, d: number) => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.box(x + sx * w, 0, z + sz * d, 0.06, 0.1, 0.1, tyre) }
  // Server lift: a wheeled foot, two masts, a platform part way up and the winch.
  wheels(-3.2, -17.6, 0.36, 0.42)
  kit.box(-3.2, 0.1, -17.6, 0.8, 0.08, 0.95, blueSteel, { surface: 'metal' })
  for (const x of [-3.5, -2.9]) kit.box(x, 0.18, -17.95, 0.07, 1.6, 0.09, steel, { surface: 'metal' })
  kit.box(-3.2, 1.76, -17.95, 0.67, 0.07, 0.11, steel, { surface: 'metal' })
  kit.box(-3.2, 0.86, -17.6, 0.62, 0.04, 0.66, dark, { surface: 'metal' })
  kit.box(-3.2, 0.7, -17.92, 0.56, 0.198, 0.05, blueSteel, { surface: 'metal' })
  kit.box(-2.853, 1.05, -17.95, 0.03, 0.03, 0.22, steel, { surface: 'metal' })
  kit.box(-2.853, 0.96, -17.85, 0.04, 0.11, 0.04, tyre)
  // Tool cart: drawers, a rubber top and a push handle.
  wheels(2.6, -17.5, 0.36, 0.2)
  kit.box(2.6, 0.1, -17.5, 0.84, 0.72, 0.48, red, { surface: 'satin' })
  kit.box(2.6, 0.82, -17.5, 0.86, 0.04, 0.5, tyre)
  for (let i = 0; i < 4; i++) kit.box(2.6, 0.24 + i * 0.15, -17.255, 0.62, 0.025, 0.02, steel, { surface: 'metal' })
  for (const z of [-17.68, -17.32]) kit.box(3.08, 0.74, z, 0.12, 0.03, 0.03, steel, { surface: 'metal' })
  kit.box(3.14, 0.74, -17.5, 0.03, 0.03, 0.4, tyre)
  own('cart tools', () => {
    for (const [x, c] of [[2.35, 0xf2c230], [2.62, blueSteel], [2.85, steel]] as const) kit.box(x, 0.86, -17.52, 0.16, 0.05, 0.1, c, { surface: 'satin' })
  })
  // Floor cleaner: tank, deck with its brush, and a tall handle.
  wheels(-4.6, -17.5, 0.2, 0.22)
  kit.box(-4.6, 0.06, -17.5, 0.5, 0.12, 0.7, tyre)
  kit.box(-4.6, 0.18, -17.62, 0.46, 0.52, 0.42, 0xd5dce2, { surface: 'satin' })
  kit.box(-4.6, 0.7, -17.62, 0.48, 0.06, 0.44, 0x1c6a63, { surface: 'satin' })
  for (const x of [-4.76, -4.44]) kit.box(x, 0.18, -17.22, 0.03, 0.82, 0.03, steel, { surface: 'metal' })
  kit.box(-4.6, 1, -17.22, 0.4, 0.04, 0.04, tyre)
  stops.push([-3.2, -17.7, 0.82, 1], [2.75, -17.5, 1.1, 0.52], [-4.6, -17.5, 0.52, 0.72])

  // The service corridor: bare walls, pipes and the way to the power room.
  for (let x = -9.4; x < -7.1; x += 0.6) for (let z = -13; z < -5.8; z += 0.6) kit.box(x + 0.3, -0.05, z + 0.3, 0.588, 0.05, 0.588, 0x8b939b, { jitter: 0.05, surface: 'satin' })
  wall(-9.4, -9.4, 0.14, 7.2)
  wall(-8.2, -5.8, 2.4, 0.14)
  kit.box(-8.2, 3.6, -9.4, 2.5, 0.1, 7.3, 0x5d6975)
  for (const [x, c] of [[-9.26, 0x9c4a37], [-9.13, 0x3c6f9c]] as const) {
    kit.box(x, 2.9, -9.4, 0.08, 0.08, 7.1, c, { surface: 'satin' })
    for (let z = -12.4; z < -6; z += 1.6) kit.box((x - 9.33) / 2, 2.92, z, Math.abs(x + 9.33), 0.04, 0.05, steel, { surface: 'metal' })
  }
  slidingDoor(scene, -7, CORRIDOR.z, CORRIDOR.width, () => true)
  kit.box(-6.9, 2.45, CORRIDOR.z, 0.05, 0.34, 1.44, dark, { surface: 'metal' })
  board(1.36, 0.3, 'SERVICE · POWER ROOM', '#1d5d85', '#f2f9ff', -6.868, 2.62, CORRIDOR.z, Math.PI / 2)

  // The power room: its floor, walls and battery cabinets.
  for (let x = -13; x < -7.1; x += 0.6) for (let z = -21; z < -13.1; z += 0.6) kit.box(x + 0.3, -0.052, z + 0.3, 0.588, 0.05, 0.588, 0x767f86, { jitter: 0.05, surface: 'satin' })
  wall(-13, -17, 0.14, 8)
  wall(-10, NORTH, 6, 0.14)
  wall(-11.2, -13, 3.6, 0.14)
  wall(-8.2, -13, 0.01, 0.14)
  kit.box(-10, 3.6, -17, 6.1, 0.1, 8.1, 0x5d6975)
  stops.push(...machines(scene, -12.93, -7.07, NORTH + 0.07, -13.07))
  for (const z of [-19, -15]) tray(-10, z, 5.9)

  // Beyond the old north end: long rows running away from the door, then other customers' cages.
  kit = new Kit()
  blinking = false
  for (let x = -13; x < 13.9; x += 1.2) for (let z = FAR; z < NORTH - 0.1; z += 1.2) kit.box(x + 0.6, -0.05, z + 0.6, 1.188, 0.05, 1.188, 0x939da6, { jitter: 0.04, surface: 'satin' })
  for (const x of [-0.95, 1.35]) kit.box(x, 0.002, (FAR + NORTH) / 2, 0.06, 0.003, NORTH - FAR, blue, { surface: 'satin' })
  const rows: [number, number][] = [[-2, 1], [-4.5, -1], [-6.5, 1], [-9.5, -1], [-11.5, 1], [2.6, -1], [5.1, 1], [7.1, -1], [10.1, 1], [12.1, -1]]
  rows.forEach(([x, face], r) => {
    for (let z = -23.4; z > -36.6; z -= 0.62) cabinet(x, z, (face * Math.PI) / 2, r % 3 === 2 ? 'mixed' : 'thin', r % 4 === 1 ? 0x59646f : dark)
    board(0.7, 0.24, `ROW ${String.fromCharCode(67 + r)}`, '#e8f4fb', '#1d5d85', x, 2.55, -22.9)
    kit.box(x, 2.67, -22.9, 0.02, 0.93, 0.02, steel, { surface: 'metal' })
    for (const s of [-0.17, 0.17]) kit.box(x + s, 2.72, -30, 0.025, 0.06, 13.6, steel, { surface: 'metal' })
    for (let k = 0; k < 3; k++) kit.box(x - 0.09 + k * 0.09, 2.735, -30, 0.05, 0.035, 13.6, [blue, 0xf2c230, 0xdfe5ea][k], { surface: 'satin' })
    for (const z of [-24, -28, -32, -36]) {
      kit.box(x, 2.76, z, 0.38, 0.025, 0.03, steel, { surface: 'metal' })
      kit.box(x, 2.78, z, 0.02, 0.82, 0.02, steel, { surface: 'metal' })
    }
  })
  for (const [x, name] of [[-9.6, 'HARBOUR BANK'], [-3.9, 'NORTHGATE CLINIC'], [4.5, 'PELL FREIGHT'], [10.2, 'CITY ARCHIVE']] as const) cage(x, false, -39.6, name)
  kit.box(-13, 0, (FAR + NORTH) / 2, 0.14, 3.6, NORTH - FAR, 0xe9eef2)
  kit.box(14, 0, (FAR + NORTH) / 2, 0.14, 3.6, NORTH - FAR, 0xe9eef2)
  kit.box(0.5, 0, FAR, 27.14, 3.6, 0.14, 0xe9eef2)
  kit.box(11, 0, NORTH, 6, 3.6, 0.14, 0xe9eef2)
  kit.box(0.5, 3.6, (FAR + NORTH) / 2, 27.14, 0.1, NORTH - FAR, 0x5d6975)
  for (let z = NORTH - 3; z > FAR + 1; z -= 3.6) kit.box(0.5, 3.4, z, 27, 0.2, 0.22, 0xc3ccd4)
  // Columns down the far floor, and the same slate base to the walls as the front hall.
  for (const x of [-12.9, -8, -3.3, 3.9, 8.6, 13.9]) for (let z = -29; z > -42; z -= 9) kit.box(x, 0, z, 0.26, 3.6, 0.26, 0xc3ccd4, { surface: 'satin' })
  for (const x of [-13, 14]) kit.box(x, 0, (FAR + NORTH) / 2, 0.17, 1.05, NORTH - FAR, 0x52616f, { surface: 'satin' })
  kit.box(0.5, 0, FAR, 27.14, 1.05, 0.17, 0x52616f, { surface: 'satin' })
  for (const x of [-10.5, -5.5, 0.2, 6.1, 11.1]) for (let z = -24; z > FAR + 2; z -= 5) kit.box(x, 3.56, z, 0.22, 0.04, 2.2, STRIP, { surface: 'glow', power: 1.4 })
  kit.build(scene, false)
  kit = main
  for (const [x, z] of [[0.2, -28], [-7, -40], [8, -40]]) {
    const light = new THREE.PointLight(0xe4f2ff, 30, 17, 1.4)
    light.position.set(x, 3.1, z)
    scene.add(light)
  }
  // The far wall's cooling runs the width of the floor.
  const units: THREE.Object3D[] = []
  for (const x of [-11, -7, -3.4, 3.8, 8, 12]) {
    const unit = props.put(scene, props.coolingUnit(props.m.white, '18.0°C'), x, 0, FAR + 0.45)
    units.push(unit.group)
    stops.push([x, FAR + 0.45, 0.86, 0.6])
  }
  flatten(scene, units)
  const list = [...patches.values()]
  const make = (patch: Patch, seed: number) => {
    const d: Draw = { kit: new Kit(), group: new THREE.Group(), rng: random(seed), company: undefined as never, lights: [], leds: [] }
    for (const cabinet of patch.cabinets) cabinet(d)
    d.kit.build(d.group, false)
    // Nothing of it stops the walker or hides a spot: the cabinet behind does that.
    d.group.traverse((o) => { o.userData.seeThrough = true })
    scene.add(d.group)
    d.group.updateMatrixWorld(true)
    return d.group
  }
  moving.push(() => {
    // One patch a frame at most, so walking up to a row never stalls.
    let made = false
    list.forEach((p, i) => {
      const close = p.box.distanceToPoint(camera.position) < NEAR
      if (close && !p.group && !made) { p.group = make(p, 101 + i); made = true }
      if (p.group) p.group.visible = close
    })
  })
  return moving
}
