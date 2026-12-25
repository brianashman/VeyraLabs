/**
 * The Ubuntu hosting hall: bright and cool, two glass-walled aisles of thin identical servers either side of a main
 * aisle, tidy trays overhead, and a small glass control room by the entrance.
 */
import { bundle } from '../../places/lead'
import { wire } from '../../places/wired'
import { keyboardBody, monitorBody } from '../../night/gear'
import * as THREE from 'three'
import { contactShadows } from '../../places/look'
import { nightStudio, type Mood } from '../../places/finish'
import type { Scape } from '../../places/sound'
import { own, Kit, panel, random } from '../../night/kit'
import { painted, screenMaterial, sign } from '../../night/textures'
import { screenPicture } from '../../screens/picture'

/** The programs on the control desk's computer, in the dock's order. */
const DESK_TILES = ['#6ea2f5', '#252b3a', '#7a5a9e', '#23806f', '#5a7a3c', '#a6543f']
import { blue, COLOR, FONT, green, INK, jobFront, jobRecess, off, shownBy } from './front'
import { jobs, type Shown } from './jobs'
import * as props from '../dataprops'
import { deskPhone } from '../equipment'
import { papers } from '../../site/night-notes'
import { flatten } from '../../night/flatten'
import { badgeReader, securityCamera, slidingDoor } from '../fittings'
import { glassWall } from '../../places/glassWall'
import { inUse } from '../../places/inUse'
import { shadersOn } from '../../places/shadersOn'
import { thrifty } from '../../places/thrifty'
import * as small from '../smallprops'
import { chair } from './lowpoly'
import { stageOf } from '../../stage/stage'
import * as hardware from './hardware'
import * as floor from './floor'
import * as feedroom from './feedroom'
import { createHands } from '../../places/hands'
import type { Deed } from '../../places/sound'
import { inHand, items, type Shift } from './items'
import { FAILED, progress, type Hall } from '../../site/hall'

export const start = { x: 0.2, z: 8.2, yaw: 0 }
const STRIP = 0xf4f9ff

// Loud, cool fans: the cooling units along the back and the two aisles.
export const sound: Scape = {
  floor: (x) => x > 8 ? 'tile' : 'metal',
  beds: [...[-7, -3.4, 3.8, 8].map((x) => ({ at: [x, 1.6, floor.FAR + 0.6] as const, kind: 'fan' as const, level: 0.55 })),
    ...[-3.45, 3.85].map((x) => ({ at: [x, 1.4, -1] as const, kind: 'fan' as const, level: 0.4 })),
    { at: [0.2, 1.4, -15.5] as const, kind: 'fan' as const, level: 0.6 }, { at: [-10, 1.4, -19] as const, kind: 'fan' as const, level: 0.45 }],
  events: [{ at: [6.3, 0.8, 4.4], sound: 'typing', every: [9, 25] }],
}

export type Spot = { name: string; at: [number, number, number]; box: [number, number, number] } & ({ kind: 'job'; id: string } | { kind: 'desk' } | { kind: 'hand'; id: string })

/** Where access control and cameras plug in: the door to the server floor, and the view down the main aisle. */
export const security = { door: { x: 0.2, z: 3.2, width: 1.5 }, camera: { x: 0.2, y: 2.75, z: -4.6 } }

/** Four rows of racks: each pair faces across a glass-walled aisle. `face` is which way the fronts look along x. */
const ROWS = [{ x: -4.85, face: 1 }, { x: -2.05, face: -1 }, { x: 2.45, face: 1 }, { x: 5.25, face: -1 }]
const AISLES = [-3.45, 3.85]
const SLOTS = Array.from({ length: 8 }, (_, i) => -3.45 + i * 0.64)
/** Which row and slot each job's server is in. */
const HOME: Record<string, [number, number]> = { 'disk-deleted-log': [0, 4], 'web-wrong-address': [1, 5], 'process-runaway': [2, 3] }

const wall = 0x8b96a6, frame = 0x8a98a5, rackColor = 0x29323b
// The hall is kept dim and lamp-lit, so the far end falls away into deep blue.
const AIR = new THREE.Color(0x0e1622)

/** A soft round spot. */
function fade() {
  return painted(64, 64, (g) => {
    const soft = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    soft.addColorStop(0, '#ffffff')
    soft.addColorStop(0.35, '#ffffff55')
    soft.addColorStop(1, '#ffffff00')
    g.fillStyle = soft
    g.fillRect(0, 0, 64, 64)
  }).texture
}

export function build(scene: THREE.Scene, body: { camera: THREE.Camera; play: (deed: Deed, at: [number, number, number]) => void }) {
  const kit = new Kit(), rng = random(5)
  const flat = (w: number, h: number, material: THREE.Material, x: number, y: number, z: number, turn = 0) => panel(scene, w, h, material, new THREE.Vector3(x, y, z), turn)

  // What stops the walker without hiding anything: glass panes, and unseen stops round the chairs.
  const panes: [number, number, number, number, number, number][] = [], stops: [number, number, number, number][] = []
  const glass = (x: number, z: number, w: number, d: number, top = 2.5) => {
    panes.push([x, 0.08, z, w, top - 0.08, d])
    const along = w > d, length = along ? w : d, n = Math.max(1, Math.round(length / 1.3))
    for (const y of [0, top]) kit.box(x, y, z, along ? w : 0.07, 0.08, along ? 0.07 : d, frame, { surface: 'metal' })
    for (let i = 0; i <= n; i++) {
      const s = -length / 2 + (i * length) / n
      kit.box(x + (along ? s : 0), 0, z + (along ? 0 : s), 0.05, top + 0.08, 0.05, frame, { surface: 'metal' })
    }
  }

  // A pale raised floor, cooler and perforated inside the aisles, with a line down the main one.
  const tiles: { x: number; z: number; color: number }[] = []
  for (let x = -7; x < 7.9; x += 0.6) for (let z = floor.NORTH; z < 9; z += 0.6) {
    const cold = z < 1.8 && z > -3.9 && AISLES.some((a) => Math.abs(x + 0.3 - a) < 0.95)
    tiles.push({ x: x + 0.3, z: z + 0.3, color: cold ? 0x628fb3 : 0x939da6 })
    if (cold) for (let i = 0; i < 4; i++) kit.box(x + 0.3, 0.001, z + 0.12 + i * 0.12, 0.42, 0.002, 0.035, 0x3d5a70)
  }
  for (const x of [-0.95, 1.35]) kit.box(x, 0.002, 0.1, 0.06, 0.003, 6, blue, { surface: 'satin' })
  const wear = random(11)
  const kinds = [0.24, 0.42, 0.62].map((roughness) => ({ roughness, list: [] as typeof tiles }))
  for (const t of tiles) kinds[Math.floor(wear() * 3)].list.push(t)
  for (const { roughness, list } of kinds) {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness, metalness: 0.08 }), list.length)
    const at = new THREE.Matrix4(), shade = new THREE.Color()
    list.forEach((t, i) => {
      mesh.setMatrixAt(i, at.makeScale(0.588, 0.05, 0.588).setPosition(t.x, -0.025, t.z))
      mesh.setColorAt(i, shade.set(t.color).multiplyScalar(0.86 + wear() * 0.26))
    })
    scene.add(mesh)
  }
  kit.box(0.45, -0.056, (floor.NORTH + 9) / 2, 14.9, 0.052, 9 - floor.NORTH, 0x59626b)
  // Light along the foot of the cold aisles, where the chilled air comes up.
  for (const a of AISLES) for (const s of [-1, 1]) kit.box(a + s * 0.93, 0.003, -1.05, 0.025, 0.004, 5.5, 0x6fd0ff, { surface: 'glow', power: 1.5 })

  const run = (x: number, z: number, w: number, d: number) => {
    kit.box(x, 0, z, w, 1.05, d, 0x52616f, { surface: 'satin' })
    kit.box(x, 1.05, z, w + 0.012, 0.05, d + 0.012, 0x2f7ea8, { surface: 'satin' })
    kit.box(x, 1.1, z, w - 0.002, 2.5, d - 0.002, wall)
    const along = w > d, length = along ? w : d
    for (let s = -length / 2 + 1.2; s < length / 2 - 0.3; s += 1.2) kit.box(x + (along ? s : 0), 1.1, z + (along ? 0 : s), along ? 0.014 : w + 0.004, 2.5, along ? d + 0.004 : 0.014, 0xaeb9c3)
  }
  run(0.5, 9, 15, 0.14)
  // The west wall has a doorway into the service corridor.
  const way = floor.CORRIDOR
  run(-7, (floor.NORTH + way.z - way.width / 2) / 2, 0.14, way.z - way.width / 2 - floor.NORTH)
  run(-7, (way.z + way.width / 2 + 9) / 2, 0.14, 9 - way.z - way.width / 2)
  kit.box(-7, 2.45, way.z, 0.14, 1.15, way.width, wall)
  // The east wall has a doorway to the parts store.
  const gap = hardware.STORE
  run(8, (floor.NORTH + gap.door - gap.width / 2) / 2, 0.14, gap.door - gap.width / 2 - floor.NORTH)
  run(8, (gap.door + gap.width / 2 + 9) / 2, 0.14, 9 - gap.door - gap.width / 2)
  kit.box(8, 2.45, gap.door, 0.14, 1.15, gap.width, wall)
  hardware.storeWalls(kit, run)
  stops.push([hardware.RACK.x, hardware.RACK.z, 0.9, 0.62], [11.3, -0.05, 0.46, 1.9], [9, -1.66, 1.2, 0.55], [10.6, 2.6, 0.55, 0.4])
  kit.box(0.5, 3.6, (floor.NORTH + 9) / 2, 15.2, 0.1, 9.2 - floor.NORTH, 0x5d6975)
  // Beams across the ceiling give the eye something to count the length of the hall by.
  for (let z = 7.2; z > floor.NORTH + 1; z -= 3.6) kit.box(0.5, 3.4, z, 15, 0.2, 0.22, 0xc3ccd4)

  // The glass wall to the server floor, with its sliding door drawn back.
  const { door } = security
  glass((-7 + door.x - door.width / 2) / 2, door.z, door.x - door.width / 2 + 7, 0.04)
  glass((door.x + door.width / 2 + 8) / 2, door.z, 8 - door.x - door.width / 2, 0.04)
  const moving: ((dt: number) => void)[] = []
  const entry = props.put(scene, props.aisleDoor(door.width * 1.8, 2.35), door.x, 0, door.z + 0.08)
  entry.group.userData.object = 'fitted/entry door'
  entry.setOpen(1)
  moving.push(entry.tick)
  kit.box(door.x - door.width / 2 - 0.16, 0, door.z + 0.12, 0.1, 1.2, 0.1, frame, { surface: 'metal' })
  badgeReader(scene, door.x - door.width / 2 - 0.16, 1.28, door.z + 0.19, 0).set(true)

  // The two aisles: a glass end wall with an open doorway, and a glass roof on slim frames.
  for (const a of AISLES) {
    for (const s of [-1, 1]) glass(a + s * 0.78, 1.82, 0.36, 0.04, 2.35)
    kit.box(a, 2.35, 1.82, 1.9, 0.1, 0.08, frame, { surface: 'metal' })
    glass(a, -3.82, 1.9, 0.04, 2.35)
    for (let z = -3.8; z <= 1.8; z += 1.12) kit.box(a, 2.38, z, 1.9, 0.04, 0.05, frame, { surface: 'metal' })
    panes.push([a, 2.4, -1, 1.9, 0.015, 5.6])
  }

  // Thin servers, all alike. Each rack's lights are gathered to blink together.
  const leds: floor.Led[] = []
  const patch = random(17)
  const rack = (x: number, z: number, face: number, job: boolean) => {
    const front = x + face * 0.45
    for (const s of [-0.3, 0.3]) kit.box(x, 0, z + s, 0.9, 2.2, 0.025, rackColor, { surface: 'metal' })
    // The back, which the main aisle looks at: a framed mesh door with the machines dim behind it, its cable runs
    // down one side, a handle and a few lights.
    const back = x - face * 0.42
    kit.box(back, 0, z, 0.03, 2.2, 0.58, 0x1c242c, { surface: 'satin' })
    for (const s of [-0.262, 0.262]) kit.box(back - face * 0.022, 0.05, z + s, 0.014, 2.11, 0.04, 0x647380, { surface: 'metal' })
    for (const y of [0.05, 1.1, 2.11]) kit.box(back - face * 0.022, y, z, 0.014, 0.05, 0.49, 0x647380, { surface: 'metal' })
    // Sleds and fan trays seen through the mesh, no two alike.
    for (let y = 0.14; y < 2;) {
      const tall = 0.09 + Math.floor(rng() * 3) * 0.07
      if (y + tall > 2.08) break
      if (y + tall < 1.09 || y > 1.16) kit.box(back - face * 0.016, y, z - 0.07, 0.004, tall - 0.035, 0.34, rng() < 0.5 ? 0x333f4a : 0x27313a, { surface: 'metal' })
      y += tall
    }
    for (const [dz, c] of [[0.14, blue], [0.17, 0xf2c230], [0.2, 0xdfe5ea]]) kit.box(back - face * 0.02, 0.12, z + dz, 0.013, 2.04, 0.013, c, { surface: 'satin', shape: 'round' })
    kit.box(back - face * 0.04, 0.96, z - 0.2, 0.022, 0.18, 0.026, 0xd5dce2, { surface: 'metal' })
    for (let y = 0.34; y < 2; y += 0.3) if (rng() < 0.75) leds.push({ x: back - face * 0.022, y, z: z - 0.16 + rng() * 0.2, turn: (-face * Math.PI) / 2, color: rng() < 0.7 ? green : blue, phase: rng() < 0.5 ? -1 : rng() * 100 })
    for (const y of [0, 2.16]) kit.box(x, y, z, 0.9, 0.05, 0.62, rackColor, { surface: 'metal' })
    // Two mounting rails stand proud of the servers, which sit back in the dark of the cabinet.
    for (const s of [-0.268, 0.268]) kit.box(front - face * 0.012, 0.05, z + s, 0.024, 2.11, 0.032, 0x9aa7b3, { surface: 'metal' })
    kit.box(front - face * 0.3, 0.05, z, 0.04, 2.11, 0.56, 0x10161c)
    const plate = front - face * 0.075
    const units: [y: number, h: number][] = []
    for (let y = 0.1; y < 2.08;) {
      // A job's rack leaves room at eye height for its own screen and drives.
      if (job && y > 0.9 && y < 1.75) { y += 0.075; continue }
      const kind = rng(), tall = kind < 0.62 || y > 1.98 || (job && y > 0.75) ? 0.075 : 0.15, h = tall - 0.016
      const panelled = kind > 0.93
      units.push([y, h])
      kit.box(plate - face * 0.12, y, z, 0.24, h, 0.5, panelled ? 0x20272e : tall > 0.1 ? 0x56626d : 0xaab4be, { surface: 'metal', jitter: 0.07 })
      if (!panelled) {
        // Ears with a handle each side.
        for (const s of [-0.238, 0.238]) kit.box(plate + face * 0.022, y + 0.008, z + s, 0.03, h - 0.016, 0.016, 0xd5dce2, { surface: 'metal' })
        if (tall > 0.1) for (let i = 0; i < 6; i++) {
          // Drives in their sleds, each with a latch.
          kit.box(plate + face * 0.004, y + 0.016, z - 0.155 + i * 0.066, 0.008, h - 0.032, 0.056, 0x1c232a, { surface: 'satin' })
          kit.box(plate + face * 0.01, y + h - 0.034, z - 0.155 + i * 0.066, 0.006, 0.012, 0.04, 0x8a98a5, { surface: 'metal' })
        } else if (kind < 0.16) {
          // A switch: a row of ports.
          for (let i = 0; i < 9; i++) kit.box(plate + face * 0.004, y + 0.017, z - 0.13 + i * 0.038, 0.008, 0.024, 0.026, 0x0c1116)
        } else for (let i = 0; i < 4; i++) kit.box(plate + face * 0.003, y + 0.012, z - 0.04 + i * 0.062, 0.006, h - 0.024, 0.048, 0x2c353e)
        // Green is power and stays lit; blue is traffic and flickers.
        if (rng() < 0.85) leds.push({ x: plate + face * 0.007, y: y + h / 2, z: z - 0.205, turn: (face * Math.PI) / 2, color: green, phase: -1 })
        if (rng() < 0.55) leds.push({ x: plate + face * 0.007, y: y + h / 2, z: z - 0.175, turn: (face * Math.PI) / 2, color: blue, phase: rng() * 100 })
      }
      y += tall
    }
    // A few patch cables, hanging between one unit and another.
    for (let i = 0; i < 4; i++) {
      const y = 0.3 + patch() * 1.5, long = 0.08 + patch() * 0.14, off = -0.2 + patch() * 0.4, color = [blue, 0xf2c230, 0xd9503f, 0x4fae6a][Math.floor(patch() * 4)]
      if (job && y + long > 0.9 && y < 1.75) continue
      kit.box(plate + face * 0.04, y, z + off, 0.006, long, 0.006, color, { surface: 'satin' })
      // Each end plugs into the face of a unit, never into the gap between two.
      for (const end of [y, y + long - 0.012]) {
        const fit = units.map(([at, h]) => Math.min(Math.max(end, at + 0.004), at + h - 0.01)).reduce((best, v) => (Math.abs(v - end) < Math.abs(best - end) ? v : best))
        kit.box(plate + face * 0.0215, fit, z + off, 0.043, 0.006, 0.006, color, { surface: 'satin' })
        if (fit !== end) kit.box(plate + face * 0.04, Math.min(fit, end), z + off, 0.006, Math.abs(fit - end) + 0.006, 0.006, color, { surface: 'satin' })
      }
    }
  }
  ROWS.forEach((row, r) => {
    SLOTS.forEach((z, i) => (row.x === hardware.RACK.x && Math.abs(z - hardware.RACK.z) < 0.1) || rack(row.x, z, row.face, jobs.some((j) => HOME[j.id][0] === r && HOME[j.id][1] === i)))
    // A dark end panel closes each row, with a lit edge on the aisle side and the row's number plate.
    for (const [z, s] of [[SLOTS[0] - 0.335, -1], [SLOTS[7] + 0.335, 1]]) {
      kit.box(row.x, 0, z, 0.94, 2.26, 0.04, 0x1d252d, { surface: 'satin' })
      kit.box(row.x + row.face * 0.44, 0.12, z + s * 0.022, 0.022, 2, 0.006, 0x8fdcff, { surface: 'glow', power: 1.6 })
      kit.box(row.x, 1.62, z + s * 0.024, 0.42, 0.16, 0.008, 0xd9e2e9, { surface: 'satin' })
      for (let k = 0; k <= r; k++) kit.box(row.x - 0.06 * r / 2 + k * 0.06, 1.66, z + s * 0.031, 0.026, 0.08, 0.004, 0x1d5d85)
    }
    // A tidy tray over each row, with its cables in straight coloured runs.
    for (const s of [-0.17, 0.17]) kit.box(row.x + s, 2.72, -1.2, 0.025, 0.06, 5.4, frame, { surface: 'metal' })
    for (let z = -3.8; z < 1.4; z += 0.3) kit.box(row.x, 2.72, z, 0.34, 0.015, 0.03, frame, { surface: 'metal' })
    ;[blue, 0xf2c230, 0xdfe5ea].forEach((c, k) => kit.box(row.x - 0.09 + k * 0.09, 2.735, -1.2, 0.05, 0.035, 5.4, c, { surface: 'satin' }))
    for (const z of [-3.2, -1.2, 0.8]) {
      kit.box(row.x, 2.78, z, 0.02, 0.82, 0.02, frame, { surface: 'metal' })
      kit.box(row.x, 2.76, z, 0.38, 0.025, 0.03, frame, { surface: 'metal' })
    }
  })

  moving.push(...floor.build(scene, kit, { wall: run, pane: (x, y, z, w, h, d) => panes.push([x, y, z, w, h, d]), stops, leds, camera: body.camera }))
  feedroom.fixtures(kit)
  // Things that are only looked at are drawn together once they have settled into their poses.
  const still: THREE.Object3D[] = []
  const prop = <T extends { group: THREE.Group }>(made: T) => { still.push(made.group); return made }
  // Against the entrance wall: a rack of thin servers behind glass, and a spare one on show with a drive out.
  prop(props.put(scene, props.serverStack(40), -6.45, 0.06, 6, Math.PI / 2))
  const shell = props.put(scene, props.glassRack(), -6.45, 0, 6, Math.PI / 2)
  const open = props.put(scene, props.glassRack(), -6.45, 0, 5.3, Math.PI / 2)
  open.setOpen(0.8)
  const sample = props.put(scene, props.thinServer(['ok', 'failed', 'ok', 'ok']), -6.4, 1.1, 5.3, Math.PI / 2)
  sample.pullDrive(1)
  for (const made of [shell, open, sample]) { made.tick(30); prop(made) }
  stops.push([-6.4, 5.65, 0.95, 1.35])
  securityCamera(scene, security.camera.x, security.camera.y, security.camera.z, 0).set(true)

  // The control room: glass on two sides with a doorway from the entrance, a desk under three screens.
  glass(3.2, 4.5, 0.04, 1.9)
  glass(3.2, 8, 0.04, 2)
  glass(5.6, 3.55, 4.7, 0.04)
  // Its door opens to anyone for now; badges can decide once the hall has premises on the site model.
  slidingDoor(scene, 3.2, 6.22, 1.55, () => true)
  kit.box(6.3, 0.72, 4.25, 2.6, 0.05, 0.8, 0xd5dce2, { surface: 'satin' })
  for (const x of [5.1, 7.5]) kit.box(x, 0, 4.25, 0.07, 0.72, 0.7, rackColor, { surface: 'metal' })
  own('control monitors', () => {
    for (const x of [5.75, 6.85]) {
      monitorBody(kit.at(x, 0.77, 4.1), 0.83, 0.466, 0.18)
      keyboardBody(kit.at(x, 0.77, 4.45), { shell: 0x232b33, keys: 0x3c4650 })
    }
  })
  // Both screens run from one PC under the desk.
  const leads = new THREE.Group()
  scene.add(leads)
  wire(leads, kit.at(6.3, 0, 4.25), { screens: [[-0.55, -0.15], [0.55, -0.15]], top: 0.77, back: -0.45, tower: [0.93, -0.1] })
  bundle(leads)
  const stage = stageOf(scene)
  for (const [i, x, z, turn] of [[0, 5.6, 5.2, Math.PI - 0.3], [1, 7.1, 5.4, Math.PI + 0.5]]) {
    stage.thing(i ? 'other control room chair' : 'control room chair', { rel: { floor: [x, z], yaw: turn }, mass: 9, friction: 0.35, name: 'the chair' }, (_, group) => chair(group as unknown as THREE.Scene, 0, 0, 0))
  }
  // A plain bench to wait on by the entrance.
  kit.box(-5.6, 0.42, 8.45, 2, 0.08, 0.5, 0x2f7ea8, { surface: 'satin' })
  for (const x of [-6.45, -4.75]) kit.box(x, 0, 8.45, 0.08, 0.42, 0.44, frame, { surface: 'metal' })

  // Light: long cool strips, evenly spaced.
  const lamps: { light: THREE.PointLight; strip: THREE.MeshBasicMaterial; power: number; cut: boolean; warm: boolean; shadow: boolean }[] = []
  for (const [x, z, power] of [[-3.45, -1, 20], [0.2, -2.4, 22], [0.2, 1.4, 22], [3.85, -1, 20], [-3.6, 6.2, 30], [0.2, 6.2, 9], [5.6, 5.6, 8], [0.2, -6.4, 22], [0.2, -10.6, 22], [0.2, -15.5, 14], [0.2, -19.6, 24], [-8.2, -9.4, 9], [-10.4, -17, 24]]) {
    const strip = new THREE.MeshBasicMaterial({ color: STRIP })
    const tube = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 2.2), strip)
    tube.position.set(x, 3.58, z)
    scene.add(tube)
    // People's side of the glass is warm; the machines' side is cool.
    const warm = z > 3.5
    // Down the main aisle and in the control room the strips are cool, between the amber of the racks and the doors.
    const cool = warm ? x > 5 : x === 0.2 && z > -12
    const light = new THREE.PointLight(cool ? 0x9fbcf5 : warm ? 0xffc285 : 0xffc58a, power, 11, 1.6)
    light.position.set(x, 3.1, z)
    scene.add(light)
    lamps.push({ light, strip, power, cut: x > 0 && z < 2 && z > -12, warm, shadow: warm ? x !== 0.2 : x === 0.2 && z > -3 })
  }
  const sky = new THREE.HemisphereLight(0x7890c4, 0x3d2c20, 0.2)
  scene.add(sky)
  scene.fog = new THREE.Fog(AIR.clone(), 12, 68)
  let others: { light: THREE.PointLight; power: number }[] | undefined
  // Lit as the night office is: rack lights and lamps glow, the camera opened up.
  const mood: Mood = { bloom: { strength: 0.48, radius: 0.35, threshold: 0.85 }, shade: 1.3, vignette: 0.28, exposure: 1.55 }
  // Warm lamps over the racks, and cool light from the far end and up from the chilled floor.
  const beams: { light: THREE.SpotLight; power: number }[] = []
  const cold: THREE.PointLight[] = []
  const beam = (color: number, power: number, from: readonly [number, number, number], to: readonly [number, number, number], angle: number, reach: number) => {
    const light = new THREE.SpotLight(color, power, reach, angle, 0.7, 1.6)
    light.position.set(...from)
    light.target.position.set(...to)
    light.castShadow = true
    light.shadow.mapSize.set(1024, 1024)
    light.shadow.bias = -0.0006
    light.shadow.normalBias = 0.02
    light.shadow.radius = 4
    scene.add(light, light.target)
    beams.push({ light, power })
    return light
  }
  // Only the lamps of the aisle the walker is nearer cast shadows: a graphics card has only so many to give.
  const over = AISLES.map((a) => [-1, 1].flatMap((side) => [-2.5, 0.3].map((z) => beam(0xffac5c, 19, [a + side * 0.2, 3.0, z], [a + side * 0.95, 1.0, z - 0.15], 0.74, 4.2))))
  let shaded = 0
  over[1].forEach((light) => (light.castShadow = false))
  beam(0x9ab8ff, 45, [AISLES[0], 3.2, -5.2], [AISLES[0], 0, -0.6], 0.5, 11)
  for (const a of AISLES) for (const z of [-2.2, 0.6]) {
    const light = new THREE.PointLight(0x6fb8ff, 1.6, 2.4, 1.6)
    light.position.set(a, 0.3, z)
    scene.add(light)
    cold.push(light)
  }
  // In the control room the screens light the wall and the desk, and one warm lamp stands at the end of the desk.
  for (const [x, y, z, color, power, reach] of [[7.45, 1.45, 6.6, 0x6fb0ff, 1.8, 2.6], [5.15, 1.45, 4.55, 0xffa850, 1.2, 3], [7.3, 2.1, 7.9, 0xffa850, 4, 3.5]]) {
    const light = new THREE.PointLight(color, power, reach, 1.6)
    light.position.set(x, y, z)
    scene.add(light)
    cold.push(light)
  }
  // A small warm lamp on top of each rack, over its front.
  const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb266).multiplyScalar(3.2), fog: false })
  const housing = new THREE.MeshStandardMaterial({ color: 0x23282e, roughness: 0.4, metalness: 0.6 })
  for (const row of ROWS) for (let i = 0; i < 8; i += 2) {
    const x = row.x + row.face * 0.5, z = SLOTS[i] + 0.32
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.035, 0.26), lamp)
    head.position.set(x, 2.33, z)
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 0.3), housing)
    hood.position.set(x - row.face * 0.01, 2.36, z)
    // It stands on a short stalk off the top of its rack.
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.165, 0.02), housing)
    stalk.position.set(row.x + row.face * 0.44, 2.28, z + 0.08)
    scene.add(head, hood, stalk)
  }
  let gl: THREE.WebGLRenderer
  // Comes on when the cage loses power: red, slowly pulsing, over the cage and the file servers.
  const emergency = [[floor.CAGE.x, floor.CAGE.z - 1.2], [4.6, -2]].map(([x, z]) => {
    const light = new THREE.PointLight(0xff3424, 0, 8, 1.6)
    light.position.set(x, 2.9, z)
    const lens = new THREE.MeshBasicMaterial({ color: 0x3a1512 })
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.1), lens)
    lamp.position.set(x, 3.56, z)
    scene.add(light, lamp)
    return { light, lens }
  })
  let cut = false, warn = false, dim = 0
  const hue = new THREE.Color(), unlit = new THREE.Color(0x11161c)

  // Each job's rack front: a screen, a beacon on top, a strip of drive lights and one of fan lights.
  const fronts = jobs.map((job) => {
    const [r, i] = HOME[job.id], row = ROWS[r], z = SLOTS[i], turn = (row.face * Math.PI) / 2
    const at = kit.at(row.x, 0, z, turn)
    jobRecess(at)
    return { job, at, turn }
  })
  kit.box(7.55, 0, 8.6, 0.8, 0.9, 0.5, 0xd5dce2, { surface: 'satin' })
  kit.box(-4.2, 1.5, 8.85, 0.9, 0.04, 0.24, frame, { surface: 'metal' })
  // What the signs over the doorways are fixed to.
  kit.box(door.x, 2.5, door.z + 0.03, 1.94, 0.5, 0.05, frame, { surface: 'metal' })
  for (const a of AISLES) kit.box(a, 2.45, 1.845, 0.94, 0.3, 0.035, frame, { surface: 'metal' })
  kit.box(5.6, 2.55, 3.57, 1.34, 0.34, 0.035, frame, { surface: 'metal' })
  kit.box(security.camera.x, 2.8, -4.62, 0.05, 0.8, 0.05, frame, { surface: 'metal' })
  kit.box(0.2, 2.28, -5.7, 1.9, 0.88, 0.06, 0x1b232b, { surface: 'satin' })
  for (const x of [-0.6, 1]) kit.box(x, 3.16, -5.7, 0.04, 0.45, 0.04, frame, { surface: 'metal' })
  // A tile lifted by the cage and leant against its neighbour, with the runs below showing.
  kit.box(2.1, 0.001, -6.9, 0.56, 0.003, 0.56, 0x11171d)
  for (const [dx, c] of [[-0.14, blue], [0.02, 0xe8702a], [0.16, 0xe8702a]] as const) kit.box(2.1 + dx, 0.004, -6.9, 0.05, 0.012, 0.56, c, { surface: 'satin' })
  for (let i = 0; i < 9; i++) kit.box(1.76, i * 0.05, -6.9, 0.02 , 0.052, 0.56, 0xc3c9ce, { surface: 'satin' })
  stops.push([1.76, -6.9, 0.1, 0.56])
  kit.build(scene, false)

  const barrier = (list: [number, number, number, number, number, number][], material: THREE.Material) => {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, list.length)
    const m = new THREE.Matrix4()
    list.forEach(([x, y, z, w, h, d], i) => mesh.setMatrixAt(i, m.makeScale(w, h, d).setPosition(x, y + h / 2, z)))
    mesh.userData.seeThrough = true
    mesh.computeBoundingSphere()
    scene.add(mesh)
    return mesh
  }
  const plain = new THREE.MeshStandardMaterial({ color: 0xbfe3f5, transparent: true, opacity: 0.13, roughness: 0.1, metalness: 0.3, depthWrite: false })
  // The first two panes are the wall to the server floor: the first glass anyone sees here.
  const entryWall = barrier(panes.slice(0, 2), plain)
  barrier(panes.slice(2), plain)
  const real = shadersOn() ? glassWall(door.z,
    { from: [0.2, 1.6, 6], low: [-7, 0, door.z], high: [8, 3.55, 8.93] },
    { from: [0.2, 1.6, 0.6], low: [-7, 0, -12], high: [8, 3.55, door.z] }) : undefined
  let photographed = false, ticks = 0
  barrier(stops.map(([x, z, w, d]) => [x, 0, z, w, 1, d]), new THREE.MeshBasicMaterial()).visible = false

  flat(1.9, 0.3, screenMaterial(sign('SERVER FLOOR · UBUNTU', '#1d5d85', '#f2f9ff', 1216, 192, 82), 0.95), door.x, 2.85, door.z + 0.06)
  AISLES.forEach((a, i) => flat(0.9, 0.2, screenMaterial(sign(`AISLE ${'AB'[i]}`, '#e8f4fb', '#1d5d85', 450, 100, 62), 0.95), a, 2.65, 1.87))
  flat(2.2, 0.3, screenMaterial(sign('TIDEWATER COLOCATION · SIMULATED', '#e8edf1', '#24343f', 1320, 180, 66), 0.9), -3.6, 2.6, 8.926, Math.PI)
  flat(1.3, 0.24, screenMaterial(sign('CONTROL ROOM', '#1d5d85', '#f2f9ff', 640, 118, 66), 0.95), 5.6, 2.75, 3.592)

  const ledMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.022, 0.014), new THREE.MeshBasicMaterial(), leds.length)
  const m = new THREE.Matrix4(), tint = new THREE.Color()
  leds.forEach((l, i) => {
    ledMesh.setMatrixAt(i, m.makeRotationY(l.turn).setPosition(l.x, l.y, l.z))
    ledMesh.setColorAt(i, tint.set(l.color))
  })
  ledMesh.userData.seeThrough = true
  scene.add(ledMesh)
  // A soft halo on each, so a rack full of them reads from across the floor.
  const halo = new THREE.BufferGeometry()
  halo.setAttribute('position', new THREE.Float32BufferAttribute(leds.flatMap((l) => [l.x + Math.sin(l.turn) * 0.006, l.y, l.z + Math.cos(l.turn) * 0.006]), 3))
  const haloColors = new THREE.Float32BufferAttribute(new Float32Array(leds.length * 3), 3)
  halo.setAttribute('color', haloColors)
  const haloLook = new THREE.PointsMaterial({ map: fade(), size: 0.075, vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })
  scene.add(new THREE.Points(halo, haloLook))

  const parts = hardware.add(scene)
  const power = feedroom.add(scene)
  const hands = createHands(scene, body.camera, body.play, items({ ...parts.movers, ...power.movers }), inHand)
  let site: Hall | undefined, painted2 = '', clock: number | undefined
  const time = () => clock ?? Date.now()
  let shown: Record<string, Shown> = {}, last = 0
  const changing = fronts.map(({ job, at, turn }) => ({ job, ...jobFront(scene, job, at, turn) }))

  // The control room's two screens: the job board, and the plan of the floor with a mark where each job's server is.
  const drawBoard = (g: CanvasRenderingContext2D) => {
    g.fillStyle = '#0f1f2b'
    g.fillRect(0, 0, 860, 500)
    g.textBaseline = 'top'
    g.fillStyle = '#eef3f6'
    g.font = '700 52px ' + FONT
    g.fillText('CUSTOMER SERVICES', 36, 30)
    jobs.forEach((job, i) => {
      const look = shownBy(shown, job).look
      g.fillStyle = INK[look]
      g.font = '700 50px ' + FONT
      g.fillText(`${job.service} · ${job.server}`, 36, 120 + i * 90, 580)
      g.fillText(look === 'healthy' ? 'UP' : job.down, 650, 120 + i * 90)
    })
    const state = parts.health(time())
    g.fillStyle = state === 'healthy' ? '#35c97a' : state === 'lost' ? '#ff6b5f' : '#efb85f'
    g.fillText(`Shared files · ${FAILED.server}`, 36, 120 + jobs.length * 90, 580)
    g.fillText(state === 'rebuilding' && site ? `${progress(site, time())}%` : state === 'healthy' ? 'UP' : state === 'lost' ? 'LOST' : 'AT RISK', 650, 120 + jobs.length * 90)
  }
  const board = painted(860, 500, drawBoard)
  let night: Shift['screen'], shownNight = ''
  const drawPlan = (g: CanvasRenderingContext2D) => {
    g.fillStyle = '#0f1f2b'
    g.fillRect(0, 0, 860, 500)
    if (night) {
      g.textBaseline = 'top'
      g.fillStyle = night.ringing ? '#efb85f' : '#eef3f6'
      g.font = '700 40px ' + FONT
      g.fillText(night.ringing ? `${night.time}   PHONE RINGING` : night.trace.at(-1)![0] + night.trace.at(-1)![1] === 0 ? `${night.time}   CAGE 2: NO POWER` : `${night.time}   CAGE 2 LOAD`, 30, 20)
      g.strokeStyle = '#ff6b5f'
      g.lineWidth = 2
      g.strokeRect(30, 128, 800, 1)
      for (const [i, ink] of [[0, '#6fb8ff'], [1, '#efb85f']] as const) {
        g.strokeStyle = ink
        g.lineWidth = 6
        g.beginPath()
        night.trace.forEach((p, x) => g.lineTo(30 + (x / Math.max(1, night!.trace.length - 1)) * 800, 320 - p[i] * 16))
        g.stroke()
      }
      g.fillStyle = '#b9d2e6'
      g.font = '500 24px ' + FONT
      night.lines.forEach((l, i) => g.fillText(l, 30, 350 + i * 34, 800))
      return
    }
    ROWS.forEach((row, r) => SLOTS.forEach((_, i) => {
      const job = jobs.find((j) => HOME[j.id][0] === r && HOME[j.id][1] === i)
      g.fillStyle = job ? `#${COLOR[shownBy(shown, job).look].toString(16).padStart(6, '0')}` : '#3d5568'
      g.fillRect(430 + row.x * 70 - 26, 40 + i * 52, 52, 44)
    }))
    g.fillStyle = '#8fc3ee'
    g.font = '700 34px ' + FONT
    g.fillText('A', 188, 484)
    g.fillText('B', 690, 484)
  }
  const plan = painted(860, 500, drawPlan)
  /** The control desk's two screens. Through a shift they show what its computer opens with; before one, the services. */
  const deskLeft = screenPicture(() => ({
    system: 'linux', name: 'Control desk', tiles: DESK_TILES,
    panes: night ? [
      { title: 'Console', at: [0, 0, 38, 100], terminal: true, tabs: ['desk', '~'], size: 28, lines: [['desk> _', 'said']] },
      { title: 'Live log', at: [39.5, 0, 60.5, 100], size: 30, lines: night.lines },
    ] : [
      { title: 'Services', at: [0, 0, 70, 100], art: { w: 860, h: 500, draw: drawBoard } },
      { title: 'Console', at: [71.5, 0, 28.5, 46], terminal: true, tabs: ['desk', '~'], lines: [['desk> _', 'said']] },
      { title: 'Mail', at: [71.5, 48, 28.5, 52], mail: [['Parts store', 'Stock count on Friday'], ['Reception', 'Badge for a visitor'], ['Rota', 'Swaps for next week']], unread: 1 },
    ],
  }))
  const deskRight = screenPicture(() => ({
    system: 'linux', name: 'Control desk', tiles: DESK_TILES, space: 1,
    panes: [
      { title: night ? 'Cage 2 load' : 'Floor plan', at: [0, 0, 70, 100], art: { w: 860, h: 500, draw: drawPlan } },
      { title: 'Handover', at: [71.5, 0, 28.5, 100], doc: 14 },
    ],
  }))
  // Painted again only when something on them is different, not each time the room is told how things stand.
  let leftSaid = '', rightSaid = ''
  const deskAnew = () => {
    const looks = `${jobs.map((job) => shownBy(shown, job).look)} ${parts.health(time())} ${site ? progress(site, time()) : 0}`
    const left = night ? night.lines.join() : looks, right = night ? `${night.time} ${night.ringing}` : looks
    if (left !== leftSaid) { leftSaid = left; deskLeft.paint() }
    if (right !== rightSaid) { rightSaid = right; deskRight.paint() }
  }
  // The big board hung over the main aisle: the whole night at a glance, readable from the door.
  const status = painted(960, 420, (g) => {
    const made = night?.board, ink = !made ? '#8fa3b3' : made.level === 'fault' ? '#ff6b5f' : made.level === 'warning' ? '#efb85f' : '#35c97a'
    g.fillStyle = '#0f1f2b'
    g.fillRect(0, 0, 960, 420)
    g.fillStyle = ink
    g.fillRect(0, 0, 960, 18)
    g.textBaseline = 'top'
    g.font = '700 46px ' + FONT
    g.fillText('HALL STATUS', 34, 38)
    g.textAlign = 'right'
    g.fillText(made ? made.level.toUpperCase() : 'NO SHIFT RUNNING', 926, 38)
    g.textAlign = 'left'
    g.font = '600 40px ' + FONT
    made?.rows.forEach(([name, value], i) => {
      g.fillStyle = '#b9d2e6'
      g.fillText(name, 34, 110 + i * 50)
      g.fillStyle = '#eef3f6'
      g.fillText(value, 360, 110 + i * 50)
    })
  })
  flat(1.84, 0.82, screenMaterial(status.texture, 0.95), 0.2, 2.72, -5.66)
  // The paper notes, each a slip where its item is, and the red tag once tied.
  for (const p of papers('supply').slice(1)) {
    const slip = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.14), new THREE.MeshStandardMaterial({ color: p.flat ? 0xf1e08a : 0xf4f1e6, roughness: 0.9 }))
    slip.position.set(...p.at)
    slip.rotation.set(p.flat ? -Math.PI / 2 : 0, p.flat ? 0 : p.turn, p.flat ? p.turn : 0)
    // Lines of writing on it.
    for (let k = 0; k < 4; k++) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.13 - (k % 3) * 0.02, 0.008), new THREE.MeshBasicMaterial({ color: 0x24343f }))
      line.position.set(-(k % 3) * 0.01, 0.038 - k * 0.025, 0.001)
      slip.add(line)
    }
    scene.add(slip)
  }
  const tag = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.11, 0.008), new THREE.MeshBasicMaterial({ color: 0xd02b20 }))
  tag.position.set(feedroom.RACK.x + 0.268, 0.42, feedroom.RACK.z + 0.42)
  tag.visible = false
  scene.add(tag)
  // The desk phone rings for the shift's calls.
  const phone = props.put(scene, deskPhone('NIGHT DESK'), 7.4, 0.77, 4.15)
  // The night shift's things on the desk, and a place to make coffee.
  const put = (made: Parameters<typeof props.put>[1] & { group: THREE.Group }, x: number, y: number, z: number, turn?: number) => prop(props.put(scene, made, x, y, z, turn))
  stage.prop('mug on the control desk', small.mug(0x3a5f8a), [5.2, 0.77, 4.45], 0.6, { mass: 0.35, name: 'the mug' })
  stage.prop('clipboard', small.clipboard(['HANDOVER', 'THREE TICKETS']), [7.35, 0.77, 4.45], -0.2, { mass: 0.3, name: 'the clipboard' })
  put(small.stickyNotes(['db-01', 'FULL AGAIN']), 6.3, 0.77, 4.5)
  stage.prop('can', small.bottle(0x4c789c, 0.12, 0.033), [6.2, 0.77, 4.15], 0, { mass: 0.35, name: 'the can' })
  put(small.coffeeMachine(), 7.7, 0.9, 8.6, Math.PI)
  stage.prop('kettle', small.kettle(), [7.35, 0.9, 8.55], Math.PI + 0.5, { mass: 1, name: 'the kettle' })
  stage.prop('bin by the kettle', small.bin(), [6.9, 0, 8.65], 0, { mass: 1.5, name: 'the bin' })
  // By the way in, what a visitor is handed and told to wear.
  put(small.leafletRack('SITE RULES'), -1.9, 0, 8.7, Math.PI)
  for (const x of [-4.45, -4.1]) put(small.hardHat(0xdfe5ea), x, 1.54, 8.82, Math.PI)
  stops.push([-1.9, 8.7, 0.34, 0.3])
  flatten(scene, still)
  // Each camera's picture: a plain drawing of what it looks at, with its name and state.
  const view = (name: string, doorway = false) => painted(500, 340, (g) => {
    g.fillStyle = '#141d2b'
    g.fillRect(0, 0, 500, 340)
    const quad = (color: string, ...p: number[]) => {
      g.fillStyle = color
      g.beginPath()
      g.moveTo(p[0], p[1])
      for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1])
      g.fill()
    }
    quad('#2a3442', 0, 340, 185, 190, 315, 190, 500, 340)
    const pool = (x: number, y: number, r: number) => {
      const soft = g.createRadialGradient(x, y, 0, x, y, r)
      soft.addColorStop(0, '#ffb05a88')
      soft.addColorStop(1, '#ffb05a00')
      g.fillStyle = soft
      g.fillRect(x - r, y - r, r * 2, r * 2)
    }
    if (doorway) {
      quad('#24384c', 185, 70, 315, 70, 315, 190, 185, 190)
      quad('#6f93b8', 196, 82, 246, 82, 246, 190, 196, 190)
      quad('#6f93b8', 254, 82, 304, 82, 304, 190, 254, 190)
      pool(130, 250, 120)
    } else for (const side of [-1, 1]) {
      const x = (v: number) => 250 + side * v
      quad('#0d131c', x(250), 20, x(70), 110, x(70), 200, x(250), 320)
      for (let i = 0; i < 4; i++) pool(x(200 - i * 36), 70 + i * 22, 62 - i * 10)
      for (let i = 0; i < 5; i++) quad('#27323f', x(232 - i * 34), 40 + i * 17, x(214 - i * 34), 49 + i * 17, x(214 - i * 34), 290 - i * 21, x(232 - i * 34), 303 - i * 21)
    }
    g.fillStyle = '#10202c'
    g.fillRect(0, 0, 500, 62)
    g.textBaseline = 'middle'
    g.fillStyle = '#eef3f6'
    g.font = '700 34px ' + FONT
    g.fillText(name, 18, 32)
    g.fillStyle = '#35c97a'
    g.fillRect(378, 22, 18, 18)
    g.fillText('LIVE', 408, 32)
  }).texture
  // A wall of screens at the end of the control room: the board, the plan, and the views of the floor.
  props.put(scene, props.monitorWall([board.texture, plan.texture, view('AISLE A'), view('MAIN AISLE'), view('AISLE B'), view('ENTRANCE', true)]), 7.66, 0.25, 6.6, -Math.PI / 2)
  flat(0.82, 0.47, screenMaterial(deskLeft.texture, 0.95), 5.75, 1.2, 4.12)
  flat(0.82, 0.47, screenMaterial(deskRight.texture, 0.95), 6.85, 1.2, 4.12)

  const spots: Spot[] = [
    ...changing.map(({ job, spot }): Spot => ({ kind: 'job', id: job.id, name: `${job.server}: ${job.title}`, ...spot() })),
    { kind: 'desk', name: 'Control desk', at: [6.3, 1.2, 4.14], box: [2.1, 0.56, 0.14] },
    ...hands.spots.map(({ id, name, at, box }): Spot => ({ kind: 'hand', id, name, at, box })),
  ]

  return {
    spots,
    active: (spot: Spot) => spot.kind !== 'hand' || hands.active(spot.id),
    use: hands.use,
    bounds: floor.BOUNDS,
    mood,
    finish(renderer: THREE.WebGLRenderer, solid: THREE.Object3D[]) {
      gl = renderer
      scene.environment = nightStudio(renderer)
      scene.environmentIntensity = 0.55
      // A few lamps cast shadows. Nothing that does so moves, so they are worked out once.
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = THREE.PCFShadowMap
      renderer.shadowMap.autoUpdate = false
      renderer.shadowMap.needsUpdate = true
      for (const o of solid) if (o.visible) o.castShadow = o.receiveShadow = !((o as THREE.Mesh).material instanceof THREE.MeshBasicMaterial)
      for (const l of lamps) if (l.shadow) {
        l.light.castShadow = true
        l.light.shadow.mapSize.set(1024, 1024)
        l.light.shadow.bias = -0.002
        l.light.shadow.normalBias = 0.02
        l.light.shadow.radius = 4
      }
      contactShadows(scene, solid.filter((o) => o.visible), { area: [-13, floor.FAR, 14, 9], y: 0.008, dark: 0.55 }, 32)
    },
    shut: power.shut,
    shift(next: Shift) {
      site = next.drive
      night = next.screen
      cut = !!next.dark
      warn = !!next.warn
      tag.visible = !!next.tagged
      phone.setState(next.screen?.ringing ? 'ringing' : 'ok')
      const now = JSON.stringify(night ?? null)
      if (now !== shownNight) { shownNight = now; plan.paint(); status.paint(); deskAnew() }
      clock = next.now
      parts.set(next.drive)
      power.set(next.feed)
      hands.set(next)
    },
    set(next: Record<string, Shown>) {
      shown = next
      board.paint()
      plan.paint()
      deskAnew()
      for (const c of changing) c.set(shownBy(next, c.job))
    },
    tick(now: number) {
      const t = now / 1000
      // Over about three seconds the hall there goes dark, rack lights dying from the top row down.
      dim = Math.max(0, Math.min(1, dim + (cut ? 1 : -1) * Math.min(0.05, (now - last) / 1000) / 3))
      for (let i = 0; i < leds.length; i++) {
        const l = leds[i], dead = l.x > 2 && l.z < 0 && dim > 0.05 + (2.2 - l.y) / 2.4
        const lit = !dead && (l.phase < 0 || Math.sin(t * 7 + l.phase) > -0.2)
        ledMesh.setColorAt(i, tint.set(lit ? l.color : off))
        if (!lit) tint.setRGB(0, 0, 0)
        haloColors.setXYZ(i, tint.r, tint.g, tint.b)
      }
      haloColors.needsUpdate = true
      const near = body.camera.position.x < 0.2 ? 0 : 1
      if (near !== shaded && gl) {
        shaded = near
        over.forEach((set, i) => set.forEach((light) => (light.castShadow = i === near)))
        gl.shadowMap.needsUpdate = true
      }
      for (const b of beams) b.light.intensity = b.power * (1 - dim * 0.85)
      ;(scene.fog as THREE.Fog).color.copy(AIR)
      if (!others) {
        const known = new Set<THREE.Object3D>([...lamps.map((l) => l.light), ...emergency.map((e) => e.light), ...cold])
        others = []
        scene.traverse((o) => { if (o instanceof THREE.PointLight && !known.has(o)) others!.push({ light: o, power: o.intensity }) })
        for (const o of others) o.light.intensity = o.power * 0.25
      }
      for (const l of lamps) {
        const left = 1 - dim * (l.cut ? 1 : 0.65)
        // People's side stays bright enough to work by; over the machines the strips are turned well down.
        const turned = l.warm ? 0.45 : 0.2
        l.light.intensity = l.power * left * turned
        l.strip.color.copy(unlit).lerp(hue.set(STRIP), left * turned)
      }
      sky.intensity = 0.2 * (1 - dim * 0.8)
      const beat = dim * (0.65 + 0.35 * Math.sin(t * 3))
      // Amber while a feed is overloaded: something to see before anything is lost. Red once it is. Only the lamps
      // glow much, so the racks stay readable; the pulse is slow, and still with reduced motion.
      const still = document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches
      const amberBeat = !beat && warn ? still ? 1 : 0.65 + 0.35 * Math.sin(t * 2) : 0
      for (const e of emergency) {
        e.light.color.set(amberBeat ? 0xff7300 : 0xff3424)
        e.light.intensity = 14 * beat + 2.5 * amberBeat
        e.lens.color.set(0x3a1512).lerp(hue.set(amberBeat ? 0xff8c00 : 0xff5a45), beat || amberBeat)
      }
      if (ledMesh.instanceColor) ledMesh.instanceColor.needsUpdate = true
      for (const c of changing) c.tick(t)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      for (const move of moving) move(dt)
      parts.tick(dt)
      power.tick(dt)
      hands.tick(dt)
      phone.tick(dt)
      if (real && gl) {
        // Off on Low. The pictures are taken after a couple of frames, once the lamps and shadows are settled.
        const on = inUse.name !== 'low' && !thrifty()
        if (on && !photographed && ticks++ > 2 && !dim) { real.photograph(gl, scene, entryWall); photographed = true }
        entryWall.material = on && photographed ? real.material : plain
        real.lit.value = 1 - dim * 0.8
      }
      const state = `${parts.health(time())} ${site ? progress(site, time()) : 0}`
      if (state !== painted2) { painted2 = state; board.paint(); deskAnew() }
    },
  }
}
