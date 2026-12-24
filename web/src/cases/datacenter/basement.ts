/**
 * The Rocky Linux room: an older company data center in a basement. A stair lobby with the door, a workshop with a
 * bench of spare parts, the main room with two rows of mixed cabinets and a tape library, and a caged corner.
 * Low ceiling, warm light, raised floor. Deliberately nothing like the hosting hall.
 */
import * as THREE from 'three'
import { stageOf } from '../../stage/stage'
import { Kit, panel, random } from '../../night/kit'
import { painted, screenMaterial, sign } from '../../night/textures'
import * as props from '../dataprops'
import { badgeReader, securityCamera, slidingDoor } from '../fittings'
import * as small from '../smallprops'
import { FONT, green, INK, jobFront, jobRecess, off, shownBy, STATE } from './front'
import { rockyJobs, type Shown } from './jobs'
import { paint } from './lowpoly'
import type { Spot } from './place'

import type { Scape } from '../../places/sound'

export const start = { x: 6.9, z: 6.3, yaw: Math.PI / 2 }

// A low hum, with old drives chattering here and there.
export const sound: Scape = {
  floor: () => 'tile',
  beds: [{ at: [-3, 1, -2], kind: 'fan', level: 0.3 }, { at: [2, 1, -2], kind: 'fan', level: 0.22 }, { at: [0, 2.6, 3], kind: 'fan', level: 0.12 }],
  events: [{ at: [-3, 1, -2], sound: 'tick', every: [0.15, 1.4] }, { at: [2, 1.1, -1], sound: 'tick', every: [0.4, 3] }],
}

const HEIGHT = 2.7
const block = 0xb6a78e, dado = 0x6d5f4c, steel = 0x6f6a61, dark = 0x2a2723, beige = 0xc9bc9c

export function build(scene: THREE.Scene) {
  const kit = new Kit(), rng = random(11)
  const flat = (w: number, h: number, material: THREE.Material, x: number, y: number, z: number, turn = 0) => panel(scene, w, h, material, new THREE.Vector3(x, y, z), turn)
  const board = (w: number, h: number, text: string, back: string, ink: string, x: number, y: number, z: number, turn = 0) =>
    flat(w, h, screenMaterial(sign(text, back, ink, Math.round(w * 600), Math.round(h * 600), Math.round(h * 300)), 0.9), x, y, z, turn)
  const stops: [number, number, number, number][] = []
  /** A low-poly piece: a mesh of its own, never part of the boxes. */
  const piece = (geometry: THREE.BufferGeometry, color: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geometry, paint(color))
    mesh.position.set(x, y, z)
    mesh.rotation.set(rx, ry, rz)
    scene.add(mesh)
    return mesh
  }
  const tube = (top: number, bottom: number, h: number, sides = 8) => new THREE.CylinderGeometry(top, bottom, h, sides)

  // A raised floor of worn tiles, a few of them vented.
  for (let x = -6; x < 7.9; x += 0.6) for (let z = -4.5; z < 8.9; z += 0.6) {
    kit.box(x + 0.3, -0.05, z + 0.3, 0.585, 0.05, 0.585, 0x8d8575, { jitter: 0.07, surface: 'satin' })
    if (rng() < 0.08 && z < 3.6 && !(x > 5.4 && z > 1)) for (let i = 0; i < 5; i++) kit.box(x + 0.3, 0.001, z + 0.1 + i * 0.1, 0.44, 0.002, 0.04, dark)
  }

  // Block walls, darker to hand height, under a low slab.
  const wall = (x: number, z: number, w: number, d: number) => {
    kit.box(x, 0, z, w, 1.05, d, dado)
    kit.box(x, 1.05, z, w - 0.004, HEIGHT - 1.05, d - 0.004, block)
    for (let y = 1.25; y < HEIGHT; y += 0.3) kit.box(x, y, z, w + 0.012, 0.01, d + 0.012, 0x968770)
  }
  wall(1, -4.57, 14.2, 0.14); wall(1, 9.07, 14.2, 0.14); wall(-6.07, 2.25, 0.14, 13.5); wall(8.07, 2.25, 0.14, 13.5)
  // The lobby's wall, with the door into the workshop.
  const door = { x: 4.4, z: 6.4, width: 1.4 }
  wall(4.4, (1.5 + door.z - door.width / 2) / 2, 0.16, door.z - door.width / 2 - 1.5)
  wall(4.4, (9 + door.z + door.width / 2) / 2, 0.16, 9 - door.z - door.width / 2)
  kit.box(4.4, 2.3, door.z, 0.16, HEIGHT - 2.3, door.width, block)
  wall(6.2, 1.5, 3.6, 0.14)
  // Two stubs part the workshop from the machine room.
  wall(-4.5, 4.6, 3, 0.14); wall(2.9, 4.6, 3, 0.14)
  kit.box(1, HEIGHT, 2.25, 14.2, 0.1, 13.6, 0x8a7d68)

  // Pipes, a duct and a cable tray, all under the slab.
  for (const [z, r, c] of [[-2.7, 0.07, 0x9c4a37], [-2.4, 0.045, 0xb9ad93], [3.1, 0.06, 0x4f6f66]] as const) {
    piece(tube(r, r, 10.3), c, -0.8, HEIGHT - 0.16, z, 0, 0, Math.PI / 2)
    for (let x = -5; x < 4; x += 1.8) kit.box(x, HEIGHT - 0.16, z, 0.03, 0.16, 0.03, dark)
  }
  kit.box(-1, HEIGHT - 0.28, 0.1, 9.6, 0.28, 0.5, 0x9a958a, { surface: 'metal' })
  for (let x = -5.4; x < 3.6; x += 1.2) kit.box(x, HEIGHT - 0.31, 0.1, 0.04, 0.3, 0.52, 0x7c776d, { surface: 'metal' })

  // The way up to the street: two steps to a landing against the east wall, and the fire door off it.
  const rise = 0.17, up = rise * 3
  for (let i = 0; i < 2; i++) kit.box(6.45 + i * 0.3, 0, 2.6, 0.3, rise * (i + 1), 1.9, i % 2 ? 0x77705f : 0x6e6757)
  kit.box(7.45, 0, 2.6, 1.1, up, 1.9, 0x6e6757)
  for (let i = 0; i < 3; i++) kit.box(6.318 + i * 0.3, rise * (i + 1) - 0.012, 2.6, 0.04, 0.016, 1.9, 0xd8b23a)
  kit.box(7.98, up, 2.6, 0.04, 2.02, 1.12, 0x5d5a52, { surface: 'metal' })
  kit.box(7.945, up, 2.6, 0.03, 1.95, 0.96, 0x8f3a2c, { surface: 'satin' })
  kit.box(7.905, up + 0.98, 2.6, 0.035, 0.06, 0.7, 0xc9ced3, { surface: 'metal' })
  for (const z of [2.3, 2.9]) kit.box(7.927, up + 0.99, z, 0.02, 0.04, 0.04, dark)
  board(0.42, 0.13, 'EXIT', '#1f6b45', '#eafff2', 7.955, up + 2.09, 2.6, -Math.PI / 2)
  // Handrails: on posts down the open side, on brackets along the wall.
  const rail = (a: [number, number], b: [number, number], z: number) => {
    const dx = b[0] - a[0], dy = b[1] - a[1]
    piece(tube(0.024, 0.024, Math.hypot(dx, dy) + 0.04, 8), 0x9c4a37, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z, 0, 0, Math.atan2(dy, dx) - Math.PI / 2)
  }
  const grip: [number, number][] = [[6.45, rise + 0.9], [7.05, up + 0.9], [7.85, up + 0.9]]
  for (const z of [3.5, 1.63]) { rail(grip[0], grip[1], z); rail(grip[1], grip[2], z) }
  for (const [x, y] of grip) {
    kit.box(x, y - 0.9, 3.5, 0.04, 0.9, 0.04, dark, { surface: 'metal' })
    kit.box(x, y - 0.03, 1.6, 0.03, 0.03, 0.07, dark, { surface: 'metal' })
  }
  stops.push([7.15, 2.6, 1.7, 1.9])
  scene.userData.stairs = [{ landing: [7.45, up, 2.6] }]

  // The door, its reader, and what a visitor needs to know before going in.
  badgeReader(scene, door.x + 0.1, 1.28, door.z + 1, Math.PI / 2).set(true)
  slidingDoor(scene, door.x, door.z, door.width, () => true)
  board(1.7, 0.3, 'ROCKY LINUX ROOM', '#7a3b22', '#ffeeda', door.x + 0.09, 2.47, door.z, Math.PI / 2)
  const notice = painted(600, 640, (g) => {
    g.fillStyle = '#f2e6c9'
    g.fillRect(0, 0, 600, 640)
    g.textBaseline = 'top'
    g.fillStyle = '#8a3b1c'
    g.font = '700 62px ' + FONT
    ;['ONE JOB NEEDS', 'NO ROCKY VM'].forEach((t, i) => g.fillText(t, 40, 40 + i * 70))
    g.fillStyle = '#2a2723'
    g.font = '500 40px ' + FONT
    ;['edge-01, the firewall job,', 'also runs on a simulated', 'server. Start there.', '', 'The other jobs need your', 'own Rocky VM. Set it up', 'in Settings, Real lab VMs.'].forEach((t, i) => g.fillText(t, 40, 220 + i * 52))
  })
  flat(0.82, 0.87, screenMaterial(notice.texture, 0.85), door.x + 0.09, 1.5, door.z - 1.25, Math.PI / 2)

  // Mixed cabinets. Each is its own width and colour, filled with whatever was bought that year.
  const leds: { at: THREE.Vector3; turn: number; color: number; phase: number }[] = []
  const cabinet = (x: number, z: number, turn: number, w: number, h: number, color: number, job: boolean) => {
    const at = kit.at(x, 0, z, turn)
    for (const s of [-1, 1]) at.box(s * (w / 2 - 0.02), 0, 0, 0.04, h, 0.9, color, { surface: 'satin' })
    at.box(0, 0, -0.43, w - 0.08, h, 0.04, color, { surface: 'satin' })
    at.box(0, h - 0.07, 0, w, 0.07, 0.92, color, { surface: 'satin' })
    at.box(0, 0, 0, w - 0.004, 0.09, 0.92, dark)
    for (let y = 0.14; y < h - 0.2;) {
      const tall = [0.09, 0.14, 0.22][Math.floor(rng() * 3)]
      if (!job || y + tall < 0.9 || y > 1.76) {
        const face = [beige, 0x9d998f, 0x3b3a37, 0x596a73][Math.floor(rng() * 4)]
        at.box(0, y, 0.2, w - 0.078, tall - 0.015, 0.46, face, { surface: 'satin', jitter: 0.04 })
        for (let i = 0; i < 4; i++) at.box(-w / 2 + 0.14 + i * 0.07, y + 0.02, 0.432, 0.045, tall - 0.06, 0.004, dark)
        if (rng() < 0.75) leds.push({ at: at.point(w / 2 - 0.11, y + tall / 2, 0.436), turn, color: rng() < 0.7 ? green : 0xefa53a, phase: rng() * 100 })
      }
      y += job && y < 1.76 && y + tall >= 0.9 ? 0.86 : tall
    }
    return at
  }
  // Row one faces south, row two faces north, across an aisle.
  const fronts = [
    { job: rockyJobs[0], x: -2.9, z: -1.7, turn: 0 },
    { job: rockyJobs[1], x: -0.9, z: 2, turn: Math.PI },
    { job: rockyJobs[2], x: 6.3, z: -3.6, turn: 0 },
  ]
  for (const [x, w, h, c] of [[-4.95, 0.8, 2, beige], [-4.02, 0.95, 2.2, 0x35332f], [-1.9, 1, 1.6, 0x596a73], [-0.95, 0.75, 2.1, beige]] as const) cabinet(x, -1.7, 0, w, h, c, false)
  for (const [x, w, h, c] of [[-4.6, 1.1, 1.3, 0x8f8a7e], [-3.4, 0.8, 2.15, 0x35332f], [-2.35, 1.05, 1.95, beige], [0.2, 0.9, 2.2, 0x596a73], [1.2, 0.95, 1.5, 0x35332f]] as const) cabinet(x, 2, Math.PI, w, h, c, false)
  const jobAt = fronts.map(({ job, x, z, turn }, i) => {
    const at = cabinet(x, z, turn, 0.86, 2.1, [0x35332f, beige, 0x596a73][i], true)
    jobRecess(at, 0.79)
    // The stalk under the beacon.
    at.box(0, 2.09, 0.32, 0.05, 0.13, 0.05, dark, { surface: 'metal' })
    return { job, at, turn }
  })
  // What sits on the shorter ones.
  for (const [x, y, z] of [[-1.9, 1.6, -1.7], [-4.6, 1.3, 2], [1.2, 1.5, 2]]) {
    kit.box(x - 0.15, y, z, 0.42, 0.2, 0.34, beige, { turn: 0.3, surface: 'satin' })
    kit.box(x + 0.22, y, z + 0.1, 0.24, 0.14, 0.3, 0x8f8a7e, { turn: -0.2 })
  }

  // The tape library along the north wall, two cabinets wide.
  const moving: ((dt: number) => void)[] = []
  const lib = { x: -2.6, z: -4.16 }
  const tapes = [props.put(scene, props.tapeLibrary(2), lib.x - 1.02, 0, lib.z), props.put(scene, props.tapeLibrary(2), lib.x + 1.02, 0, lib.z)]
  tapes.forEach((t, i) => { t.moveToSlot(i * 3); moving.push(t.tick) })
  board(1.3, 0.2, 'TAPE LIBRARY', '#2a2723', '#ffd9a0', lib.x, 1.86, lib.z + 0.03)
  kit.box(lib.x, 1.5, lib.z, 1.34, 0.48, 0.05, dark, { surface: 'satin' })
  stops.push([lib.x, lib.z, 4.1, 0.62])

  // The cage: square bars with rails, its gate swung open into the room.
  const bars = (x: number, z0: number, z1: number) => {
    for (let z = z0; z <= z1 + 0.001; z += 0.16) kit.box(x, 0, z, 0.025, 2.35, 0.025, steel, { surface: 'metal' })
    for (const y of [0.12, 1.2, 2.33]) kit.box(x, y, (z0 + z1) / 2, 0.04, 0.05, z1 - z0, steel, { surface: 'metal' })
  }
  bars(4.4, -4.48, -2.2); bars(4.4, -0.6, 1.45)
  for (let x = 4.5; x < 8; x += 0.16) kit.box(x, 0, 1.38, 0.025, 2.35, 0.025, steel, { surface: 'metal' })
  const gate = props.put(scene, props.cageGate(1.55, 2.3), 4.4, 0, -1.4, -Math.PI / 2)
  gate.setOpen(1)
  gate.group.userData.door = true
  moving.push(gate.tick)
  kit.box(4.4, 0, -2.2, 0.09, 2.45, 0.09, 0xc9a227, { surface: 'metal' })
  kit.box(4.4, 0, -0.6, 0.09, 2.45, 0.09, 0xc9a227, { surface: 'metal' })
  badgeReader(scene, 4.34, 1.28, -2.2, -Math.PI / 2).set(true)
  kit.box(4.39, 2.33, -1.4, 0.04, 0.37, 0.94, dark, { surface: 'metal' })
  board(0.9, 0.24, 'CAGE · EDGE', '#c9a227', '#201c12', 4.36, 2.55, -1.4, -Math.PI / 2)
  cabinet(5.2, -3.6, 0, 0.9, 1.8, 0x35332f, false)
  cabinet(7.4, -3.6, 0, 0.8, 1.4, beige, false)

  // Old kit that has its own parts: an open cabinet, a cooler, the door controller, and a lifted floor tile.
  const old = props.put(scene, props.oldCabinet(), 2.4, 0, -4.05)
  old.setOpen(0.85)
  const cooler = props.put(scene, props.coolingUnit(), 0.55, 0, -4.2)
  kit.box(4.365, 1.202, -2.75, 0.07, 0.6, 0.5, dark, { surface: 'metal' })
  const controller = props.put(scene, props.doorController(), 4.33, 1.4, -2.75, -Math.PI / 2)
  controller.setOpen(1)
  const tile = props.put(scene, props.floorTile(), -4.95, -0.075, 3.3)
  tile.setOpen(1)
  moving.push(old.tick, cooler.tick, controller.tick, tile.tick)
  stops.push([2.4, -4.05, 0.7, 0.8], [0.55, -4.2, 0.86, 0.6], [-4.7, 3.3, 1.2, 0.65])

  // A second bench: a server with its lid off, and an eight-drive one with a failed drive pulled out.
  props.put(scene, props.workbench(), -0.9, 0, 8.55, Math.PI)
  // The old server waits on the floor beside the bench, which has no room for it between the spare drives.
  const spare = props.largeServer()
  stageOf(scene).prop('spare server', spare, [0.35, 0, 8.6], Math.PI, { mass: 20, name: 'the old server' })
  moving.push(spare.tick)
  props.put(scene, props.badge('R. OKAFOR', 'ON CALL'), 1.1, 1.75, 8.993, Math.PI)
  stops.push([-0.9, 8.55, 1.5, 0.75])

  // The workbench and its spare parts.
  const bench = { x: -3.6, z: 8.5 }
  kit.box(bench.x, 0.86, bench.z, 3.2, 0.07, 0.8, 0x8a6a45, { surface: 'satin' })
  for (const s of [-1.5, 1.5]) kit.box(bench.x + s, 0, bench.z, 0.08, 0.86, 0.7, dark)
  kit.box(bench.x, 0.3, bench.z + 0.05, 3, 0.04, 0.65, 0x75593a)
  for (let i = 0; i < 6; i++) kit.box(bench.x - 1.2 + i * 0.45, 0.34, bench.z, 0.34, 0.16 + rng() * 0.18, 0.4, [beige, 0x8f8a7e, 0x8a6a45][i % 3], { turn: rng() * 0.3 - 0.15 })
  kit.box(bench.x, 1.5, 8.97, 3.2, 0.8, 0.04, 0x9a7f58)
  for (let x = -1.3; x < 1.4; x += 0.24) {
    piece(tube(0.014, 0.014, 0.18 + rng() * 0.14, 6), 0xb9b4a8, bench.x + x, 1.82, 8.93)
    piece(tube(0.026, 0.026, 0.11, 6), [0xd08a2e, 0x7a3b22, 0x2f4a63][Math.floor(rng() * 3)], bench.x + x, 2.02, 8.93)
  }
  // Loose drives, a stack of them, coiled cables and a bench lamp.
  for (let i = 0; i < 4; i++) kit.box(bench.x - 1.25, 0.93 + i * 0.035, bench.z - 0.05, 0.16, 0.03, 0.22, 0x9d998f, { turn: (rng() - 0.5) * 0.4, surface: 'metal' })
  kit.box(bench.x - 0.9, 0.93, bench.z - 0.15, 0.16, 0.03, 0.22, 0x9d998f, { turn: 0.7, surface: 'metal' })
  for (const [x, c] of [[0.75, 0x2f4a63], [1.05, 0xc9a227], [1.3, 0x40544a]] as const)
    piece(new THREE.TorusGeometry(0.11, 0.018, 5, 9), c, bench.x + x, 0.95, bench.z - 0.1, Math.PI / 2)
  piece(tube(0.09, 0.11, 0.035), dark, bench.x + 1.45, 0.95, bench.z + 0.15)
  piece(tube(0.012, 0.012, 0.45, 6), dark, bench.x + 1.4, 1.17, bench.z + 0.15, 0, 0, 0.3)
  piece(tube(0.05, 0.11, 0.13), 0x40544a, bench.x + 1.3, 1.4, bench.z + 0.08, -0.5, 0, -0.5)
  // A stool in front of it, and what people left about.
  const stage = stageOf(scene)
  stage.prop('bench stool', small.stool(0x7a3b22, 0.52), [bench.x + 0.5, 0, 7.75], 0, { mass: 5, name: 'the stool' })
  const toolbox = props.put(scene, small.liddedBox(0x7a3b22, ['SPARES'], 0.34, 0.18, 0.2), bench.x - 0.55, 0.93, 8.45, 0.25)
  toolbox.setOpen(1)
  moving.push(toolbox.tick)
  stage.prop('mug on the workbench', small.mug(0x8a586a), [bench.x + 0.55, 0.93, 8.3], 2, { mass: 0.35, name: 'the mug' })
  stage.prop('spares log', small.clipboard(['SPARES LOG', 'CHECK FRIDAY']), [bench.x + 0.37, 0.93, 8.3], Math.PI + 0.2, { mass: 0.3, name: 'the clipboard' })
  props.put(scene, small.radio(), bench.x - 1.45, 0.93, 8.45, Math.PI + 0.3)
  props.put(scene, small.stickyNotes(['EDGE-01', 'ZONE?']), bench.x - 0.3, 0.93, 8.2, Math.PI)
  props.put(scene, small.hardHat(), -0.55, 2.09, 8.78, 2.4)
  stage.prop('cable reel', small.cableReel(), [-1.95, 0, 8.3], 0, { mass: 4, name: 'the cable reel' })
  stage.prop('coiled lead', small.coiledLead(), [-0.75, 0.811, 8.62], 0, { mass: 0.3, name: 'the coiled lead' })
  for (const [i, name] of ['SERVERS', 'BACKUPS', 'NETWORK'].entries()) props.put(scene, small.binder(name, [0x5e7a99, 0x7a5258, 0x4d6078][i]), -5.72, 2.09, 6.1 + i * 0.075, Math.PI / 2)
  const box1 = small.parcel(['CAT6', 'SPARES'])
  stage.prop('box of spares', box1, [1.2, 0, 8.6], Math.PI, { mass: 4, name: 'the box' })
  stage.prop('returns parcel', small.parcel(['RETURNS'], 0.3, 0.2, 0.24), [1.65, 0, 8.62], Math.PI - 0.3, { mass: 2, name: 'the parcel' })
  moving.push(box1.tick)
  stage.prop('bin by the door', small.bin(), [-5.6, 0, 8.6], 0, { mass: 1.5, name: 'the bin' })

  // An old screen on the bench with the list of jobs.
  kit.box(bench.x, 0.93, 8.7, 0.3, 0.05, 0.26, beige, { surface: 'satin' })
  kit.box(bench.x, 0.98, 8.68, 0.74, 0.54, 0.34, beige, { surface: 'satin' })
  kit.box(bench.x, 0.93, 8.3, 0.5, 0.025, 0.18, 0x9d998f, { surface: 'satin' })
  kit.box(-0.55, 2.05, 8.83, 0.5, 0.04, 0.34, steel, { surface: 'metal' })
  // Shelves of boxed spares by the west wall.
  for (const y of [0.1, 0.75, 1.4, 2.05]) kit.box(-5.75, y, 6.6, 0.45, 0.04, 1.9, steel, { surface: 'metal' })
  for (const z of [5.7, 7.5]) kit.box(-5.75, 0, z, 0.45, 2.1, 0.05, steel, { surface: 'metal' })
  for (const y of [0.14, 0.79, 1.44]) for (let z = 5.95; z < 7.3; z += 0.45) if (rng() < 0.85) kit.box(-5.75, y, z, 0.38, 0.22 + rng() * 0.3, 0.38, [0x9c7b4f, 0x8a6a45, beige][Math.floor(rng() * 3)])

  securityCamera(scene, 2.9, HEIGHT - 0.2, 0.2, -Math.PI / 2).set(true)

  // Warm light: bare tube fittings, and dimmer in the corners.
  for (const [x, z, power] of [[-3.8, 0.2, 11], [-0.4, 0.2, 11], [2.8, -0.4, 9], [6.1, -2.4, 9], [-2.8, 7, 12], [1.8, 6.6, 9], [6.2, 6, 11]]) {
    kit.box(x, HEIGHT - 0.05, z, 1.1, 0.05, 0.16, 0xffe2b0, { surface: 'glow', power: 1.2 })
    const light = new THREE.PointLight(0xffd29a, power, 9, 1.6)
    light.position.set(x, HEIGHT - 0.4, z)
    scene.add(light)
  }
  scene.add(new THREE.HemisphereLight(0xffe8c8, 0x4a4032, 0.85))

  kit.build(scene, false)

  const unseen = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), stops.length)
  const m = new THREE.Matrix4()
  stops.forEach(([x, z, w, d], i) => unseen.setMatrixAt(i, m.makeScale(w, 1, d).setPosition(x, 0.5, z)))
  unseen.userData.seeThrough = true
  unseen.computeBoundingSphere()
  unseen.visible = false
  scene.add(unseen)

  const ledMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.022, 0.016), new THREE.MeshBasicMaterial(), leds.length)
  const tint = new THREE.Color()
  leds.forEach((l, i) => {
    ledMesh.setMatrixAt(i, m.makeRotationY(l.turn).setPosition(l.at))
    ledMesh.setColorAt(i, tint.set(l.color))
  })
  scene.add(ledMesh)

  const changing = jobAt.map(({ job, at, turn }) => ({ job, ...jobFront(scene, job, at, turn) }))

  let shown: Record<string, Shown> = {}, last = 0
  const list = painted(680, 460, (g) => {
    g.fillStyle = '#171a12'
    g.fillRect(0, 0, 680, 460)
    g.textBaseline = 'top'
    g.fillStyle = '#e8e2cc'
    g.font = '700 46px ' + FONT
    g.fillText('OPEN TICKETS', 34, 30)
    rockyJobs.forEach((job, i) => {
      const look = shownBy(shown, job).look
      g.fillStyle = INK[look]
      g.font = '700 46px ' + FONT
      g.fillText(job.server, 34, 130 + i * 100)
      g.fillText(STATE[look], 330, 130 + i * 100)
    })
  })
  flat(0.64, 0.44, screenMaterial(list.texture, 0.85), bench.x, 1.25, 8.505, Math.PI)

  const spots: Spot[] = [
    ...changing.map(({ job, spot }): Spot => ({ kind: 'job', id: job.id, name: `${job.server}: ${job.title}`, ...spot() })),
    { kind: 'desk', name: 'Ticket screen', at: [bench.x, 1.25, 8.5], box: [0.74, 0.54, 0.1] },
    { kind: 'desk', name: 'About the Rocky VM', at: [door.x + 0.09, 1.5, door.z - 1.25], box: [0.1, 0.87, 0.82] },
  ]

  return {
    spots,
    set(next: Record<string, Shown>) {
      shown = next
      list.paint()
      for (const c of changing) c.set(shownBy(next, c.job))
    },
    tick(now: number) {
      const t = now / 1000
      for (let i = 0; i < leds.length; i++) ledMesh.setColorAt(i, tint.set(Math.sin(t * 3 + leds[i].phase) > -0.6 ? leds[i].color : off))
      if (ledMesh.instanceColor) ledMesh.instanceColor.needsUpdate = true
      for (const c of changing) c.tick(t)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      for (const move of moving) move(dt)
    },
  }
}
