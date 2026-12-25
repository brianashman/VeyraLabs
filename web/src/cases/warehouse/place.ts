import { bundle } from '../../places/lead'
import { wire } from '../../places/wired'
import { keyboardBody, monitorBody, towerBody } from '../../night/gear'
import { workstation } from '../../stage/typing'
import { stageOf } from '../../stage/stage'
import { createHeldLead, PLUG } from './held-lead'
import * as THREE from 'three'
import type { Scape } from '../../places/sound'
import { own, Kit, panel } from '../../night/kit'
import { painted, screenMaterial, sign } from '../../night/textures'
import { paintScreen, screenPicture } from '../../screens/picture'
import { accessPoint, barcodeScanner, cableTester, coatStand, filingCabinet, floorLamp, labelPrinter, noticeBoard, officeChair, palletShelving, receptionDesk, wallClock } from '../props'
import { conveyor, deskPhone, loadingDoor, networkCabinet, ups } from '../equipment'
import * as small from '../smallprops'
import { createHands } from '../../places/hands'
import type { Deed } from '../../places/sound'
import { inHand, upsItems } from './upsItems'
import { cast, createPerson, type Pose } from '../../places/people'
import { interfaceTable } from './cli'
import { inPort, linked, looped, storm, portUp, reaches, vlanOf, type Site } from '../../site/model'
import { bench, devices, isBench, type DeviceId, type Wired } from './site'
import { read, readable, type ReadId } from './story'
import { createPacker, type Errand } from './packer'
import { BENCH, createBay, type BayView, type Tracer } from './bay'
import { corners } from '../dressing'
import { plug as jack } from '../dataprops'
import { createHidden, hiddenSpot } from './hidden'
import { DOCK, dockLight, pallet, rollCage, wrap, yard } from './dock'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { cityWindow } from '../../places/cityWindow'
import { contactShadows, sunThrough } from '../../places/look'
import type { Mood } from '../../places/finish'
import type { Who } from '../../site/morning'

const PORTS = Array.from({ length: 12 }, (_, i) => i + 1)
const MONO = '"JetBrains Mono Variable", ui-monospace, monospace'
const green = 0x3f7a72, concrete = 0x8b8c86, wall = 0xc9c6bb, blue = 0x2f5f8a, orange = 0xc9691f, steel = 0x8b9197, dark = 0x4a5259, wood = 0xa07c52, card = 0xa47c50
const leadColor = { blue: 0x2a6fd6, yellow: 0xd9b21f, red: 0xc23b32 }

export const start = { x: 0.8, z: 8.2, yaw: 0.12 }

// The work floor: the conveyor's motor and rollers, people talking, a phone in the office.
export const sound: Scape = {
  floor: (x, z) => x > -2 && x < 3.5 && z < -0.5 ? 'metal' : 'tile',
  beds: [{ at: [1.2, 1, -4.4], kind: 'fan', level: 0.12 }],
  loops: [{ at: null, sound: 'createWarehouseAmbience' }],
  events: [{ at: [2.2, 1.6, 0.25], sound: 'voices', every: [5, 14] },
    { at: [6.75, 1.6, 4.45], sound: 'voices', every: [6, 17] }, { at: [-4.9, 1.2, -2.9], sound: 'typing', every: [5, 15] },
    { at: [-4.6, 0.9, -3], sound: 'phone', every: [40, 100] }],
}

export type Spot = { name: string; at: [number, number, number]; box: [number, number, number]; moves?: boolean } & (
  { kind: 'read'; id: ReadId } | { kind: 'jack'; device: DeviceId } | { kind: 'panel'; n: number } | { kind: 'person'; who: Who } | { kind: 'tracer' } | { kind: 'setup'; device: DeviceId } | { kind: 'port'; port: number } | { kind: 'console' } | { kind: 'spare' } | { kind: 'hand'; id: string } | { kind: 'box' })

/** The people at work, and the ground each takes up. */
/** Priya at the dispatch desk: chair, keyboard and hands from the desk's south edge. */
const dispatch = workstation([-5.05, -3.2], 0.8, Math.PI)

const staff: { who: keyof typeof cast; id: Who; at: [number, number]; turn: number; pose: Pose; seat?: number }[] = [
  { who: 'priyaNair', id: 'priya', at: dispatch.person, turn: Math.PI, pose: 'type', seat: 0.53 },
  { who: 'vicDoyle', id: 'vic', at: [2.2, 0.25], turn: -0.5, pose: 'write' },
  { who: 'danaCole', id: 'dana', at: [6.75, 4.45], turn: Math.PI, pose: 'scan' },
  { who: 'driver', id: 'rui', at: [4.95, -4.4], turn: 0, pose: 'note', seat: 0.53 },
]

/** The switch and the patch panel: port n of the switch and socket n of the panel, on the cabinet's face. */
const CAB = { x: 0.75, z: -4.78, pitch: 0.11, panelY: 1.86, switchY: 1.34 }
const portX = (n: number) => CAB.x + (n - 6.5) * CAB.pitch
/** Where the spare lead hangs, beside the cabinet. */
const SPARE = CAB.x - CAB.pitch * 6 - 0.06

/** Where each thing that can be read lies, and the sheet drawn on it. */
const sheets: Record<ReadId, { at: [number, number, number]; w: number; h: number; turn?: number; flat?: boolean; lean?: number; size: number; box?: [number, number, number] }> = {
  sticky: { at: [-4.5, 0.803, -3.38], w: 0.2, h: 0.17, flat: true, size: 68 },
  system: { at: [-5.05, 1.2, -3.762], w: 0.62, h: 0.36, size: 33 },
  order: { at: [-4.15, 0.806, -3.45], w: 0.3, h: 0.22, flat: true, size: 34 },
  changes: { at: [3.42, 1.55, -2.6], w: 0.8, h: 0.6, turn: -Math.PI / 2, size: 36 },
  portmap: { at: [-0.42, 1.6, -4.915], w: 0.58, h: 0.46, size: 40 },
  colours: { at: [-1.92, 1.55, -2.7], w: 0.6, h: 0.46, turn: Math.PI / 2, size: 52 },
  reel: { at: [-1.62, 1.19, -1.2], w: 0.26, h: 0.18, turn: Math.PI / 2, size: 52 },
  label: { at: [6.05, 1.003, 3.79], w: 0.36, h: 0.27, flat: true, size: 56, box: [0.55, 0.4, 0.6] },
  accesspoint: { at: [-0.04, 2.18, 3.732], w: 0.28, h: 0.13, size: 130, box: [0.46, 0.3, 0.24] },
  handheld: { at: [-5.6, 1.11, 0.22], w: 0.3, h: 0.21, lean: -0.5, size: 68, box: [0.36, 0.26, 0.24] },
  phone: { at: [5.55, 1.235, -2.2], w: 0.14, h: 0.26, lean: -0.35, size: 62, box: [0.2, 0.3, 0.14] },
  driver: { at: [6.6, 1.215, -2.2], w: 0.36, h: 0.27, lean: -0.5, size: 44 },
}

/** The wall socket each device's fixed cable ends in, where the tracer can be clipped on. */
const jacks: Partial<Record<DeviceId, { at: [number, number, number]; turn: number }>> = {
  server: { at: [-1.93, 0.75, -4.2], turn: Math.PI / 2 },
  router: { at: [-1.93, 1.45, -4.2], turn: Math.PI / 2 },
  office: { at: [-6.93, 0.95, -3.4], turn: Math.PI / 2 },
  scanners: { at: [0, 1.25, 3.682], turn: 0 },
  printer: { at: [6.9, 0.72, 4.02], turn: 0 },
  camera: { at: [-6.93, 1.3, 4.25], turn: Math.PI / 2 },
  guest: { at: [8.93, 1.1, -2.5], turn: -Math.PI / 2 },
}

/** A wall along x or z. */
function run(kit: Kit, x1: number, z1: number, x2: number, z2: number, h = 3.6) {
  const x = (x1 + x2) / 2, z = (z1 + z2) / 2, w = Math.abs(x2 - x1) || 0.14, d = Math.abs(z2 - z1) || 0.14
  kit.box(x, 0, z, w + 0.001, 1.1, d + 0.001, 0x4d6470, { surface: 'satin' })
  kit.box(x, 1.1, z, w, h - 1.1, d, wall)
}

function table(kit: Kit, x: number, z: number, w: number, d: number, h: number, top = wood) {
  kit.box(x, h - 0.05, z, w, 0.05, d, top, { surface: 'satin', jitter: 0.05 })
  for (const u of [-w / 2 + 0.05, w / 2 - 0.05]) for (const v of [-d / 2 + 0.05, d / 2 - 0.05]) kit.box(x + u, 0, z + v, 0.06, h - 0.05, 0.06, dark, { surface: 'satin' })
}

/** A run of pallet racking along x, loaded with cartons. */
function racking(kit: Kit, x1: number, x2: number, z: number) {
  for (let x = x1; x <= x2 + 0.01; x += (x2 - x1) / 2) for (const v of [-0.4, 0.4]) kit.box(x, 0, z + v, 0.09, 2.9, 0.09, blue, { surface: 'metal' })
  for (const y of [0.12, 1.15, 2.18]) {
    for (const v of [-0.4, 0.4]) kit.box((x1 + x2) / 2, y, z + v, x2 - x1, 0.1, 0.06, orange, { surface: 'satin' })
    kit.box((x1 + x2) / 2, y + 0.08, z, x2 - x1, 0.03, 0.82, 0x6f747a, { surface: 'metal' })
    for (let i = 0, x = x1 + 0.4; x < x2 - 0.2; i++, x += 0.68) {
      const h = 0.45 + ((i * 7 + Math.round(y * 3) + Math.round(z)) % 4) * 0.12
      kit.box(x, y + 0.11, z, 0.56, h, 0.66, card, { jitter: 0.22 })
      kit.box(x, y + 0.11 + h, z, 0.1, 0.004, 0.665, 0xc2a878)
      kit.box(x + 0.1, y + 0.2, z + 0.334, 0.2, 0.12, 0.004, 0xe6e2d4)
    }
    // A location plate on the beam under each bay.
    for (const u of [0.25, 0.75]) for (const v of [-0.433, 0.433]) kit.box(x1 + (x2 - x1) * u, y + 0.015, z + v, 0.3, 0.07, 0.005, 0xf1f0ea, { surface: 'satin' })
  }
  // Yellow guards round the feet, and the braces that tie each end frame together.
  for (let x = x1; x <= x2 + 0.01; x += (x2 - x1) / 2) for (const v of [-0.4, 0.4]) {
    kit.box(x, 0, z + v, 0.16, 0.3, 0.16, 0xd9a21f, { surface: 'satin', shape: 'soft' })
    for (const y of [0.3, 0.18]) kit.box(x, y - 0.12, z + v, 0.165, 0.03, 0.165, 0x1b1f23)
  }
  for (const x of [x1, x2]) for (let i = 0; i < 4; i++) {
    kit.box(x, 0.35 + i * 0.66, z, 0.035, 0.035, 0.8, blue, { surface: 'metal' })
    kit.box(x, 0.35 + i * 0.66 + 0.33 - 0.015, z, 0.03, 0.03, 1.02, blue, { surface: 'metal', tilt: (i % 2 ? 1 : -1) * 0.69 })
  }
}

/** What makes each room a place somebody works in. Everything on the floor stands against a wall. */
function dress(kit: Kit, wraps: THREE.Matrix4[]) {
  // Dispatch office: a week planner, box files on shelves, a bin and a mug.
  kit.box(-4.6, 1.35, -4.915, 1.7, 0.95, 0.03, 0xf2f1ea, { surface: 'satin' })
  for (let i = 1; i < 6; i++) kit.box(-5.45 + i * 0.283, 1.35, -4.895, 0.012, 0.95, 0.004, steel)
  for (let i = 1; i < 4; i++) kit.box(-4.6, 1.35 + i * 0.237, -4.895, 1.7, 0.012, 0.004, steel)
  for (let i = 0; i < 11; i++) kit.box(-5.3 + (i % 5) * 0.283 + (i % 3) * 0.04, 1.45 + Math.floor(i / 4) * 0.237, -4.89, 0.17, 0.09, 0.006, [0xd9b21f, 0x2a6fd6, 0xc23b32, 0x4f8a52][(i * 3) % 4], { surface: 'satin' })
  for (const y of [1.45, 1.95]) {
    kit.box(-2.22, y, -2.3, 0.3, 0.035, 1.7, wood, { surface: 'satin' })
    for (let i = 0; i < 9; i++) kit.box(-2.22, y + 0.035, -3 + i * 0.16, 0.26, 0.3 + (i % 3) * 0.02, 0.11, [blue, 0x8e3b30, green, dark][(i + Math.round(y)) % 4], { jitter: 0.2, roll: i === 8 ? 0.2 : 0 })
  }
  kit.box(-3.6, 0, -4.6, 0.3, 0.38, 0.3, 0x4a5258, { surface: 'metal' })

  // Comms room: a cable tray from the cabinet to the walls, conduit down to the sockets, a battery backup.
  kit.box(0.75, 2.55, -4.87, 5.3, 0.07, 0.16, steel, { surface: 'metal' })
  kit.box(0.75, 2.14, -4.9, 0.14, 0.41, 0.07, steel, { surface: 'metal' })
  for (let i = 0; i < 4; i++) kit.box(0.75, 2.62 + i * 0.012, -4.84 - i * 0.025, 5.2, 0.018, 0.018, [0x2a6fd6, 0x30353a, 0x2a6fd6, 0xd9b21f][i])
  for (const y of [0.75, 1.45]) kit.box(-1.945, y + 0.06, -4.2, 0.02, 2.6 - y - 0.06, 0.04, 0xd8d6cc, { surface: 'satin' })
  // A plinth for the battery backup.
  kit.box(0.4, 0, -4.52, 0.5, 0.36, 0.74, 0x4f5860, { surface: 'satin' })

  // Reception: a water cooler, a plant, a rack of leaflets and a doormat.
  kit.box(8.55, 0, -4.55, 0.36, 1, 0.36, 0xe4e6e8, { surface: 'satin' })
  kit.box(8.55, 1, -4.55, 0.26, 0.4, 0.26, 0x8fc3e0, { surface: 'satin' })
  kit.box(3.85, 0, -1.1, 0.36, 0.4, 0.36, 0x8a5a3a)
  for (let i = 0; i < 30; i++) kit.box(3.85 + Math.cos(i * 2.4) * 0.17, 0.42 + i * 0.032, -1.1 + Math.sin(i * 2.4) * 0.17, 0.24, 0.015, 0.09, 0x4f8a52, { turn: -i * 2.4, roll: 0.3, jitter: 0.25 })
  for (let i = 0; i < 9; i++) kit.box(3.585, 1.2 + Math.floor(i / 3) * 0.3, -3.1 + (i % 3) * 0.24, 0.03, 0.26, 0.19, [blue, orange, green][i % 3], { jitter: 0.2 })
  kit.box(6, 0.002, -0.95, 1.1, 0.008, 0.6, 0x3b332c)

  // The floor: wrapped pallets, a pallet truck, a roll cage, bollards by the doors and an extinguisher.
  for (const [x, z, high] of [[8.3, 7.9, 4], [6.9, 8.3, 3], [8.3, 6.4, 3], [-4.2, 8.4, 3], [-2.9, 8.45, 4]]) pallet(kit, wraps, x, z, high, z > 8.35 && x < 0 ? Math.PI : 0)
  for (const u of [-0.4, 0.4]) kit.box(5.2 + u, 0, 8.4, 0.1, 0.06, 0.44, 0x14161a)
  kit.box(5.2, 0.05, 8.4, 1, 0.1, 0.5, 0xc23b32, { surface: 'satin' })
  kit.box(4.65, 0.05, 8.4, 0.08, 1.05, 0.08, 0xc23b32, { surface: 'satin', roll: 0.25 })
  rollCage(kit.at(8.48, 0, 0.6, -Math.PI / 2))
  rollCage(kit.at(-6.45, 0, 8.45, Math.PI / 2))
    kit.box(1.75, 0.5, -0.36, 0.16, 0.5, 0.14, 0xc23b32, { surface: 'satin' })
}

/** The second packing bench: where its three new devices stand, for the job that wires them in. */
const newBench: Partial<Record<DeviceId, [number, number, number]>> = { bprinter: [5.75, 1.08, 1.2], bscan: [6.4, 1.12, 1.15], bcam: [7.05, 1.1, 1.2] }

function secondBench(kit: Kit) {
  table(kit, 6.4, 1.2, 1.9, 0.7, 1, 0x8b6b45)
  own('label printer 2', () => {
    labelPrinter(kit.at(5.75, 1, 1.2))
  })
  own('access point', () => {
    accessPoint(kit.at(6.4, 1, 1.15), 'off')
  })
  own('bench camera', () => {
    kit.box(7.05, 1, 1.2, 0.14, 0.02, 0.14, dark, { surface: 'satin' })
    kit.box(7.05, 1.02, 1.2, 0.03, 0.08, 0.03, steel, { surface: 'metal' })
    kit.box(7.05, 1.1, 1.2, 0.18, 0.11, 0.13, 0xe4e6e8, { surface: 'satin' })
    kit.box(7.05, 1.125, 1.275, 0.06, 0.06, 0.02, 0x0b0d10, { surface: 'metal' })
  })
}

export type Built = { bay: (view: BayView) => void; trace: (tracer: Tracer) => void; lift: () => [number, number, number]; jack: (id: DeviceId) => { at: [number, number, number]; turn: number }; box: (plugged: boolean) => void; drop: () => void; use: (id: string) => { next?: Site; why?: string }; spots: Spot[]; active: (spot: Spot) => boolean; tick: (now: number) => void; refresh: (net: Site, traced: DeviceId[], held?: DeviceId, spareInHand?: boolean, stayed?: number) => void; tug: (id: DeviceId) => void; mood: Mood; finish: (renderer: THREE.WebGLRenderer, solid: THREE.Object3D[]) => void }

/** `search` is the security room's visit: the same building, with the box hidden in it and nothing else to use. */
export function build(scene: THREE.Scene, body: { camera: THREE.Camera; play: (deed: Deed, at: [number, number, number]) => void }, search = false): Built {
  const kit = new Kit()
  const hidden = search ? createHidden(scene, kit) : undefined
  // Concrete floor in big slabs, with painted walkway lines and a hatched bay.
  for (let x = -6; x < 9; x += 2) for (let z = -4; z < 9; z += 2) kit.box(x, -0.05, z, 1.985, 0.05, 1.985, concrete, { jitter: 0.07 })
  for (const x of [-0.9, 3.6]) kit.box(x, 0.001, 4.3, 0.09, 0.004, 9, 0xd9b21f, { surface: 'satin' })
  for (let i = 0; i < 9; i++) kit.box(-6.2, 0.002, 0.9 + i * 0.8, 1.1, 0.004, 0.14, 0xd9b21f, { turn: 0.6 })

  run(kit, -7, -5, 9, -5); run(kit, -7, 9, 9, 9); run(kit, 9, -5, 9, 9)
  // The west wall leaves door one open to the yard, with wall again over the lintel.
  run(kit, -7, -5, -7, DOCK.z - DOCK.half); run(kit, -7, DOCK.z + DOCK.half, -7, 9)
  kit.box(-7, DOCK.high, DOCK.z, 0.14, 3.6 - DOCK.high, DOCK.half * 2, wall)
  yard(kit)
  // Three rooms along the back: dispatch office, comms room, reception. Doors 1.4 wide, headed at 2.3.
  run(kit, -7, -0.5, -5.2, -0.5); run(kit, -3.8, -0.5, 0.05, -0.5); run(kit, 1.45, -0.5, 5.3, -0.5); run(kit, 6.7, -0.5, 9, -0.5)
  for (const x of [-4.5, 0.75, 6]) kit.box(x, 2.3, -0.5, 1.4, 1.3, 0.14, wall)
  run(kit, -2, -5, -2, -0.5); run(kit, 3.5, -5, 3.5, -0.5)

  // Daylight behind the other loading door.
  kit.box(-6.92, 0, 2.3, 0.02, 2.2, 2.3, 0xdcecf7, { surface: 'glow', power: 0.85 })
  racking(kit, -4.8, -2, 2.6); racking(kit, -4.8, -2, 5.6)

  // The pillar with the scanners' access point, and the camera between the doors.
  kit.box(0, 0, 3.5, 0.34, 3.6, 0.34, 0x9b9e99)
  for (let i = 0; i < 4; i++) kit.box(0, 0.05 + i * 0.22, 3.5, 0.36, 0.11, 0.36, i % 2 ? dark : 0xd9b21f, { surface: 'satin' })
  kit.box(0, 2.08, 3.7, 0.4, 0.2, 0.05, 0xe4e6e8, { surface: 'satin' })
  for (const u of [-0.17, 0.17]) kit.box(u, 2.28, 3.7, 0.025, 0.2, 0.025, 0x1b1e21)
  kit.box(-6.82, 2.55, 4.25, 0.22, 0.14, 0.18, 0xe4e6e8, { surface: 'satin' })
  kit.box(-6.7, 2.57, 4.25, 0.04, 0.1, 0.1, 0x0b0d10, { surface: 'metal' })

  // Charging table for the handhelds by the first door.
  table(kit, -5.6, 0.25, 0.9, 0.55, 1)
  own('handheld base', () => {
    kit.box(-5.6, 0.98, 0.2, 0.24, 0.028, 0.18, 0x1d2126, { surface: 'metal' })
  })
  for (const u of [-0.32, 0.32]) own(`scanner ${u}`, () => barcodeScanner(kit.at(-5.6 + u, 1, 0.25)))

  // Packing bench: the label printer, a scale, a tape gun and parcels waiting for labels.
  table(kit, 6.6, 3.6, 1.9, 0.85, 1, 0x8b6b45)
  own('label printer', () => {
    labelPrinter(kit.at(6.05, 1, 3.45))
  })
  own('scale', () => {
    kit.box(7.1, 1, 3.5, 0.4, 0.07, 0.34, steel, { surface: 'metal' })
  })
  stageOf(scene).thing('tape gun', { rel: { rest: [6.55, 1, 3.75], yaw: 0.4 }, mass: 0.5, name: 'the tape gun' }, (k) => k.box(0, 0, 0, 0.2, 0.09, 0.07, 0xc23b32, { surface: 'satin' }))
  // Parcels waiting for labels, stacked by the bench: each stands on the one below it.
  const stage0 = stageOf(scene)
  for (let i = 0; i < 9; i++) {
    const draw = (k: Kit) => k.box(0, 0, 0, 0.4, 0.34, 0.44, card, { jitter: 0.2 })
    const rel = i < 4 ? { floor: [8.1 + (i % 2) * 0.42, 2 + i * 0.5] as [number, number], yaw: (i % 3) * 0.08 } : { on: `parcel ${i - 3}`, yaw: (i % 3) * 0.08, margin: -0.04 }
    stage0.thing(`parcel ${i + 1}`, { rel, mass: 3, friction: 0.8, name: 'the parcel' }, draw)
  }
  stage0.support('packing bench', kit, 6.6, 1, 3.6, 1.9, 0.85)
  stage0.thing('parcel on the bench', { rel: { on: 'packing bench', at: [0.7, 0.15] }, mass: 1.5, name: 'the parcel' }, (k) => k.box(0, 0, 0, 0.3, 0.2, 0.26, card, { jitter: 0.2 }))

  // Dispatch office: a desk with the stock screen, the work order in a tray, a PC underneath.
  table(kit, -4.8, -3.6, 1.9, 0.8, 0.8)
  own('stock screen', () => {
    monitorBody(kit.at(-5.05, 0.8, -3.785), 0.65, 0.39, 0.19)
  })
  const [kx, , kz] = dispatch.keyboard
  ;(scene.userData.keyboards ??= []).push({ at: dispatch.keyboard, yaw: 0 })
  own('dispatch keyboard', () => {
    keyboardBody(kit.at(kx, 0.8, kz), { w: 0.42, shell: 0x4a525c, keys: 0xd5dbe2 })
  })
  own('order tray', () => {
    kit.box(-4.15, 0.8, -3.45, 0.36, 0.004, 0.28, 0x3a3f44, { surface: 'metal' })
  })
  towerBody(kit.at(-5.55, 0, -3.7), 0x4f5860)
  const deskLeads = new THREE.Group()
  scene.add(deskLeads)
  wire(deskLeads, kit.at(-4.8, 0, -3.6), { screens: [[-0.25, -0.185]], top: 0.8, back: -0.44, tower: [-0.75, -0.1], pc: false })
  bundle(deskLeads)
  for (let i = 0; i < 3; i++) filingCabinet(kit.at(-6.62, 0, -1.3 - i * 0.55, Math.PI / 2))
  const seat = (kit: Kit, x: number, z: number, color: number) => { kit.box(x, 0, z, 0.4, 0.035, 0.4, steel, { surface: 'metal' }); kit.box(x, 0.035, z, 0.07, 0.415, 0.07, steel, { surface: 'metal' }); kit.box(x, 0.45, z, 0.46, 0.08, 0.46, color, { surface: 'satin' }); kit.box(x, 0.53, z - 0.22, 0.46, 0.5, 0.05, color, { surface: 'satin' }) }
  const stage = stageOf(scene)
  // Someone is sitting on this one, and on the second seat by reception, so neither is there to be shoved about.
  stage.thing('dispatch chair', { rel: { fixed: [dispatch.chair[0], 0, dispatch.chair[1]], yaw: Math.PI }, kind: 'static' }, (k) => officeChair(k))
  coatStand(kit.at(-2.45, 0, -0.95, Math.PI))

  // Comms room: the open wall cabinet, the server and router, the console laptop, shelves.
  const half = CAB.pitch * 6 + 0.12
  kit.box(CAB.x, 1.1, -4.9, half * 2, 1, 0.07, 0x1b1f23, { surface: 'satin' })
  for (const y of [1.08, 2.1]) kit.box(CAB.x, y, -4.83, half * 2 + 0.06, 0.04, 0.22, 0x3a4046, { surface: 'metal' })
  for (const s of [-half, half]) kit.box(CAB.x + s, 1.08, -4.83, 0.04, 1.06, 0.22, 0x3a4046, { surface: 'metal' })
  for (const y of [CAB.panelY, CAB.switchY]) kit.box(CAB.x, y - 0.075, -4.84, CAB.pitch * 12 + 0.08, 0.15, 0.06, y === CAB.panelY ? 0x2a2f34 : 0x50575e, { surface: 'metal' })
  for (let n = 1; n <= 12; n++) {
    kit.box(portX(n), CAB.switchY - 0.025, CAB.z - 0.025, 0.066, 0.05, 0.01, 0x08090a)
    kit.box(portX(n), CAB.panelY - 0.025, CAB.z - 0.025, 0.066, 0.05, 0.01, 0x08090a)
  }
  kit.box(-0.42, 1.32, -4.93, 0.68, 0.56, 0.02, 0x3a4046, { surface: 'metal' })
  kit.box(-1.55, 0, -4.4, 0.5, 0.7, 0.75, 0x59636d, { surface: 'satin' })
  for (let i = 0; i < 4; i++) kit.box(-1.29, 0.2 + i * 0.1, -4.4, 0.008, 0.05, 0.5, 0x39424a, { surface: 'metal' })
  kit.box(-1.295, 0.62, -4.15, 0.006, 0.02, 0.02, 0x5dd68a, { surface: 'glow', power: 2 })
  kit.box(-1.7, 1.2, -4.4, 0.45, 0.04, 0.6, steel, { surface: 'metal' })
  kit.box(-1.65, 1.24, -4.4, 0.24, 0.07, 0.36, 0x14161a, { surface: 'satin' })
  for (let i = 0; i < 4; i++) kit.box(-1.525, 1.27, -4.5 + i * 0.06, 0.006, 0.012, 0.012, 0x5dd68a, { surface: 'glow', power: 2 })
  table(kit, 2.55, -4.45, 1.1, 0.65, 0.95)
  own('console laptop', () => {
    kit.box(2.6, 0.95, -4.4, 0.62, 0.025, 0.4, 0x6d7378, { surface: 'metal' })
    kit.box(2.6, 0.96, -4.62, 0.66, 0.44, 0.02, 0x6d7378, { surface: 'metal' })
    for (let row = 0; row < 4; row++) for (let key = 0; key < 12; key++) kit.box(2.36 + key * 0.044, 0.975, -4.46 + row * 0.045, 0.034, 0.006, 0.033, 0x23262a)
  })
  for (const y of [0.45, 1.05]) kit.box(-1.72, y, -1.2, 0.4, 0.04, 1, steel, { surface: 'metal' })
  for (const z of [-1.68, -0.72]) kit.box(-1.55, 0, z, 0.04, 1.5, 0.04, dark, { surface: 'metal' })
  kit.box(-1.75, 1.09, -1.2, 0.24, 0.22, 0.36, card, { jitter: 0.1 })
  for (let i = 0; i < 3; i++) kit.box(-1.75, 0.49, -1.55 + i * 0.35, 0.28, 0.2, 0.28, [0x2a6fd6, 0xc23b32, 0x2a6fd6][i], { surface: 'satin' })

  // Reception: a counter, the driver's things on it, a bench, the guest access point, windows.
  receptionDesk(kit.at(6.1, 0, -2.4), 2)
  for (let i = 0; i < 3; i++) stage.thing(`reception seat ${i + 1}`, i === 1 ? { rel: { fixed: [4.95, 0, -4.4] }, kind: 'static' } : { rel: { floor: [4.2 + i * 0.75, -4.4] }, mass: 6, friction: 0.5, name: 'the seat' }, (k) => seat(k, 0, 0, 0x3f7a72))
  accessPoint(kit.at(8.9, 1.8, -2.5, -Math.PI / 2))
  floorLamp(kit.at(8.55, 0, -1.15))
  own('cable tester', () => {
    cableTester(kit.at(3.0, 0.95, -4.35, -0.35))
  })
  palletShelving(kit.at(8.45, 0, 5, -Math.PI / 2))
  wallClock(kit.at(-1.2, 1.9, -0.41), 7, 40)
  const notices = noticeBoard(kit.at(3.15, 1.2, -0.414))
  for (const x of [5, 7.4]) {
    const out = cityWindow(1.5, 1.1, true)
    out.position.set(x, 1.85, -4.905)
    scene.add(out)
    for (const u of [-0.77, 0, 0.77]) kit.box(x + u, 1.27, -4.9, 0.05, 1.16, 0.04, 0xf4f1e8, { surface: 'satin' })
  }

  const wraps: THREE.Matrix4[] = []
  dress(kit, wraps)
  wrap(scene, wraps)
  const signal = dockLight(scene, kit, -6.72, 7.95)
  secondBench(kit)

  // The morning comes in high up: windows along the south wall between its steel columns, and roof lights.
  for (const x of [-5.2, -1.2, 2.8, 6.8]) {
    kit.box(x, 0, 8.885, 0.2, 3.42, 0.09, 0x50575e, { surface: 'metal' })
    kit.box(x, 0, 8.82, 0.3, 0.35, 0.05, 0xd9a21f, { surface: 'satin' })
  }
  for (const x of [-3.2, 0.8, 4.8]) {
    kit.box(x, 2.45, 8.92, 2.4, 0.8, 0.012, 0xdff0ff, { surface: 'glow', power: 1.05 })
    for (const u of [-1.2, -0.4, 0.4, 1.2]) kit.box(x + u, 2.42, 8.9, 0.05, 0.86, 0.03, 0xf4f1e8, { surface: 'satin' })
    for (const y of [2.42, 3.25]) kit.box(x, y, 8.9, 2.45, 0.05, 0.04, 0xf4f1e8, { surface: 'satin' })
  }
  for (const z of [2.9, 6.1]) for (const x of [-3.6, 0.4, 4.4]) {
    kit.box(x, 3.592, z, 2.6, 0.012, 0.9, 0xe8f3ff, { surface: 'glow', power: 1.1 })
    for (const u of [-0.45, 0.45]) kit.box(x + u, 3.58, z, 0.05, 0.02, 0.92, 0x8d918f, { surface: 'metal' })
  }
  // Where the forklift's tyres have polished the floor black on its way to the belt.
  for (const v of [-0.42, 0.42]) kit.box(0.6, 0.0005, 7.55 + v, 4.6, 0.001, 0.13, 0x6e6f6a)
  corners(scene, 3.6, -7, -4.93, 9, -4.93, 0.4)
  corners(scene, 3.6, 9, 8.93, -7, 8.93, 0.4)
  corners(scene, 3.6, 8.93, -0.43, 8.93, 8.93, 0.4)
  corners(scene, 3.6, -6.93, 4.9, -6.93, -0.43, 0.4)

  // Ceiling with beams, and strip lights.
  kit.box(1, 3.6, 2, 16.2, 0.1, 14.2, 0x8d918f)
  for (const z of [1.2, 4.6, 7.6]) kit.box(1, 3.42, z, 16, 0.18, 0.16, 0x50575e, { surface: 'metal' })
  for (const [x, z, color, power] of [[-3.4, 4.1, 0xeaf2ff, 26], [2.4, 2.2, 0xfff0d8, 22], [6.4, 5.4, 0xfff0d8, 22], [0, 7.6, 0xeaf2ff, 18],
    [-4.5, -2.6, 0xffe3bd, 14], [0.7, -2.4, 0xdde9ff, 11], [6.2, -2.6, 0xffe3bd, 14]]) {
    const y = z < -0.5 ? 3.3 : 3.35
    kit.box(x, y, z, 1.3, 0.06, 0.24, 0xf7fbff, { surface: 'glow', power: 1.3 })
    kit.box(x, y + 0.06, z, 0.05, 3.6 - y - 0.06, 0.05, dark)
    const light = new THREE.PointLight(color, power * 0.25, 8, 1.6)
    light.position.set(x, y - 0.25, z)
    scene.add(light)
  }
  // Four high bays that cast real shadows, with dim floor between them.
  for (const [x, z, color, power] of [[-3.4, 4.1, 0xffd9a0, 46], [2.4, 2.2, 0xffd9a0, 40], [6.4, 5.4, 0xffd9a0, 36], [0.7, -2.4, 0xffcf8a, 26]]) {
    const light = new THREE.SpotLight(color, power, 8, 0.95, 0.7, 1.6)
    light.position.set(x, 3.3, z)
    light.target.position.set(x, 0, z + 0.05)
    light.castShadow = true
    light.shadow.mapSize.set(1024, 1024)
    light.shadow.bias = -0.0008
    light.shadow.normalBias = 0.02
    light.shadow.radius = 4
    scene.add(light, light.target)
  }
  scene.add(new THREE.HemisphereLight(0x9ab4e0, 0x4a3a2c, 0.24))
  // Lamps where people work: the dispatch desk, the reception counter, and cold light on the network cabinet.
  for (const [x, y, z, color, power, reach] of [[-4.6, 1.35, -3.2, 0xffa850, 3.5, 3], [6.1, 1.7, -2.2, 0xffb060, 4, 3.2], [0.75, 2.5, -4.1, 0x8fc0ff, 5, 3], [3.0, 1.6, -4.1, 0xffa850, 3, 2.6], [-6.2, 2.4, 6.2, 0xffa040, 2.5, 4]]) {
    const light = new THREE.PointLight(color, power, reach, 1.6)
    light.position.set(x, y, z)
    scene.add(light)
  }
  // Low morning sun through the high windows, in long patches across the floor.
  for (const x of [-3.2, 0.8, 4.8]) sunThrough(scene, [x, 2.85, 8.9], [0.45, 0.5, 0.72], { facing: 'z', w: 2.4, h: 0.8, power: 7 })
  // Low morning sun on the yard, which spills in through the open door.
  const sun = new THREE.SpotLight(0xffc178, 4.5, 0, 0.3, 0.3, 0)
  sun.position.set(-15, 4.6, DOCK.z + 2.6)
  sun.target.position.set(-6, 0.3, DOCK.z)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.02
  scene.add(sun, sun.target)

  // What two of the sockets are fixed to, and the box behind the switch's rocker.
  kit.box(6.9, 0.6, 4.0, 0.3, 0.398, 0.025, steel, { surface: 'metal' })
  kit.box(CAB.x + CAB.pitch * 6 + 0.24, CAB.switchY - 0.09, -4.89, 0.12, 0.18, 0.09, 0x3a4046, { surface: 'metal' })
  // The sockets the tracer clips to.
  const wired = devices.filter((d) => jacks[d.id])
  for (const d of wired) {
    const j = kit.at(...jacks[d.id]!.at, jacks[d.id]!.turn)
    j.box(0, -0.06, 0, 0.11, 0.12, 0.025, 0xf1f0ea, { surface: 'satin' })
    j.box(0, -0.02, 0.014, 0.045, 0.035, 0.006, 0x08090a)
  }
  kit.build(scene, false)

  const place = (w: number, h: number, material: THREE.Material, at: [number, number, number], turn = 0) => panel(scene, w, h, material, new THREE.Vector3(...at), turn)
  for (const [text, x, width] of [['DISPATCH OFFICE', -4.5, 1.3], ['COMMS', 0.75, 0.8], ['RECEPTION', 6, 1]] as const) {
    place(width, 0.22, screenMaterial(sign(text, '#26363f', '#f4f1e8', 640, 130, 66), 0.9), [x, 2.5, -0.42])
  }
  place(3, 0.44, screenMaterial(sign('KESTREL FREIGHT · LOADING BAY', '#26363f', '#f4f1e8', 1360, 200, 82), 0.9), [3.2, 3.02, -0.42])
  place(1.5, 0.32, screenMaterial(sign('VISITOR Wi-Fi: KESTREL-GUEST', '#e9e6da', '#26363f', 768, 160, 52), 0.85), [3.58, 2.25, -2.6], Math.PI / 2)
  place(1.6, 0.3, screenMaterial(sign('PLEASE SIGN THE VISITOR BOOK', '#e9e6da', '#26363f', 768, 144, 46), 0.85), [6.2, 2.7, -4.926])
  place(1.7, 0.2, screenMaterial(sign('DISPATCH: WEEK 52', '#26363f', '#f4f1e8', 640, 76, 46), 0.9), [-4.6, 2.45, -4.926])
  place(1.6, 0.24, screenMaterial(sign('NOTHING ON THE FLOOR', '#d9b21f', '#1b1f23', 768, 116, 56), 0.85), [8.926, 2.2, 0.8], -Math.PI / 2)
  place(1.2, 0.3, screenMaterial(sign('PACKING', '#c9691f', '#fff7ea', 512, 128, 74), 0.9), [8.926, 2.2, 3.6], -Math.PI / 2)

  for (const [i, text] of ['EARLY SHIFT 06:00', 'FIRE POINT: DOOR 2', 'TEA FUND: PAY UP'].entries()) {
    place(notices[i].w * 0.95, notices[i].h * 0.4, screenMaterial(sign(text, i === 1 ? '#e6d29a' : '#dfdacd', '#1b2430', 384, 162, 44), 0.8), notices[i].at.toArray())
  }

  place(1.3, 0.26, screenMaterial(sign('PACKING BENCH 2', '#2f5f8a', '#f4f1e8', 640, 128, 62), 0.9), [8.926, 1.75, 1.2], -Math.PI / 2)

  // Sheets and screens that say something, repainted when the network changes.
  let net: Site | undefined
  const redraws = (Object.keys(sheets) as ReadId[]).map((id) => {
    const s = sheets[id]
    const width = id === 'system' ? 768 : 512, height = Math.round((width * s.h) / s.w)
    const drawn = painted(width, height, (g) => {
      if (!net || !readable(id, net)) return void (g.fillStyle = '#d8d6cc', g.fillRect(0, 0, width, height))
      const r = read(id, net)
      if (id === 'system') return paintScreen(g, width, height, { system: 'windows', name: 'Dispatch office', tiles: ['#2f7f73', '#8a6a2c', '#46628a'], panes: [
        { title: 'Orders', at: [58, 3, 40, 60], table: [['Order', 'Lines'], ['4418', '12'], ['4419', '3'], ['4420', '7'], ['4421', '18']] },
        { title: r.title, at: [2, 10, 74, 86], lines: r.lines.map((line, i) => i ? line : [line, 'dim']), size: 52 },
      ] })
      g.fillStyle = r.paper ?? '#eeece0'
      g.fillRect(0, 0, width, height)
      g.fillStyle = '#1c211f'
      g.textBaseline = 'top'
      r.lines.forEach((line, i) => {
        g.font = `${i ? 500 : 700} ${s.size}px "Source Sans 3 Variable", sans-serif`
        g.fillText(line, 20, 16 + i * s.size * 1.3, width - 36)
      })
    })
    const mesh = place(s.w, s.h, screenMaterial(drawn.texture, 0.82), s.at, s.turn)
    if (s.flat) mesh.rotation.set(-Math.PI / 2, 0, 0)
    if (s.lean) mesh.rotation.x = s.lean
    // The two hand-held things have a body round their screen.
    if (id === 'phone' || id === 'handheld') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(s.w + (id === 'phone' ? 0.016 : 0.035), s.h + (id === 'phone' ? 0.04 : 0.07), 0.014), new THREE.MeshStandardMaterial({ color: id === 'phone' ? 0x1b1e22 : 0xd9a52e, roughness: 0.5 }))
      body.rotation.x = mesh.rotation.x
      body.position.copy(mesh.position).add(new THREE.Vector3(0, 0, -0.011).applyEuler(body.rotation))
      scene.add(body)
    }
    return drawn.paint
  })

  // Numbers on the cabinet: switch ports below, panel sockets above with some labels faded.
  let traced: DeviceId[] = []
  const strip = (y: number, draw: (g: CanvasRenderingContext2D, n: number, x: number) => void) => {
    const drawn = painted(1056, 56, (g) => {
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      for (let n = 1; n <= 12; n++) draw(g, n, (n - 0.5) * 88)
    })
    place(CAB.pitch * 12, 0.07, new THREE.MeshBasicMaterial({ map: drawn.texture, transparent: true }), [CAB.x, y, CAB.z - 0.026])
    return drawn.paint
  }
  const faded = new Set([3, 4, 5, 6])
  const switchNumbers = strip(CAB.switchY - 0.085, (g, n, x) => { g.fillStyle = '#eef2f4'; g.font = `700 38px ${MONO}`; g.fillText(String(n), x, 30) })
  const panelNumbers = strip(CAB.panelY + 0.065, (g, n, x) => {
    const d = net && (Object.values(net.devices) as Wired[]).find((v) => v.panel === n)
    if (!d) return
    const known = !faded.has(n) || traced.includes(d.id)
    g.fillStyle = traced.includes(d.id) ? '#7fd0ff' : known ? '#eef2f4' : '#6d747a'
    g.font = `700 34px ${MONO}`
    g.fillText(known ? `A${n}` : '??', x, 30)
  })
  for (const [text, y] of [['PATCH PANEL', 2.03], ['SWITCH', 1.17]] as const) place(0.34, 0.07, screenMaterial(sign(text, '#1b1f23', '#aab4bc', 320, 64, 40), 1), [CAB.x, y, CAB.z - 0.085])
  place(0.16, 0.05, screenMaterial(sign('spare yellow', '#e9e6da', '#333', 256, 80, 38), 0.8), [-1.515, 1.07, -1.2], Math.PI / 2)

  // The console laptop's screen.
  const laptop = screenPicture(() => ({
    system: 'linux', name: 'Switch console', tiles: ['#6ea2f5', '#252b3a'],
    panes: [{ title: 'sw-bay', at: [2, 0, 96, 100], terminal: true, tabs: ['console', '~'], lines: [['sw-bay# show interfaces status', 'said'], ...(net ? interfaceTable(net).slice(1) : [])] }],
  }), 1024, 660)
  place(0.62, 0.4, screenMaterial(laptop.texture, 1), [2.6, 1.18, -4.607])

  // The bay camera's and access points' lights, port lights, tracer lights.
  const lamp = (w: number, h: number, at: [number, number, number]) => {
    const material = new THREE.MeshBasicMaterial({ color: 0x223028, fog: false })
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.012), material)
    mesh.position.set(...at)
    scene.add(mesh)
    return material
  }
  const portLamps = PORTS.map((n) => lamp(0.018, 0.012, [portX(n), CAB.switchY + 0.05, CAB.z - 0.026]))
  const traceLamps = new Map(devices.map((d) => [d.id, lamp(0.03, 0.014, [portX(d.panel), CAB.panelY - 0.055, CAB.z - 0.026])]))
  const apLamp = lamp(0.025, 0.025, [0.13, 2.14, 3.735])

  // Patch leads: a plug at each end and a hanging curve between.
  const leads = new THREE.Group()
  scene.add(leads)
  /** The plug in each port, and its cord, so that a tug on one end can be seen at the other. */
  const ends = new Map<DeviceId, { plug: THREE.Group; cord: THREE.Mesh; curve: THREE.CubicBezierCurve3 }>()
  let tugged: { id: DeviceId; for: number } | undefined
  const paints = new Map<number, THREE.MeshStandardMaterial>()
  const paint = (color: number) => paints.get(color) ?? paints.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.55 })).get(color)!
  const cordOf = (curve: THREE.CubicBezierCurve3) => new THREE.TubeGeometry(curve, 30, 0.009, 7)
  const drawLeads = (held?: DeviceId, stayed?: number) => {
    for (const [, end] of ends) end.cord.geometry.dispose()
    ends.clear()
    leads.clear()
    let inHand = false
    for (const d of Object.values(net!.devices) as Wired[]) {
      // The lead in the hand is drawn by itself, as it moves.
      if (d.id === held) {
        inHand = true
        // Held by its panel end, it hangs from the port it is still in.
        const anchor: [number, number, number] = stayed ? [portX(stayed), CAB.switchY, CAB.z + 0.04] : [portX(d.panel), CAB.panelY, CAB.z + 0.04]
        heldLead.take(d.id, anchor, leadColor[d.lead])
        continue
      }
      // A new device's lead stays in its panel socket until it is first taken.
      const out = !net!.cables[d.id]
      const from = new THREE.Vector3(portX(d.panel), CAB.panelY, CAB.z - 0.01)
      // A lead that is out hangs from its panel socket.
      const to = out ? new THREE.Vector3(portX(d.panel), 1.56, CAB.z + 0.05) : new THREE.Vector3(portX(net!.cables[d.id]), CAB.switchY, CAB.z - 0.01)
      const bow = 0.07 + d.panel * 0.014
      // Each end is a plug in its socket, and the cord leaves the back of its boot.
      const [a, b] = [from, to].map((at) => {
        const plug = new THREE.Group()
        const [, , long] = jack(plug, 0, 0, 0, paint(leadColor[d.lead]), PLUG)
        plug.position.set(at.x, at.y, at.z - 0.012)
        leads.add(plug)
        return { plug, out: new THREE.Vector3(at.x, at.y, at.z - 0.012 + long) }
      })
      const curve = new THREE.CubicBezierCurve3(a.out, a.out.clone().add(new THREE.Vector3(0, -0.12, bow)), b.out.clone().add(new THREE.Vector3(0, out ? 0.05 : 0.14, bow)), b.out)
      const cord = new THREE.Mesh(cordOf(curve), paint(leadColor[d.lead]))
      leads.add(cord)
      if (!out) ends.set(d.id, { plug: b.plug, cord, curve })
    }
    if (!inHand) heldLead.take(undefined)
  }
  const heldLead = createHeldLead(scene, body.camera)

  // A spare lead: coiled on its hook beside the cabinet, or with its ends wherever somebody has put them.
  const green_ = new THREE.MeshStandardMaterial({ color: 0x3f9a5c, roughness: 0.55 })
  const coil = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.014, 8, 28), green_)
  coil.position.set(SPARE, CAB.switchY + 0.1, CAB.z - 0.04)
  const loose = new THREE.Group()
  scene.add(coil, loose)
  const drawSpare = (ends: number[], inHand: boolean) => {
    for (const child of [...loose.children] as THREE.Mesh[]) { child.geometry.dispose(); loose.remove(child) }
    coil.visible = !ends.length && !inHand
    if (!ends.length) return
    const at = (n: number) => new THREE.Vector3(portX(n), CAB.switchY, CAB.z - 0.01)
    const from = at(ends[0]), to = ends[1] ? at(ends[1]) : new THREE.Vector3(SPARE, CAB.switchY - 0.35, CAB.z + 0.05)
    loose.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CubicBezierCurve3(from, from.clone().add(new THREE.Vector3(0, -0.34, 0.16)), to.clone().add(new THREE.Vector3(0, -0.34, 0.16)), to), 30, 0.01, 7), green_))
    for (const end of [from, to]) {
      const plug = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.038, 0.035), green_)
      plug.position.copy(end)
      loose.add(plug)
    }
  }

  // The machines, which show what the site says.
  const stand = <T extends { group: THREE.Group }>(made: T, x: number, y: number, z: number, turn = 0) => {
    made.group.userData.object ??= `prop at ${x} ${z}`
    made.group.position.set(x, y, z)
    made.group.rotation.y = turn
    scene.add(made.group)
    return made
  }
  const doors = [2.3, 6.2].map((z) => stand(loadingDoor(), -6.78, 0, z, Math.PI / 2))
  for (const d of doors) d.setOpen('door', 0.45)
  const belt = stand(conveyor('straight'), -5.6, 0, 6.6)
  const cabinet = stand(networkCabinet(['COMMS CABINET', 'SW + PSU', 'ON UPS', '']), 3.1, 0, -1.3, -Math.PI / 2)
  const backup = stand(ups(), 0.4, 0.36, -4.52)
  stand(small.mug(0x3a5f8a), -4.45, 0.8, -3.75, 0.6)
  stand(deskPhone('EXT 204'), -4.05, 0.8, -3.75, -0.3)
  // The switch's own power rocker, on the side of the wall cabinet.
  const rockerX = CAB.x + CAB.pitch * 6 + 0.24
  const rocker = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.06), new THREE.MeshStandardMaterial({ color: 0x2a3038 }))
  rocker.position.set(rockerX, CAB.switchY, CAB.z - 0.04)
  const rockerLamp = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.012), new THREE.MeshBasicMaterial({ color: 0x5dd68a }))
  rockerLamp.position.set(rockerX, CAB.switchY, CAB.z - 0.006)
  scene.add(rocker, rockerLamp)

  const hands = createHands(scene, body.camera, body.play, upsItems(scene, {
    ups: [0.4, 0.38, -4.275], rocker: [rockerX, CAB.switchY, CAB.z], server: [-1.63, 1.28, -4.4], shelf: [-1.72, 1.18, -1.54], tray: [0.95, 0, -4.55],
    setFlap: (v) => backup.setOpen('door', v),
  }), inHand)
  const bay = createBay(scene, body.camera)
  const people = staff.map((s) => {
    const person = createPerson(cast[s.who], { pose: s.pose, seat: s.seat })
    const placed = stand(person, s.at[0], 0, s.at[1], s.turn)
    if (s.who === 'priyaNair') person.typeOn(dispatch.hands)
    return placed
  })
  const dana = staff.findIndex((s) => s.id === 'dana'), packer = createPacker(people[dana])
  let errand: Errand = 'bench', left = false, lastCall = false, since = 0
  // Seen from anywhere on the floor: amber while the driver's last minutes run, red as the lorry goes.
  const warning = new THREE.PointLight(0xffa21f, 0, 14, 1.2)
  warning.position.set(1, 3.1, 3.4)
  scene.add(warning)
  // What stops the walker: unseen blocks where a person or a machine stands. Dana moves about, so has none.
  const solids = [...staff.filter((s) => s.id !== 'dana').map((s) => [s.at[0], s.at[1], 0.4, 0.4]), [3, 7.6, 1.1, 1.5], [-5.6, 6.6, 1.85, 0.75], [DOCK.x + 0.1, DOCK.z, 0.2, DOCK.half * 2], [3.1, -1.3, 0.64, 0.74]]
  const blocks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), solids.length)
  solids.forEach(([x, z, w, d], i) => blocks.setMatrixAt(i, new THREE.Matrix4().makeScale(w, 1, d).setPosition(x, 0.5, z)))
  blocks.visible = false
  blocks.userData.seeThrough = true
  blocks.computeBoundingSphere()
  scene.add(blocks)
  let last = 0

  const spots: Spot[] = [
    ...hands.spots.map(({ id, at, box }): Spot => ({ kind: 'hand', id, name: '', at, box })),
    ...(Object.keys(sheets) as ReadId[]).map((id): Spot => {
      const s = sheets[id]
      const side = s.turn && Math.abs(Math.abs(s.turn) - Math.PI / 2) < 0.01
      const box: [number, number, number] = s.box ?? (s.flat ? [s.w + 0.04, 0.09, s.h + 0.04] : side ? [0.08, s.h + 0.04, s.w + 0.04] : [s.w + 0.02, s.h + 0.02, 0.08])
      return { kind: 'read', id, name: '', at: s.at, box }
    }),
    ...wired.map((d): Spot => ({ kind: 'jack', device: d.id, name: '', at: jacks[d.id]!.at, box: [0.16, 0.18, 0.16] })),
    ...PORTS.map((n): Spot => ({ kind: 'panel', n, name: '', at: [portX(n), CAB.panelY, CAB.z], box: [CAB.pitch - 0.004, 0.13, 0.1] })),
    ...staff.map((s): Spot => ({ kind: 'person', who: s.id, name: '', at: [s.at[0], s.seat ? 1.05 : 1.3, s.at[1]], box: [0.6, 0.9, 0.6] })),
    { kind: 'person', who: 'efua', name: '', at: [3, 1.45, 7.75], box: [0.95, 1.1, 1.3] },
    { kind: 'tracer', name: '', at: [BENCH[0] + 0.05, BENCH[1] + 0.03, BENCH[2]], box: [0.3, 0.14, 0.22] },
    ...bench.map((id): Spot => ({ kind: 'setup', device: id, name: '', at: newBench[id]!, box: [0.3, 0.3, 0.3] })),
    ...PORTS.map((n): Spot => ({ kind: 'port', port: n, name: `Switch port ${n}`, at: [portX(n), CAB.switchY, CAB.z], box: [CAB.pitch - 0.004, 0.13, 0.1] })),
    { kind: 'console', name: 'Laptop on the switch console', at: [2.6, 1.18, -4.6], box: [0.66, 0.44, 0.1] },
    { kind: 'spare', name: 'The spare lead on its hook', at: [SPARE, CAB.switchY + 0.1, CAB.z - 0.02], box: [0.16, 0.3, 0.1] },
  ]

  if (hidden) spots.push({ kind: 'box', name: 'the small box', ...hiddenSpot })

  const spot = spots.find((s) => s.kind === 'person' && s.who === 'dana')!
  spot.moves = true

  const flood: boolean[] = []

  // A panel socket can be used when it has a lead, and the tracer’s probe whenever it is in the hand.
  let morning = false, probing = false
  const panelLive = (n: number) => {
    const d = (Object.values(net!.devices) as Wired[]).find((v) => v.panel === n)
    // Every socket with a lead can be used: to take it, or to tug it and see which port moves.
    return probing || !!d
  }

  const mood: Mood = { bloom: { strength: 0.3, radius: 0.4, threshold: 1.0 }, shade: 1.3, vignette: 0.25, exposure: 1.3 }

  return {
    spots,
    mood,
    finish(renderer: THREE.WebGLRenderer, solid: THREE.Object3D[]) {
      const maker = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment()
      scene.environment = maker.fromScene(room, 0.04).texture
      scene.environmentIntensity = 0.1
      room.dispose()
      maker.dispose()
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = THREE.PCFShadowMap
      renderer.shadowMap.autoUpdate = false
      renderer.shadowMap.needsUpdate = true
      for (const o of solid) if (o.visible) o.castShadow = o.receiveShadow = !((o as THREE.Mesh).material instanceof THREE.MeshBasicMaterial)
      contactShadows(scene, solid.filter((o) => o.visible), { area: [-7, -5, 9, 9], y: 0.008, dark: 0.5 }, 48)
    },
    bay: (view) => {
      morning = view.morning
      // Vic is on the phone from a van that morning, and only then is the driver waiting.
      staff.forEach((s, i) => { people[i].group.visible = s.id === 'vic' ? !morning : s.id === 'rui' ? morning : true })
      bay.show(view)
      // Once it has come, the door stays up, so a lorry that has gone leaves an empty yard to look at.
      // Door one comes down behind the lorry, and takes the morning sun off the floor with it.
      doors[1].setOpen('door', view.left ? 0 : view.arrived ? 1 : 0.7)
      sun.intensity = view.left ? 0.6 : 9
      signal(view.arrived && !view.left)
      if (left !== view.left) since = 0
      left = view.left
      lastCall = view.lastCall && !view.left
      errand = !view.morning ? 'bench' : view.fetching ? 'you' : view.unlabelled >= 8 && !view.labels ? 'heap' : 'bench'
    },
    trace: (tracer) => { probing = tracer.inHand; bay.trace(tracer) },
    lift: bay.lift,
    jack: (id) => jacks[id]!,
    box: (plugged) => hidden?.set(plugged),
    use: hands.use,
    drop: () => heldLead.take(undefined),
    active: (spot) => hidden ? spot.kind === 'box' && !hidden.covered() : !net || spot.kind === 'box' ? false : spot.kind === 'read' ? readable(spot.id, net) : spot.kind === 'setup' ? isBench(net) : spot.kind === 'panel' ? panelLive(spot.n) : spot.kind === 'person' ? (spot.who === 'vic' ? !morning : morning || (spot.who !== 'rui' && spot.who !== 'efua')) : spot.kind === 'hand' ? !!net.power && hands.active(spot.id) : true,
    tick: (now) => {
      const dt = Math.min(0.05, (now - last) / 1000 || 0)
      last = now
      for (const machine of [belt, cabinet, backup, ...doors]) machine.tick(dt)
      for (const person of people) person.update(dt)
      hidden?.tick(now)
      heldLead.tick(dt)
      const end = tugged && ends.get(tugged.id)
      if (tugged && end) {
        tugged.for += dt
        // Three short jerks, dying away. Up as well as out, or it could not be seen from straight in front.
        const pull = tugged.for < 0.9 ? 0.05 * Math.abs(Math.sin(tugged.for * 10.5)) * (1 - tugged.for / 0.9) : 0
        const more = pull - (end.plug.userData.pull ?? 0)
        end.plug.position.y += more
        end.plug.position.z += more
        end.curve.v3.y += more
        end.curve.v3.z += more
        end.plug.userData.pull = pull
        end.cord.geometry.dispose()
        end.cord.geometry = cordOf(end.curve)
        if (tugged.for >= 0.9) tugged = undefined
      }
      packer(dt, errand, body.camera.position)
      const at = people[dana].group.position
      spot.at[0] = at.x
      spot.at[2] = at.z
      since += dt
      warning.color.set(left ? 0xff3b2e : 0xffa21f)
      warning.intensity = (lastCall || (left && since < 12)) && since % 1.2 < 0.7 ? 14 : 0
      bay.tick(dt)
      // In a storm every light on the switch flickers together, far faster than traffic ever does.
      if (flood.some(Boolean)) {
        const lit = Math.floor(now / 70) % 2
        portLamps.forEach((m, i) => { if (flood[i]) m.color.set(lit ? 0xffd23c : 0x3a2c08) })
      }
      hands.tick(dt)
    },
    tug: (id) => { tugged = { id, for: 0 } },
    refresh: (next, found, held, spareInHand = false, stayed) => {
      drawSpare(next.spare ?? [], spareInHand)
      net = next
      traced = found
      for (const paint of redraws) paint()
      laptop.paint()
      switchNumbers()
      panelNumbers()
      drawLeads(held, stayed)
      const power = next.power, on = power ? power.switchOn : true
      belt.setState(!on ? 'off' : reaches(next, 'printer', 'server') ? 'ok' : 'warning')
      for (const d of doors) d.setState(!on ? 'off' : vlanOf(next, 'camera') === 30 && linked(next, 'camera') ? 'ok' : 'warning')
      cabinet.setState(!on ? 'off' : reaches(next, 'office', 'server') ? 'ok' : 'noNetwork')
      backup.setState(!power ? 'ok' : power.ups === 'off' ? 'off' : power.battery === 'worn' ? 'worn' : 'ok')
      if (power) hands.set(next)
      backup.setPart('battery', power?.battery === 'out' ? 'gone' : 'in')
      rockerLamp.material.color.set(on ? 0x5dd68a : 0x20262b)
      for (const n of PORTS) {
        const d = inPort(next, n)
        const spare = next.spare?.length === 2 && next.spare.includes(n)
        const blocked = next.switch!.running.stp && looped(next) && n === Math.max(...next.spare!)
        flood[n - 1] = storm(next) !== undefined && on && portUp(next, n) && !!(d || spare)
        portLamps[n - 1].color.set(!on || !(d || spare) || d && d.id === held ? 0x20262b : blocked ? 0xe09a30 : next.switch!.tripped.includes(n) ? 0xe0453a : portUp(next, n) && (next.switch!.running.ports[n - 1].mode === 'trunk' || next.switch!.running.vlans[next.switch!.running.ports[n - 1].vlan]) ? 0x5dd68a : 0xe09a30)
      }
      for (const [id, material] of traceLamps) material.color.set(found.includes(id) ? 0x59c2ff : 0x20262b)
      apLamp.color.set(linked(next, 'scanners') && held !== 'scanners' ? 0x5dd68a : 0x223028)
    },
  }
}
