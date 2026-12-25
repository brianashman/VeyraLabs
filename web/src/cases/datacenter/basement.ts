/**
 * The Rocky Linux room: an older company data center in a basement. A stair lobby with the door, a workshop with a
 * bench of spare parts, the main room with two rows of mixed cabinets and a tape library, and a caged corner.
 * Low ceiling, warm light, raised floor. Deliberately nothing like the hosting hall.
 */
import { bundle, lead } from '../../places/lead'
import { keyboardBody } from '../../night/gear'
import * as THREE from 'three'
import { nightStudio, type Mood } from '../../places/finish'
import { stageOf } from '../../stage/stage'
import { own, Kit, panel, random } from '../../night/kit'
import { bakeLights, type Lamp } from '../../night/bake'
import { cableTray, fill, posts, sides, type Unit } from '../../night/racktypes'
import type { Draw } from '../../night/parts'
import { flatten } from '../../night/flatten'
import { blockWall, corners, face, pipe } from '../dressing'
import { painted, screenMaterial, sign } from '../../night/textures'
import { screenPicture } from '../../screens/picture'
import * as props from '../dataprops'
import { badgeReader, securityCamera, slidingDoor } from '../fittings'
import * as small from '../smallprops'
import { FONT, INK, jobFront, jobRecess, off, shownBy } from './front'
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
const block = 0x9c9484, dado = 0x4c5348, steel = 0x6f6a61, dark = 0x2a2723, beige = 0xc9bc9c

export function build(scene: THREE.Scene) {
  const kit = new Kit(), rng = random(11)
  const flat = (w: number, h: number, material: THREE.Material, x: number, y: number, z: number, turn = 0) => panel(scene, w, h, material, new THREE.Vector3(x, y, z), turn)
  const board = (w: number, h: number, text: string, back: string, ink: string, x: number, y: number, z: number, turn = 0) =>
    flat(w, h, screenMaterial(sign(text, back, ink, Math.round(w * 600), Math.round(h * 600), Math.round(h * 300)), 0.9), x, y, z, turn)
  const stops: [number, number, number, number][] = []
  const loose: THREE.Object3D[] = []
  /** A low-poly piece: a mesh of its own, never part of the boxes. */
  const piece = (geometry: THREE.BufferGeometry, color: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geometry, paint(color))
    mesh.position.set(x, y, z)
    mesh.rotation.set(rx, ry, rz)
    scene.add(mesh)
    loose.push(mesh)
    return mesh
  }
  const tube = (top: number, bottom: number, h: number, sides = 8) => new THREE.CylinderGeometry(top, bottom, h, sides)

  // A raised floor of worn tiles, a few of them vented.
  for (let x = -6; x < 7.9; x += 0.6) for (let z = -4.5; z < 8.9; z += 0.6) {
    kit.box(x + 0.3, -0.05, z + 0.3, 0.588, 0.05, 0.588, rng() < 0.06 ? 0x5d5a52 : 0x77736a, { jitter: 0.16, surface: 'satin' })
    if (rng() < 0.08 && z < 3.6 && !(x > 4.3 && z > 1)) for (let i = 0; i < 5; i++) kit.box(x + 0.3, 0.001, z + 0.1 + i * 0.1, 0.44, 0.002, 0.04, dark)
  }

  // Block walls, darker to hand height, under a low slab.
  const wall = (x: number, z: number, w: number, d: number) => {
    kit.box(x, 0, z, w, 1.05, d, dado)
    kit.box(x, 1.05, z, w - 0.004, HEIGHT - 1.05, d - 0.004, block)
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
  kit.box(1, HEIGHT, 2.25, 14.2, 0.1, 13.6, 0x55504a)
  // Beams across the slab.
  for (const z of [-3.2, -0.9, 1.3, 3.7, 5.6, 7.9]) kit.box(1, HEIGHT - 0.09, z, 14, 0.09, 0.22, 0x49443d)
  const painting = blockWall(HEIGHT, { upper: '#a39b89', lower: '#4e584b', band: '#7a3b22', joint: 'rgba(30,24,16,0.45)' })
  // Every face of every wall: from, to, looking left of the walk.
  for (const [x1, z1, x2, z2] of [
    [-6, -4.497, 8, -4.497], [8, 8.997, -6, 8.997], [-5.997, 9, -5.997, -4.5], [7.997, -4.5, 7.997, 9],
    [4.317, 1.5, 4.317, 5.7], [4.483, 5.7, 4.483, 1.57], [4.317, 7.1, 4.317, 9], [4.483, 9, 4.483, 7.1],
    [4.4, 1.573, 8, 1.573], [8, 1.427, 4.4, 1.427],
    [-6, 4.673, -3, 4.673], [-3, 4.527, -6, 4.527], [1.4, 4.673, 4.32, 4.673], [4.32, 4.527, 1.4, 4.527],
  ]) {
    face(scene, painting, HEIGHT, x1, z1, x2, z2)
    corners(scene, HEIGHT, x1, z1, x2, z2)
  }
  face(scene, painting, HEIGHT, 4.317, 5.7, 4.317, 7.1, 2.3)
  face(scene, painting, HEIGHT, 4.483, 7.1, 4.483, 5.7, 2.3)

  // Heating and drain pipes under the slab, turning down the walls, with valves; a duct; trays over the racks.
  const red = 0x8a3a28, lagged = 0xb3a78c, teal = 0x3f625a, iron = 0x34302b
  pipe(kit, [[-5.92, 0.02, -2.7], [-5.92, 2.45, -2.7], [4.25, 2.45, -2.7], [4.25, 2.45, 1.3], [7.92, 2.45, 1.3], [7.92, 0.02, 1.3]], 0.07, red)
  pipe(kit, [[-5.92, 0.02, -2.42], [-5.92, 2.52, -2.42], [4.05, 2.52, -2.42], [4.05, 2.52, 4.3], [-5.9, 2.52, 4.3], [-5.9, 2.52, 8.9]], 0.045, lagged)
  pipe(kit, [[-5.9, 2.4, 3.1], [3.9, 2.4, 3.1], [3.9, 2.4, -4.4], [3.9, 0.02, -4.4]], 0.06, teal)
  pipe(kit, [[-5.9, 0.14, -4.4], [-5.9, 0.14, 4.4]], 0.055, iron)
  pipe(kit, [[7.9, 0.02, -4.38], [7.9, 2.3, -4.38], [4.6, 2.3, -4.38]], 0.038, iron)
  const wheels: [number, number, number][] = []
  for (const [x, y, z] of [[-5.92, 1.25, -2.7], [7.92, 1.15, 1.3], [3.9, 1.3, -4.4]]) {
    // A red hand wheel on a stub.
    wheels.push([x, y, z])
    // Its two spokes.
    const flatOn = z < -4, cx = flatOn ? x : x + (x > 7 ? -0.12 : 0.12), cz = flatOn ? z + 0.12 : z
    kit.box(cx, y - 0.1, cz, 0.02, 0.2, 0.02, 0xb0362c, { surface: 'satin' })
    kit.box(cx, y - 0.01, cz, flatOn ? 0.2 : 0.02, 0.02, flatOn ? 0.02 : 0.2, 0xb0362c, { surface: 'satin' })
    kit.box(z < -4 ? x : x + (x > 7 ? -0.06 : 0.06), y - 0.015, z < -4 ? z + 0.06 : z, z < -4 ? 0.03 : 0.12, 0.03, z < -4 ? 0.12 : 0.03, iron, { surface: 'metal' })
  }
  for (let x = -5; x < 3.8; x += 1.7) for (const z of [-2.7, -2.42, 3.1]) kit.box(x, 2.45, z, 0.02, 0.25, 0.1, iron, { surface: 'metal' })
  kit.box(-1, HEIGHT - 0.28, 0.1, 9.6, 0.28, 0.5, 0x77736a, { surface: 'metal' })
  for (let x = -5.4; x < 3.6; x += 0.8) kit.box(x, HEIGHT - 0.3, 0.1, 0.035, 0.3, 0.53, 0x55514a, { surface: 'metal' })
  for (const x of [-4, -1.4, 1.6]) for (let i = 0; i < 7; i++) kit.box(x + 0.1 + i * 0.07, HEIGHT - 0.29, 0.1, 0.035, 0.012, 0.36, 0x14120f)
  // Conduit and boxes on the walls, and the distribution board by the cage.
  for (const [x, z] of [[-5.96, -0.6], [-5.96, 1.6], [-5.96, 3.6]]) {
    kit.box(x, 1.5, z, 0.08, 0.26, 0.2, 0x8f8a7e, { surface: 'metal' })
    kit.box(x - 0.01, 1.76, z, 0.03, HEIGHT - 1.76, 0.03, iron, { surface: 'metal' })
  }
  kit.box(7.95, 1.0, -1.6, 0.1, 0.9, 0.7, 0x71766f, { surface: 'satin' })
  kit.box(7.894, 1.03, -1.6, 0.012, 0.84, 0.64, 0x666b64, { surface: 'satin' })
  kit.box(7.882, 1.42, -1.34, 0.02, 0.14, 0.03, iron, { surface: 'metal' })
  kit.box(7.884, 1.68, -1.7, 0.006, 0.09, 0.16, 0xd8b23a)
  for (const z of [-1.82, -1.6, -1.38]) kit.box(7.96, 1.9, z, 0.04, HEIGHT - 1.9, 0.04, iron, { surface: 'metal' })
  // Trays of cable over both rows, dropping into the cabinets.
  const hung: Draw = { kit, group: scene as unknown as THREE.Group, rng: random(23), company: undefined as never, lights: [], leds: [] }
  cableTray(hung, kit.at(-2.3, 0, -1.9), 5.9, 2.34)
  cableTray(hung, kit.at(-1.7, 0, 2.2), 6.8, 2.34)
  for (const [z, from, to] of [[-1.85, -5.1, -0.7], [2.15, -4.7, 1.3]]) for (let x = from; x < to; x += 0.55) {
    const c = [0x2f5f8a, 0x8a7a3a, 0x23262a, 0x6b3a30][Math.floor(rng() * 4)]
    for (let i = 0; i < 2 + Math.floor(rng() * 2); i++) kit.box(x + i * 0.025, 2.02, z + i * 0.02, 0.016, 0.36, 0.016, c, { shape: 'round', roll: (rng() - 0.5) * 0.25 })
  }

  // The way up to the street: two steps to a landing against the east wall, and the fire door off it. Poured
  // concrete, closed down the open side, with a worn tread over each riser.
  const rise = 0.17, up = rise * 3, near = 3.55, far = 1.575, mid = (near + far) / 2, wide = near - far
  for (const [from, to, top] of [[6.3, 6.6, rise], [6.6, 6.9, rise * 2], [6.9, 8, up]]) {
    const long = to - from, x = from + long / 2
    kit.box(x, 0, mid, long, top - 0.04, wide, 0x5c5850, { jitter: 0.06 })
    // The tread sticks out over the riser below it, with a yellow edge let into its lip.
    kit.box(x - 0.012, top - 0.04, mid, long + 0.024, 0.04, wide + 0.02, 0x8a857a, { surface: 'satin', shape: 'soft' })
    kit.box(from + 0.01, top - 0.006, mid, 0.06, 0.007, wide - 0.04, 0xd8b23a, { surface: 'satin' })
    for (let z = far + 0.12; z < near - 0.1; z += 0.14) kit.box(from + 0.035, top + 0.001, z, 0.045, 0.002, 0.03, 0x23211d)
    // A steel stringer covers the side.
    kit.box(x, 0, near + 0.008, long, top - 0.04, 0.016, 0x34302b, { surface: 'metal' })
  }
  kit.box(7.98, up, 2.6, 0.04, 2.02, 1.12, 0x5d5a52, { surface: 'metal' })
  kit.box(7.945, up, 2.6, 0.03, 1.95, 0.96, 0x8f3a2c, { surface: 'satin' })
  kit.box(7.905, up + 0.98, 2.6, 0.035, 0.06, 0.7, 0xc9ced3, { surface: 'metal' })
  for (const z of [2.3, 2.9]) kit.box(7.927, up + 0.99, z, 0.02, 0.04, 0.04, dark)
  board(0.42, 0.13, 'EXIT', '#1f6b45', '#eafff2', 7.955, up + 2.09, 2.6, -Math.PI / 2)
  // Handrails: on posts bolted to the treads down the open side, on brackets along the wall. Each rail stops at a
  // knuckle, and the ends turn down to their post or the wall.
  const rail = (a: [number, number], b: [number, number], z: number, r = 0.024) => {
    const dx = b[0] - a[0], dy = b[1] - a[1]
    piece(tube(r, r, Math.hypot(dx, dy), 10), 0x9c4a37, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z, 0, 0, Math.atan2(dy, dx) - Math.PI / 2)
  }
  const grip: [number, number][] = [[6.42, rise + 0.92], [6.98, up + 0.92], [7.86, up + 0.92]]
  for (const z of [near - 0.07, far + 0.07]) {
    rail(grip[0], grip[1], z)
    rail(grip[1], grip[2], z)
    for (const [x, y] of grip) piece(new THREE.SphereGeometry(0.027, 8, 6), 0x9c4a37, x, y, z)
  }
  const foot = [rise, up, up]
  grip.forEach(([x, y], i) => {
    kit.box(x, foot[i], near - 0.07, 0.045, y - foot[i], 0.045, dark, { surface: 'metal', shape: 'round' })
    kit.box(x, foot[i], near - 0.07, 0.11, 0.012, 0.11, 0x55514a, { surface: 'metal' })
    kit.box(x, y - 0.03, far + 0.035, 0.03, 0.025, 0.075, dark, { surface: 'metal' })
    kit.box(x, y - 0.075, far + 0.006, 0.07, 0.11, 0.012, 0x55514a, { surface: 'metal' })
  })
  rail([grip[0][0], grip[0][1] - 0.45], [grip[1][0], grip[1][1] - 0.45], near - 0.07, 0.016)
  rail([grip[1][0], grip[1][1] - 0.45], [grip[2][0], grip[2][1] - 0.45], near - 0.07, 0.016)
  stops.push([7.15, 2.57, 1.7, 1.98])
  scene.userData.stairs = [{ landing: [7.45, up - 0.04, 2.57] }]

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

  // Mixed cabinets. Each is its own width and colour, filled with whatever was bought that year, with the same
  // equipment the night office's racks are built from.
  const leds: { at: THREE.Vector3; turn: number; color: number; phase: number; w: number; h: number }[] = []
  const gear: Draw = { kit, group: scene as unknown as THREE.Group, rng: random(41), company: undefined as never, lights: [], leds: [] }
  const mixes: Unit[][] = [
    ['server', 'server', 'server', 'storage', 'switch', 'vent', 'blank'],
    ['storage', 'storage', 'server', 'vent', 'patch'],
    ['switch', 'patch', 'switch', 'server', 'blank', 'vent'],
    ['server', 'server', 'vent', 'gap', 'shelf', 'switch'],
  ]
  // The cabinets have a builder of their own, so that their fronts can be lifted out of the dark without the room.
  const faces = new Kit()
  gear.kit = faces
  const loops = new THREE.Group()
  scene.add(loops)
  const cabinet = (x: number, z: number, turn: number, w: number, h: number, color: number, job: boolean) => {
    const at = faces.at(x, 0, z, turn)
    posts(at, w, 0.9, h - 0.05, color)
    sides(at, w, 0.9, h - 0.05, color)
    const mix = mixes[Math.floor(rng() * mixes.length)]
    for (const [from, to] of job ? [[0.13, 0.9], [1.76, h - 0.08]] : [[0.13, h - 0.08]]) fill(gear, at, from, to, w - 0.11, 0.45, 0.5, mix)
    for (let i = 0; i < 7; i++) at.box(0, h, -0.28 + i * 0.08, w - 0.22, 0.008, 0.026, 0x0c0e10)
    // Asset tags, and on some a loose patch lead looping down the front post.
    at.box(-w / 2 + 0.16, h - 0.045, 0.454, 0.18, 0.035, 0.004, 0xd8d2bc)
    if (rng() < 0.5) {
      const c = [0x2f6fb0, 0xc9a227, 0x9c3f2c][Math.floor(rng() * 3)], side = w / 2 - 0.035, top = Math.min(h - 0.3, 1.5)
      const port = (y: number) => ({ at: at.point(side - 0.13, y, 0.452).toArray() as [number, number, number], out: at.point(0, 0, 1).sub(at.point(0, 0, 0)).toArray() as [number, number, number] })
      for (const y of [top - 0.07, top - 0.78]) at.box(side - 0.13, y - 0.015, 0.449, 0.035, 0.03, 0.006, 0x15181c, { surface: 'metal' })
      const via = [[side - 0.02, top - 0.16, 0.5], [side, top - 0.45, 0.47], [side - 0.02, top - 0.72, 0.5]].map(([x, y, z]) => at.point(x, y, z).toArray() as [number, number, number])
      lead(loops, port(top - 0.07), port(top - 0.78), c, via)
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
  board(1.3, 0.2, 'TAPE LIBRARY', '#2a2723', '#ffd9a0', lib.x, 2.04, lib.z + 0.03)
  kit.box(lib.x, 1.68, lib.z, 1.34, 0.48, 0.05, dark, { surface: 'satin' })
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
  board(0.9, 0.24, 'CAGE · EDGE', '#c9a227', '#201c12', 4.36, 2.76, -1.4, -Math.PI / 2)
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
  tile.group.userData.object = 'fitted/floor tile'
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
  own('bench drives', () => {
    for (let i = 0; i < 4; i++) kit.box(bench.x - 1.25, 0.93 + i * 0.035, bench.z - 0.05, 0.16, 0.03, 0.22, 0x9d998f, { turn: (rng() - 0.5) * 0.4, surface: 'metal' })
  })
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

  bundle(loops)
  // An old screen on the bench with the list of jobs.
  own('bench screen', () => {
    kit.box(bench.x, 0.93, 8.7, 0.3, 0.05, 0.26, beige, { surface: 'satin' })
    kit.box(bench.x, 0.98, 8.68, 0.74, 0.54, 0.34, beige, { surface: 'satin' })
    own('bench keyboard', () => {
      keyboardBody(kit.at(bench.x, 0.93, 8.3, Math.PI), { w: 0.46, shell: 0x827e74, keys: 0xaaa598 })
    })
    // The old screen's surround, its knobs and light, and the vents down its sides.
    for (const [u, y, w, h] of [[0, 1.47, 0.74, 0.03], [0, 0.98, 0.74, 0.05], [-0.345, 1.03, 0.05, 0.44], [0.345, 1.03, 0.05, 0.44]]) kit.box(bench.x + u, y, 8.505, w, h, 0.012, 0x9d998f, { surface: 'satin' })
    for (const u of [-0.27, -0.21]) kit.box(bench.x + u, 0.99, 8.496, 0.028, 0.028, 0.012, 0x6b675d, { surface: 'satin' })
    kit.box(bench.x + 0.27, 1.0, 8.497, 0.012, 0.008, 0.004, 0x6fbf8a, { surface: 'glow', power: 1.8 })
    for (const side of [-1, 1]) for (let i = 0; i < 9; i++) kit.box(bench.x + side * 0.371, 1.12 + i * 0.03, 8.72, 0.004, 0.011, 0.2, 0x4a463e)
  })
  kit.box(-0.55, 2.05, 8.78, 0.5, 0.04, 0.44, steel, { surface: 'metal' })
  // Shelves of boxed spares by the west wall.
  for (const y of [0.1, 0.75, 1.4, 2.05]) kit.box(-5.75, y, 6.6, 0.45, 0.04, 1.9, steel, { surface: 'metal' })
  for (const z of [5.7, 7.5]) kit.box(-5.75, 0, z, 0.45, 2.1, 0.05, steel, { surface: 'metal' })
  for (const y of [0.14, 0.79, 1.44]) for (let z = 5.95; z < 7.3; z += 0.45) if (rng() < 0.85) kit.box(-5.75, y, z, 0.38, 0.22 + rng() * 0.3, 0.38, [0x9c7b4f, 0x8a6a45, beige][Math.floor(rng() * 3)])

  securityCamera(scene, 2.9, HEIGHT - 0.2, 0.2, -Math.PI / 2).set(true)

  // Warm light in pools under bare tubes, dim between them, and colder light off the machines.
  const lamps: Lamp[] = []
  const lamp = (x: number, y: number, z: number, color: number, power: number, reach: number) => lamps.push({ at: new THREE.Vector3(x, y, z), color, power, reach })
  for (const [x, z, power] of [[-3.8, 0.9, 5.5], [-0.4, 0.9, 2], [2.8, -0.6, 4.5], [6.1, -2.4, 3.5], [-2.8, 7, 5], [1.8, 6.6, 3], [6.2, 6, 5]]) {
    kit.box(x, HEIGHT - 0.075, z, 1.2, 0.075, 0.22, 0x3c3934, { surface: 'metal' })
    kit.box(x, HEIGHT - 0.092, z, 1.1, 0.018, 0.12, 0xffdfae, { surface: 'glow', power: power < 2.5 ? 0.55 : 1.35 })
    for (const s of [-0.6, 0.6]) kit.box(x + s, HEIGHT - 0.1, z, 0.04, 0.1, 0.23, 0x2a2723, { surface: 'metal' })
    lamp(x, HEIGHT - 0.3, z, 0xffb366, power * 0.45, 4.5)
  }
  // Amber work lamps over the main aisle, grazing the fronts of the cabinets as in the night office, and cold air low down.
  const bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa850).multiplyScalar(3), fog: false })
  const shaft = (x: number, z: number) => {
    const light = new THREE.SpotLight(0xff9d40, 16, 4, 0.8, 0.7, 1.6)
    light.position.set(x, 2.45, 0.15 + z * 0.15)
    light.target.position.set(x, 0.9, 0.15 + z)
    light.castShadow = true
    light.shadow.mapSize.set(512, 512)
    light.shadow.bias = -0.0008
    light.shadow.normalBias = 0.02
    light.shadow.radius = 3
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.035, 0.07), bulb)
    head.position.set(x, 2.3, 0.15 + z * 0.8)
    // Hung from the ceiling on a rod.
    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.016, HEIGHT - 2.315, 0.016), new THREE.MeshStandardMaterial({ color: 0x23282e, roughness: 0.5, metalness: 0.6 }))
    rod.position.set(x, (HEIGHT + 2.315) / 2, 0.15 + z * 0.8)
    scene.add(light, light.target, head, rod)
  }
  for (const x of [-3.6, -1.2]) for (const z of [-0.95, 0.95]) shaft(x, z)
  for (const [x, z] of [[-4.4, 0.15], [-0.6, 0.15], [-2.8, -3.4]]) {
    const light = new THREE.PointLight(0x5aa8ff, 2.2, 2.6, 1.6)
    light.position.set(x, 0.25, z)
    scene.add(light)
  }
  // The tubes that work best cast real shadows, in pools with dark between them.
  for (const [x, z, power] of [[-3.8, 0.9, 30], [2.8, -0.6, 36], [-2.8, 7, 40], [6.2, 6, 34], [6.1, -2.4, 22]]) {
    const light = new THREE.SpotLight(0xffac5c, power, 6.5, 1.15, 0.8, 1.6)
    light.position.set(x, HEIGHT - 0.14, z)
    light.target.position.set(x, 0, z + 0.05)
    light.castShadow = true
    light.shadow.mapSize.set(1024, 1024)
    light.shadow.bias = -0.0008
    light.shadow.normalBias = 0.02
    light.shadow.radius = 4
    scene.add(light, light.target)
  }
  lamp(-3.6, 1.45, 8.25, 0xffb45e, 1.8, 2.6)
  lamp(-2.6, 1.3, -3.55, 0x6fc3d6, 1.3, 3)
  lamp(0.55, 1.5, -3.6, 0x6ab8ff, 1, 2.6)
  lamp(7.5, 2.4, 2.6, 0x55e09a, 1, 2.4)
  lamp(6.2, 2.2, -3.4, 0x7f97c8, 2, 4)
  lamp(-5, 2, 2.9, 0x7f97c8, 1.6, 4)
  for (const x of [-3.6, -0.6]) lamp(x, 0.7, 0.2, 0x4fd185, 0.35, 2)
  // What spills down the aisles onto the fronts of the cabinets.
  for (const [x, z] of [[-4.6, -0.7], [-2.6, -0.7], [-0.8, -0.7], [-3.6, 1], [-1.4, 1], [0.6, 1], [5.6, -2.5], [7, -2.5], [-5.7, -1.2], [-5.7, 1.2]]) lamp(x, 1.9, z, 0xffc080, 1.3, 2.4)
  scene.add(new THREE.HemisphereLight(0x7890c4, 0x3d2c20, 0.5))

  kit.build(scene, false)
  const lit = new THREE.Group()
  faces.build(lit, false)
  for (const mesh of [...lit.children] as THREE.InstancedMesh[]) {
    const material = mesh.material as THREE.MeshStandardMaterial
    if (material instanceof THREE.MeshStandardMaterial) material.color.setScalar(1.9)
    scene.add(mesh)
  }
  // There is no sky down here for bare metal to reflect, so it has to take some light of its own.
  scene.traverse((o) => {
    if (o instanceof THREE.InstancedMesh && o.material instanceof THREE.MeshStandardMaterial && o.material.metalness > 0.5) Object.assign(o.material, { metalness: 0.28, roughness: 0.42 })
  })

  const unseen = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), stops.length)
  const m = new THREE.Matrix4()
  stops.forEach(([x, z, w, d], i) => unseen.setMatrixAt(i, m.makeScale(w, 1, d).setPosition(x, 0.5, z)))
  unseen.userData.seeThrough = true
  unseen.computeBoundingSphere()
  unseen.visible = false
  scene.add(unseen)

  for (const l of gear.leds) leds.push({ at: l.position, turn: l.turn, color: l.color, phase: l.phase, w: l.w, h: l.h })
  const ledMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial(), leds.length)
  const tint = new THREE.Color()
  leds.forEach((l, i) => {
    ledMesh.setMatrixAt(i, m.makeRotationY(l.turn).scale(new THREE.Vector3(l.w, l.h, 1)).setPosition(l.at))
    ledMesh.setColorAt(i, tint.set(l.color))
  })
  scene.add(ledMesh)

  const changing = jobAt.map(({ job, at, turn }) => ({ job, ...jobFront(scene, job, at, turn) }))

  let shown: Record<string, Shown> = {}, last = 0
  let listed = ''
  const drawList = (g: CanvasRenderingContext2D) => {
    g.fillStyle = '#171a12'
    g.fillRect(0, 0, 680, 460)
    g.textBaseline = 'top'
    g.fillStyle = '#e8e2cc'
    g.font = '700 46px ' + FONT
    g.fillText('WHAT PEOPLE CAN USE', 34, 30)
    rockyJobs.forEach((job, i) => {
      const look = shownBy(shown, job).look
      g.fillStyle = INK[look]
      g.font = '700 40px ' + FONT
      g.fillText(`${job.service} · ${job.server}`, 34, 130 + i * 100, 440)
      g.fillText(look === 'healthy' ? 'UP' : job.down, 490, 130 + i * 100, 130)
    })
  }
  const list = screenPicture(() => ({
    system: 'linux', name: 'Bench', tiles: ['#6ea2f5', '#252b3a', '#2f6fc4'],
    panes: [
      { title: 'Terminal', at: [62, 0, 38, 60], terminal: true, tabs: ['~', 'vault-01', 'web-02'], lines: [['ops@bench:~$ _', 'said']] },
      { title: 'Services', at: [0, 4, 80, 96], art: { w: 680, h: 460, draw: drawList } },
    ],
  }))
  flat(0.64, 0.44, screenMaterial(list.texture, 0.85), bench.x, 1.25, 8.505, Math.PI)

  for (const [x, y, z] of wheels) {
    const front = z < -4
    piece(new THREE.TorusGeometry(0.1, 0.014, 6, 14), 0xb0362c, front ? x : x + (x > 7 ? -0.12 : 0.12), y, front ? z + 0.12 : z, 0, front ? 0 : Math.PI / 2)
  }
  // The small round parts are drawn together, then every lamp is worked out once.
  const before = new Set(scene.children)
  flatten(scene, loose)
  for (const made of scene.children) if (!before.has(made)) made.userData.object = 'fitted/basement fixtures'
  const unbake = bakeLights(scene, new THREE.Box3(new THREE.Vector3(-6.2, -0.2, -4.7), new THREE.Vector3(8.2, HEIGHT + 0.2, 9.2)), lamps)

  const spots: Spot[] = [
    ...changing.map(({ job, spot }): Spot => ({ kind: 'job', id: job.id, name: `${job.server}: ${job.title}`, ...spot() })),
    { kind: 'desk', name: 'Ticket screen', at: [bench.x, 1.25, 8.5], box: [0.74, 0.54, 0.1] },
    { kind: 'desk', name: 'About the Rocky VM', at: [door.x + 0.09, 1.5, door.z - 1.25], box: [0.1, 0.87, 0.82] },
  ]

  const mood: Mood = { bloom: { strength: 0.45, radius: 0.35, threshold: 0.9 }, shade: 1.3, vignette: 0.3, exposure: 1.55 }

  return {
    spots,
    dispose: unbake,
    mood,
    finish(renderer: THREE.WebGLRenderer, solid: THREE.Object3D[]) {
      scene.environment = nightStudio(renderer)
      scene.environmentIntensity = 0.55
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = THREE.PCFShadowMap
      renderer.shadowMap.autoUpdate = false
      renderer.shadowMap.needsUpdate = true
      for (const o of solid) if (o.visible) o.castShadow = o.receiveShadow = !((o as THREE.Mesh).material instanceof THREE.MeshBasicMaterial)
    },
    set(next: Record<string, Shown>) {
      shown = next
      const looks = rockyJobs.map((job) => shownBy(shown, job).look).join()
      if (looks !== listed) { listed = looks; list.paint() }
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
