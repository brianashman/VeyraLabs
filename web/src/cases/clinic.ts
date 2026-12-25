import { behind } from '../places/wired'
import { cupboardBody, keyboardBody, monitorBody, phoneBody, printerBody, serverBody, switchBody } from '../night/gear'
import { bundle, lead, run as wires } from '../places/lead'
import { workstation } from '../stage/typing'
import { stageOf } from '../stage/stage'
import * as THREE from 'three'
import { panel, random, type Kit, own } from '../night/kit'
import { painted, screenMaterial, sign } from '../night/textures'
import { screenPicture } from '../screens/picture'
import { coatStand, examBed, filingCabinet, laptop, medicineCabinet, officeChair, wallClock } from './props'
import { MORNING } from './clinicSite'
import { cable } from './dataprops'
import { daylight, lamp, sunThrough } from '../places/look'
import { bell, bin, coffee, cooler, duck, fishTank, handset, lights, oldServer } from '../places/things'
import { cast, createPerson, type Pose, type Spec } from '../places/people'
import type { Actor, Stop } from '../places/actors'
import { ceilingTiles, doorFrame, doorLeaf, exitSign, extinguisher, radiator, wallPart, windowOn } from '../places/room'
import type { Place, Visit } from './types'

const SANS = '"Source Sans 3 Variable", sans-serif'
const wall = 0xd8d2c4, trim = 0x4f7d78, wood = 0x9a7552, dark = 0x2b3033, steel = 0x8b9197

/** A wall from one point to another, along x or z, with a darker band at the foot. */
function run(kit: Kit, x1: number, z1: number, x2: number, z2: number) {
  const x = (x1 + x2) / 2, z = (z1 + z2) / 2, w = Math.abs(x2 - x1) || 0.14, d = Math.abs(z2 - z1) || 0.14
  kit.box(x, 0, z, w, 0.9, d, trim, { surface: 'satin' })
  kit.box(x, 0.9, z, w, 2.1, d, wall)
}

function chair(kit: Kit, x: number, z: number, turn: number, color: number) {
  const c = kit.at(x, 0, z, turn)
  for (const u of [-0.2, 0.2]) for (const v of [-0.2, 0.2]) c.box(u, 0, v, 0.04, 0.44, 0.04, steel, { surface: 'metal' })
  c.box(0, 0.44, 0, 0.48, 0.07, 0.48, color, { surface: 'satin' })
  c.box(0, 0.51, 0.22, 0.48, 0.45, 0.05, color, { surface: 'satin' })
}

function desk(kit: Kit, x: number, z: number, turn: number) {
  const d = kit.at(x, 0, z, turn)
  d.box(0, 0.72, 0, 1.5, 0.05, 0.72, wood, { surface: 'satin', jitter: 0.08 })
  for (const u of [-0.68, 0.68]) d.box(u, 0, 0, 0.06, 0.72, 0.66, dark, { surface: 'satin' })
}

/** A printed card on a wall: a heading and a few short lines. */
function poster(scene: THREE.Scene, x: number, y: number, z: number, turn: number, w: number, h: number, head: string, lines: string[], color: string) {
  const drawn = painted(384, Math.round((384 * h) / w), (g, cw, ch) => {
    g.fillStyle = '#f4f1e8'
    g.fillRect(0, 0, cw, ch)
    g.fillStyle = color
    g.fillRect(0, 0, cw, 84)
    g.fillStyle = '#f4f1e8'
    g.font = `700 42px ${SANS}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(head, cw / 2, 44, cw - 24)
    g.fillStyle = '#23302e'
    g.font = `600 34px ${SANS}`
    lines.forEach((line, i) => g.fillText(line, cw / 2, 130 + i * 54, cw - 30))
  })
  panel(scene, w, h, screenMaterial(drawn.texture, 0.82), new THREE.Vector3(x, y, z), turn)
}

/** A shelf unit of ring binders. */
function binders(kit: Kit, x: number, z: number, turn: number) {
  const s = kit.at(x, 0, z, turn)
  for (const u of [-0.72, 0.72]) s.box(u, 0, 0, 0.04, 1.9, 0.34, 0xb9b4a6, { surface: 'satin' })
  const colors = [0x2f6fb0, 0xc0704a, 0x4f8a52, 0x8e3b30, 0x6b6f8a, 0xd9a52e]
  for (let row = 0; row < 4; row++) {
    s.box(0, 0.12 + row * 0.45, 0, 1.44, 0.035, 0.34, 0xb9b4a6, { surface: 'satin' })
    own(`binders ${x} ${z} ${row}`, () => { for (let i = 0; i < 15; i++) if ((i * 7 + row * 3) % 11) {
      const u = -0.63 + i * 0.09, color = colors[(i + row * 2) % colors.length]
      s.box(u, 0.155 + row * 0.45, 0.02, 0.075, 0.3 + ((i * 5 + row) % 3) * 0.015, 0.26, color, { jitter: 0.12 })
      s.box(u, 0.25 + row * 0.45, 0.153, 0.045, 0.1, 0.004, 0xf4f1e8)
    } })
  }
}

/** What makes it a clinic that people work in. Nothing here is a clue. */
function furnish(kit: Kit, scene: THREE.Scene) {
  // Doorway frames, a sign over each room, and a skirting board round the walls.
  for (const x of [-2.7, 2.7]) {
    doorFrame(kit, { x, z: 1.5 })
    kit.box(x, 2.37, 1.5, 1.4, 0.63, 0.14, wall)
  }
  panel(scene, 0.9, 0.2, screenMaterial(sign('Consulting room', '#f4f1e8', '#23302e', 512, 112, 58), 0.85), new THREE.Vector3(-2.7, 2.55, 1.58))
  panel(scene, 0.9, 0.2, screenMaterial(sign('Records · staff only', '#f4f1e8', '#8e3b30', 512, 112, 54), 0.85), new THREE.Vector3(2.7, 2.55, 1.58))
  for (const [x, z, w, d] of [[0, -4.42, 11.86, 0.02], [0, 6.92, 11.86, 0.02], [-5.92, 1.25, 0.02, 11.3], [5.92, 1.25, 0.02, 11.3]]) kit.box(x, 0, z, w, 0.09, d, dark, { surface: 'satin' })

  // Front desk: a screen and keyboard, the phone, the appointment book, pens, a mug and a tray of forms.
  // Reception types on a shelf below the counter: the screen on top, the keys at sitting height in front of it.
  kit.box(2.6, 0.72, 3.08, 2.4, 0.04, 0.5, wood, { surface: 'satin' })
  ;(scene.userData.keyboards ??= []).push({ at: ana.keyboard, yaw: 0 })
  own('monitor', () => {
    monitorBody(kit.at(2.6, 1.1, 3.53, Math.PI), 0.53, 0.31, 0.12)
  })
  const appointments = screenPicture(() => ({ system: 'windows', name: 'Front desk', tiles: ['#2f7f73', '#46628a', '#8a6a2c'], panes: [
    { title: 'Mail', at: [56, 4, 42, 62], mail: [['Laboratory', 'Results are ready'], ['Records', 'Two letters to send'], ['Supplier', 'Gloves arrive on Friday'], ['Staff', 'Rota for next week']], unread: 1 },
    { title: 'Appointments, Tuesday', at: [2, 10, 66, 86], size: 40, table: [['Time', 'Patient'], ['09:00', 'Mrs Patel'], ['09:20', 'J. Hughes']] },
  ] }), 640, 400)
  panel(scene, 0.52, 0.3, screenMaterial(appointments.texture, 0.9), new THREE.Vector3(2.6, 1.39, 3.512), Math.PI)
  own('keyboard', () => {
    keyboardBody(kit.at(ana.keyboard[0], 0.76, ana.keyboard[2]), { w: 0.4, shell: 0x3c4147, keys: 0x8a929c })
  })
  own('handset', () => {
    phoneBody(kit.at(1.65, 1.1, 3.5))
  })
  own('appointment book', () => {
    kit.box(3.3, 1.1, 3.55, 0.36, 0.03, 0.26, 0x8e3b30, { turn: -0.15 })
  })
  const stage = stageOf(scene)
  stage.support('front desk', kit, 2.6, 1.1, 3.6, 2.55, 0.7)
  stage.thing('pen pot', { rel: { rest: [1.38, 1.1, 3.68] }, mass: 0.3, name: 'the pen pot' }, (k) => {
    k.box(0, 0, 0, 0.08, 0.11, 0.08, 0x2f6fb0, { surface: 'satin' })
    for (let i = 0; i < 4; i++) k.box(-0.02 + i * 0.015, 0.06, -0.02 + (i % 2) * 0.03, 0.01, 0.13, 0.01, [0xc0453a, dark, 0x3a7ac0, dark][i], { roll: -0.2 + i * 0.12 })
  })
  own('forms tray', () => {
    kit.box(3.72, 1.1, 3.7, 0.26, 0.07, 0.34, 0x8b9197, { surface: 'metal' })
    kit.box(3.72, 1.17, 3.7, 0.22, 0.012, 0.3, 0xf4f1e8)
  })
  poster(scene, 2.6, 0.62, 3.882, 0, 1.1, 0.5, 'Reception', ['Please tell us you have arrived'], '#2f5c58')

  // Waiting room: coats on hooks, a water cooler, a rug, a noticeboard of leaflets.
  kit.box(-5.9, 1.62, 6.35, 0.05, 0.08, 0.9, wood, { surface: 'satin' })
  for (const [i, color] of [[0, 0x3d4f6b], [1, 0x8a5a3a]]) {
    const z = 6.1 + i * 0.45
    kit.box(-5.84, 1.52, z, 0.08, 0.1, 0.14, color)
    for (let j = 0; j < 6; j++) kit.box(-5.83, 1.43 - j * 0.1, z, 0.1, 0.105, 0.28 + j * 0.016, color, { jitter: 0.05 })
  }
  kit.box(-3.4, 0.001, 4.4, 2.6, 0.006, 2.2, 0x3f6b66)
  kit.box(-3.4, 0.004, 4.4, 2.2, 0.006, 1.8, 0xc9b98f)
  poster(scene, -5.91, 1.7, 3.3, Math.PI / 2, 0.7, 0.9, 'Flu season', ['Jabs on Fridays', 'Ask at the desk', 'Under fives free'], '#3a7ac0')
  poster(scene, -5.91, 1.7, 4.4, Math.PI / 2, 0.7, 0.9, 'Wash hands', ['20 seconds', 'Warm water', 'Dry well'], '#c0704a')

  // Consulting room: cupboard of supplies, scales, height chart, stethoscope, cuff, sharps box, the doctor's coat.
  own('medicine cabinet', () => medicineCabinet(kit.at(-5.787, 1.2, -0.6, Math.PI / 2)))
  kit.box(-3.5, 0, -4.1, 0.34, 0.07, 0.4, 0x8b9197, { surface: 'metal' })
  kit.box(-3.5, 0.07, -4.27, 0.05, 1.05, 0.05, steel, { surface: 'metal' })
  kit.box(-3.5, 1.1, -4.27, 0.24, 0.12, 0.08, 0xe8e6dc, { surface: 'satin' })
  stage.thing('height chart', { rel: { against: [-4.6, 0.5, -4.41] }, kind: 'static' }, (k) => {
    k.box(0, 0, 0, 0.22, 1.5, 0.02, 0xf4f1e8, { surface: 'satin' })
    for (let i = 0; i < 29; i++) k.box(0.04 - (i % 5 ? 0 : 0.02), 0.05 + i * 0.05, 0.012, i % 5 ? 0.05 : 0.09, 0.008, 0.004, dark)
  })
  cable(scene, Array.from({ length: 17 }, (_, i): [number, number, number] => { const a = (i / 16) * Math.PI * 2; return [-2.02 + Math.cos(a) * 0.09, 0.783, -3.62 + Math.sin(a) * 0.12] }), new THREE.MeshStandardMaterial({ color: 0x23262a, roughness: 0.5 }), 0.008).userData.object = 'stethoscope'
  own('stethoscope', () => kit.box(-2.02, 0.775, -3.46, 0.06, 0.03, 0.06, steel, { surface: 'metal' }))
  stage.thing('blood pressure cuff', { rel: { rest: [-1.0, 0.77, -3.75] }, mass: 0.4, name: 'the cuff' }, (k) => k.box(0, 0, 0, 0.2, 0.06, 0.14, 0x2f5c8a, { surface: 'satin' }))
  stage.thing('doctor’s cup', { rel: { rest: [-0.87, 0.77, -4.0] }, mass: 0.3, name: 'the cup' }, (k) => k.box(0, 0, 0, 0.09, 0.11, 0.09, 0xf4f1e8, { surface: 'satin' }))
  own('photo frame', () => kit.box(-2.15, 0.77, -4.02, 0.16, 0.2, 0.02, wood, { tilt: -0.15, surface: 'satin' }))
  stage.thing('sharps box', { rel: { against: [-5.856, 1.0, 1.1], yaw: Math.PI / 2 }, kind: 'static' }, (k) => {
    k.box(0, 0, 0, 0.2, 0.24, 0.14, 0xd9a52e, { surface: 'satin' })
    k.box(0, 0.24, 0, 0.21, 0.04, 0.15, 0xc0453a, { surface: 'satin' })
  })
  for (let j = 0; j < 9; j++) kit.box(0.4, 1.55 - j * 0.11, -0.9, 0.08, 0.115, 0.34 + j * 0.018, 0xf4f1e8, { jitter: 0.04 })
  kit.box(0.352, 1.35, -0.78, 0.02, 0.07, 0.1, 0x3a7ac0)
  poster(scene, 0.42, 1.65, -2.6, -Math.PI / 2, 0.8, 1.0, 'The heart', ['Atria fill', 'Ventricles pump', '60 to 100 a minute'], '#8e3b30')
  poster(scene, -5.91, 1.7, -2.6, Math.PI / 2, 0.6, 0.75, 'Dr. A. Okafor', ['General practice', 'MBBS, MRCGP'], '#2f5c58')

  // Records room: binders, a printer on its stand, the router with its cables, an extinguisher, boxes of forms.
  binders(kit, 0.78, -2.5, Math.PI / 2)
  binders(kit, 0.78, -0.9, Math.PI / 2)
  cupboardBody(kit.at(4.9, 0, 0.95, Math.PI), 0.7, 0.62, 0.5, 0xb9b4a6)
  printerBody(kit.at(4.9, 0.62, 0.95, Math.PI), 0.56, 0.26, 0.42, { shell: 0xb9bcb6 })
  cabling(kit, scene)
  extinguisher(kit, scene, { x: 5.93, z: 1.0, turn: -Math.PI / 2 })
  for (let i = 0; i < 4; i++) stage.thing(`box of forms ${i + 1}`, { rel: { rest: [5.6, 1.053, -3.9 + i * 0.85] }, mass: 3, friction: 0.8, name: 'the box of forms' }, (k) => k.box(0, 0, 0, 0.5, 0.24, 0.42, 0x8a6a45, { jitter: 0.2 }))
}

/** The records room's switch on its brackets, and the cables from it to the server, its screen's computer and the wall. */
function cabling(kit: Kit, scene: THREE.Scene) {
  const at = kit.at(1.95, 1.6, -4.364)
  const ports = switchBody(at, [true, true, true, true, false, false, false, false]).map(([x, y, z]): { at: [number, number, number]; out: [number, number, number] } => ({ at: [1.95 + x, 1.6 + y, -4.364 + z], out: [0, 0, 1] }))
  // A small computer behind the server's screen, and two sockets on the wall.
  kit.box(3.095, 0.95, -4.3, 0.1, 0.05, 0.16, 0x23262a, { surface: 'satin', shape: 'soft' })
  kit.box(3.12, 0.972, -4.219, 0.006, 0.006, 0.002, 0x57b7ff, { surface: 'glow', power: 2 })
  for (const [x, y] of [[1.5, 1.22], [2.62, 1.43]]) {
    kit.box(x, y - 0.045, -4.422, 0.09, 0.09, 0.016, 0xeceee9, { surface: 'satin' })
    for (const u of [-0.032, 0.032]) kit.box(x + u, y - 0.04, -4.413, 0.006, 0.006, 0.002, 0x8b9197, { surface: 'metal' })
  }
  const run = new THREE.Group()
  scene.add(run)
  lead(run, ports[0], { at: [1.923, 1.04, -4.3], out: [-1, 0, 0] }, 0x2f6fb0, [[1.8, 1.42, -4.24], [1.82, 1.14, -4.28]])
  lead(run, ports[1], { at: [1.5, 1.22, -4.414], out: [0, 0, 1] }, 0xd9a52e, [[1.74, 1.45, -4.24], [1.57, 1.14, -4.3]])
  lead(run, ports[2], { at: [2.62, 1.43, -4.414], out: [0, 0, 1] }, 0x8b9197, [[2.1, 1.48, -4.22], [2.4, 1.36, -4.27]])
  lead(run, ports[3], { at: [3.095, 0.975, -4.22], out: [0, 0, 1] }, 0x2f6fb0, [[2.3, 1.36, -4.3], [2.62, 1.18, -4.39], [2.95, 1.05, -4.38], [3.14, 1.04, -4.2]])
  // The server screen runs from the small computer, and that from a strip on the floor past the shelf's end.
  lead(run, { at: [2.86, 1.04, -4.303], out: [0, 0, -1] }, { at: [3.045, 0.975, -4.33], out: [-1, 0, 0] }, 0x1d2024, [[2.9, 0.975, -4.36]])
  kit.box(3.42, 0, -4.36, 0.26, 0.036, 0.055, 0xd8dad6, { surface: 'satin' })
  kit.box(3.52, 0.036, -4.36, 0.018, 0.004, 0.018, 0xff5b3a, { surface: 'glow', power: 1.6 })
  wires(run, { at: [3.145, 0.975, -4.32], out: [1, 0, 0] }, { at: [3.29, 0.02, -4.36], out: [-1, 0, 0] }, 0x0e0f11, [[3.21, 0.975, -4.32], [3.21, 0.006, -4.34]])
  behind(run, kit.at(2.6, 1.1, 3.53, Math.PI))
  bundle(run)
}

/** A desk lamp that is on: foot, stem, shade and the bulb under it. */
/** The waiting room's floor: boards of uneven length, each its own shade, with grain and a little shine. */
function planks(scene: THREE.Scene) {
  const next = random(31), boards: { x: number; z: number; long: number }[] = []
  for (let z = 1.5; z < 7; z += 0.2) for (let x = -6; x < 6; ) {
    const long = Math.min(6 - x, 0.8 + next() * 1.4)
    boards.push({ x: x + long / 2, z: z + 0.1, long })
    x += long
  }
  const grain = painted(512, 64, (g, w, h) => {
    g.fillStyle = '#e8e8e8'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 70; i++) {
      const y = next() * h, wave = next() * 6
      g.strokeStyle = `rgba(70, 40, 20, ${0.05 + next() * 0.18})`
      g.lineWidth = 0.5 + next() * 1.4
      g.beginPath()
      for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x / 90 + wave) * 2.5)
      g.stroke()
    }
  }).texture
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ map: grain, roughness: 0.38 }), boards.length)
  const at = new THREE.Matrix4(), shade = new THREE.Color()
  boards.forEach((b, i) => {
    mesh.setMatrixAt(i, at.makeScale(b.long - 0.008, 0.05, 0.192).setPosition(b.x, -0.025, b.z))
    mesh.setColorAt(i, shade.set(0x9a7450).multiplyScalar(0.82 + next() * 0.4))
  })
  scene.add(mesh)
}

function deskLamp(kit: Kit, x: number, y: number, z: number, turn: number) {
  own(`lamp ${x}`, () => {
    const l = kit.at(x, y, z, turn)
    l.box(0, 0, 0, 0.13, 0.018, 0.1, dark, { surface: 'metal' })
    l.box(0, 0.018, -0.02, 0.016, 0.27, 0.016, steel, { surface: 'metal' })
    l.box(0, 0.285, 0.03, 0.16, 0.055, 0.12, trim, { surface: 'satin' })
    l.box(0, 0.278, 0.035, 0.12, 0.008, 0.085, 0xffe2b0, { surface: 'glow', power: 2.2 })
  })
}

function pot(kit: Kit, x: number, y: number, z: number, seed: number) {
  own(`plant ${seed}`, () => {
    const p = kit.at(x, y, z)
    p.box(0, 0, 0, 0.11, 0.09, 0.11, 0xb5653f, { surface: 'satin' })
    p.box(0, 0.085, 0, 0.125, 0.018, 0.125, 0xc4744b, { surface: 'satin' })
    for (let i = 0; i < 11; i++) p.box(Math.cos(i * 2.4 + seed) * 0.022, 0.1 + i * 0.012, Math.sin(i * 2.4 + seed) * 0.022, 0.066, 0.012, 0.03, i % 2 ? 0x4f8a52 : 0x67a35c, { turn: -i * 2.4 - seed, roll: 0.45 })
  })
}

/** The small things that show a desk is somebody's, kept clear of what can be read. */
function deskThings(kit: Kit, scene: THREE.Scene) {
  // Reception: a lamp over the keys, hand gel on the counter, a plant and a stand of leaflets.
  deskLamp(kit, 3.02, 0.74, 3.02, 0.5)
  own('hand gel', () => {
    kit.box(2.96, 1.1, 3.76, 0.07, 0.15, 0.05, 0xdcefe9, { surface: 'satin' })
    kit.box(2.96, 1.25, 3.76, 0.025, 0.035, 0.025, dark)
    kit.box(2.96, 1.28, 3.775, 0.025, 0.012, 0.055, dark)
  })
  pot(kit, 3.76, 1.1, 3.38, 1)
  own('leaflet stand', () => {
    kit.box(1.45, 1.1, 3.38, 0.2, 0.02, 0.1, wood, { surface: 'satin' })
    for (const [i, color] of [0x2f6fb0, 0xc0704a, 0x4f8a52].entries()) kit.box(1.39 + i * 0.06, 1.12, 3.37 + i * 0.004, 0.052, 0.16, 0.008, color, { tilt: -0.18 })
  })
  // The doctor's desk: a lamp, tissues and the notes she was writing.
  deskLamp(kit, -1.95, 0.77, -4.05, 0.6)
  own('tissues', () => {
    kit.box(-1.13, 0.77, -3.55, 0.2, 0.08, 0.11, 0x7fb3ad, { surface: 'satin' })
    kit.box(-1.13, 0.85, -3.55, 0.07, 0.04, 0.03, 0xf4f1e8, { roll: 0.2 })
  })
  own('notes and pen', () => {
    kit.box(-1.93, 0.77, -3.6, 0.21, 0.006, 0.28, 0xf4f1e8, { turn: 0.25 })
  })
  // The laptop's network lead, to a socket box at the back of the desk.
  own('desk lead', () => {
    kit.box(-1.8, 0.77, -4.09, 0.075, 0.045, 0.05, 0xeceee9, { surface: 'satin', shape: 'soft' })
  })
  const run = new THREE.Group()
  scene.add(run)
  lead(run, { at: [-1.67, 0.779, -3.82], out: [-1, 0, 0] }, { at: [-1.8, 0.792, -4.064], out: [0, 0, 1] }, 0x2f6fb0, [[-1.79, 0.776, -3.9]])
  bundle(run)

  // The records desk: a lamp, folders waiting to be filed and a mug.
  deskLamp(kit, 3.55, 0.77, -0.42, -0.5)
  own('folders', () => {
    for (const [i, color] of [0xd9a52e, 0x2f6fb0, 0xd9a52e, 0x8e3b30].entries()) kit.box(3.42, 0.77 + i * 0.024, -0.04, 0.26, 0.022, 0.34, color, { turn: -0.1 + i * 0.07 })
  })
  own('records mug', () => {
    kit.box(2.34, 0.77, 0.02, 0.085, 0.1, 0.085, trim, { surface: 'satin' })
    kit.box(2.285, 0.795, 0.02, 0.03, 0.05, 0.016, trim, { surface: 'satin' })
  })
  // Plants and a jar on the window sills.
  pot(kit, -4.0, 1.11, 6.825, 2)
  pot(kit, 3.2, 1.11, 6.825, 4)
  pot(kit, -2.0, 1.11, -4.325, 5)
  pot(kit, 5.825, 1.11, 3.6, 3)
  own('jar', () => {
    kit.box(-2.9, 1.11, 6.86, 0.09, 0.13, 0.09, 0xa9c4d4, { surface: 'metal' })
  })
  // A shelf of bottles and dressings over the sink.
  kit.box(-5.84, 1.42, 0.45, 0.18, 0.025, 0.62, wood, { surface: 'satin' })
  for (const z of [0.2, 0.7]) kit.box(-5.88, 1.32, z, 0.1, 0.1, 0.02, steel, { surface: 'metal' })
  for (const [i, color] of [0xf4f1e8, 0x8a5a2e, 0x3a7ac0, 0xf4f1e8].entries()) {
    kit.box(-5.83, 1.445, 0.22 + i * 0.09, 0.055, 0.12 + (i % 2) * 0.04, 0.055, color, { surface: 'satin' })
    kit.box(-5.83, 1.565 + (i % 2) * 0.04, 0.22 + i * 0.09, 0.028, 0.025, 0.028, dark)
  }
  kit.box(-5.83, 1.445, 0.66, 0.12, 0.09, 0.16, 0xe8e6dc, { surface: 'satin' })
  kit.box(-5.766, 1.475, 0.66, 0.008, 0.035, 0.012, 0xc0453a)
  kit.box(-5.766, 1.487, 0.66, 0.008, 0.012, 0.035, 0xc0453a)
}

/** Puts someone in the room, with where they go and what they do there. */
function person(scene: THREE.Scene, id: string, spec: Spec, ...route: Stop[]): Actor {
  const one = createPerson(spec, { pose: route[0][3] })
  scene.add(one.group)
  return { id, name: spec.name, person: one, route }
}

/** Ana at reception: chair, keyboard and hands from the edge of the shelf. */
const ana = workstation([2.6, 2.83], 0.76, 0)
function atKeys(actor: Actor) {
  actor.person.typeOn(ana.hands)
  return actor
}

type Walk = [x: number, z: number][]

/** People who are not always here: they come in by the front door, go to their place and leave the same way. */
function visitors(scene: THREE.Scene) {
  const door: [number, number] = [-0.4, 6.5]
  const make = (spec: Spec, seat: number) => {
    const person = createPerson(spec, { pose: 'stand', seat })
    person.group.visible = false
    person.group.position.set(door[0], 0, door[1])
    scene.add(person.group)
    return { person, way: [] as Walk, turn: 0, pose: 'stand' as Pose, going: '' }
  }
  // Three patients, then the two people a job is about.
  const patients = [
    make(cast.mrsPatel, 0.5),
    make(cast.mrHughes, 0.5),
    make(cast.youngPatient, 0.5),
  ]
  const morgan = make(cast.morgan, 0.5)
  const grace = make(cast.graceMbeki, 0.5)
  type Visitor = ReturnType<typeof make>

  const send = (v: Visitor, going: string, way: Walk, turn: number, pose: Pose) => {
    if (v.going === going) return
    // On first sight they are simply there, as if they had been all along.
    const fresh = v.going === '' && !started
    Object.assign(v, { going, way: [...way], turn, pose })
    v.person.group.visible = true
    if (fresh) {
      const [x, z] = way[way.length - 1]
      v.way = []
      v.person.group.position.set(x, 0, z)
      v.person.group.rotation.y = turn
      v.person.setPose(pose)
    }
  }
  let started = false
  const leave = (v: Visitor) => {
    if (v.going === 'out' || !v.person.group.visible) return
    const at = v.person.group.position
    Object.assign(v, { going: 'out', way: at.x < -4 ? [[-4.6, at.z], [-4.6, 6.3], door] : [door], pose: 'stand' })
  }
  // Along the front of the chairs, clear of the low table.
  const toChair = (i: number): Walk => [door, [-4.5, 6.3], [-4.5, 3.2 + i * 0.75], [-5.22, 3.2 + i * 0.75]]
  const toLaptop: Walk = [[1.0, 2.6], [-2.7, 2.3], [-2.7, 0.7], [-2.2, -1.9], [-0.85, -3.0]]

  return {
    callers: [{ id: 'morgan', name: cast.morgan.name, person: morgan.person, route: [] }],
    set: (visit: Visit) => {
      patients.forEach((p, i) => i < visit.waiting ? send(p, 'chair', toChair(i), Math.PI / 2, 'sit') : leave(p))
      if (visit.morgan === 'desk') send(morgan, 'desk', [door, [2.4, 5.4], [2.6, 4.3]], Math.PI, 'armsCrossed')
      else if (visit.morgan === 'laptop') send(morgan, 'laptop', toLaptop, -2.39, 'lean')
      else leave(morgan)
      if (visit.grace === 'chair') send(grace, 'chair', toChair(3), Math.PI / 2, 'sit')
      else if (visit.grace === 'laptop') send(grace, 'laptop', toLaptop, -2.39, 'lean')
      else leave(grace)
      started = true
    },
    tick: (seconds: number) => {
      for (const v of [...patients, morgan, grace]) {
        const { group } = v.person
        if (!group.visible) continue
        const next = v.way[0]
        if (next) {
          const dx = next[0] - group.position.x, dz = next[1] - group.position.z, far = Math.hypot(dx, dz), step = v.person.walkSpeed * seconds
          v.person.setPose('walk')
          if (far <= step) {
            group.position.set(next[0], 0, next[1])
            v.way.shift()
            if (v.way.length) continue
            if (v.going === 'out') { group.visible = false; v.going = 'gone' } else v.person.setPose(v.pose)
          } else {
            group.position.x += (dx / far) * step
            group.position.z += (dz / far) * step
          }
        }
        // They come round to where they are going, and then to their place.
        const facing = v.way[0] ? Math.atan2(v.way[0][0] - group.position.x, v.way[0][1] - group.position.z) : v.turn, left = Math.atan2(Math.sin(facing - group.rotation.y), Math.cos(facing - group.rotation.y))
        group.rotation.y += left * (1 - Math.exp(-seconds * 6))
        v.person.update(seconds)
      }
    },
  }
}

/** The building's own fittings: the way out, the consulting room's door, heating, sockets and the ceiling. */
function fittings(kit: Kit, scene: THREE.Scene) {
  // The front door the visitor came in by, shut behind them.
  doorFrame(kit, { x: -0.4, z: 6.9 }, 1.14, 2.2)
  doorLeaf(kit, { x: -0.95, z: 6.9 }, 1.1, 2.18, 0x2f5c58)
  exitSign(kit, scene, { x: -0.4, y: 2.5, z: 6.93, turn: Math.PI })
  wallPart(kit, 'alarm', { x: 0.5, y: 1.4, z: 6.93, turn: Math.PI })
  wallPart(kit, 'switch', { x: 0.36, y: 1.15, z: 6.93, turn: Math.PI })
  // The consulting room's door stands open against the wall.
  doorLeaf(kit, { x: -3.42, z: 1.39, turn: Math.PI })

  radiator(kit, { x: -3.4, z: 6.93, turn: Math.PI })
  radiator(kit, { x: 2.6, z: 6.93, turn: Math.PI })
  radiator(kit, { x: -2.8, z: -4.43, turn: 0 }, 0.9)
  for (const [x, z, turn] of [[-1.9, -4.43, 0], [3.4, -4.43, 0], [-5.93, -1.6, Math.PI / 2], [5.93, 2.6, -Math.PI / 2], [0.57, 0.4, Math.PI / 2]]) wallPart(kit, 'power', { x, y: 0.32, z, turn })
  wallPart(kit, 'network', { x: -1.1, y: 0.32, z: -4.43, turn: 0 })
  wallPart(kit, 'network', { x: 3.6, y: 1.15, z: -4.43, turn: 0 })
  ceilingTiles(kit, [-6, -4.5, 6, 7], 3, { stain: [4.4, -3.2], vent: [-1, 2.8] })
}

function build(kit: Kit, scene: THREE.Scene) {
  // Floor: warm boards in the waiting room, pale squares where patients are seen, grey where the records are.
  planks(scene)
  kit.box(0, -0.056, 1.25, 12, 0.052, 11.5, 0x6d6257)
  for (let x = -5.75; x < 6; x += 0.5) for (let z = -4.25; z < 1.5; z += 0.5) {
    const odd = (Math.round(x * 2) + Math.round(z * 2)) & 1
    const color = x < 0.5 ? (odd ? 0xb9c4bd : 0xaab7b0) : (odd ? 0x6c6f6d : 0x64676a)
    kit.box(x, -0.05, z, 0.49, 0.05, 0.49, color, { surface: 'satin', jitter: 0.05 })
  }
  run(kit, -6, -4.5, 6, -4.5); run(kit, -6, 7, 6, 7); run(kit, -6, -4.5, -6, 7); run(kit, 6, -4.5, 6, 7)
  // Two rooms at the back, each with a doorway off the waiting room.
  run(kit, -6, 1.5, -3.4, 1.5); run(kit, -2, 1.5, 2, 1.5); run(kit, 3.4, 1.5, 6, 1.5); run(kit, 0.5, -4.5, 0.5, 1.5)

  // Waiting room: a row of seats, the front desk, a low table and a plant.
  const stage = stageOf(scene)
  for (let i = 0; i < 4; i++) stage.thing(`waiting chair ${i + 1}`, { rel: { floor: [-5.3, 3.2 + i * 0.75], yaw: -Math.PI / 2 }, mass: 6, friction: 0.5, name: 'the chair' }, (k) => chair(k, 0, 0, 0, i % 2 ? 0x3f7a72 : 0xc07a4a))
  kit.box(2.6, 0, 3.6, 2.4, 1.05, 0.55, trim, { surface: 'satin' })
  kit.box(2.6, 1.05, 3.6, 2.55, 0.05, 0.7, wood, { surface: 'satin' })
  officeChair(kit.at(ana.chair[0], 0, ana.chair[1], 0))
  coatStand(kit.at(-5.55, 0, 2.2, Math.PI / 2))
  kit.box(-3.4, 0, 4.4, 0.9, 0.42, 0.6, wood, { surface: 'satin' })
  stage.thing('magazines', { rel: { rest: [-3.4, 0.42, 4.4] }, mass: 0.6, name: 'the magazines' }, (k) => {
    for (let i = 0; i < 3; i++) k.box(-0.12 + i * 0.12, i * 0.012, 0, 0.24, 0.012, 0.3, [0x2f6fb0, 0xc9791f, 0x8e3b30][i], { turn: i * 0.3 })
  })
  kit.box(5.4, 0, 6.4, 0.42, 0.4, 0.42, 0x8a5a3a)
  kit.box(5.4, 0.4, 6.4, 0.05, 0.93, 0.05, 0x5c6b3a)
  for (let i = 0; i < 26; i++) kit.box(5.4 + Math.cos(i * 2.4) * 0.09, 0.45 + i * 0.035, 6.4 + Math.sin(i * 2.4) * 0.09, 0.18, 0.012, 0.025, 0x5c6b3a, { turn: -i * 2.4 })
  for (let i = 0; i < 26; i++) kit.box(5.4 + Math.cos(i * 2.4) * 0.2, 0.45 + i * 0.035, 6.4 + Math.sin(i * 2.4) * 0.2, 0.26, 0.015, 0.09, 0x4f8a52, { turn: -i * 2.4, roll: 0.3, jitter: 0.25 })
  // Toy blocks left by a young patient.
  for (let i = 0; i < 7; i++) {
    const x = -2.2 + (i % 3) * 0.18, z = 5.6 + (i % 2) * 0.19
    stage.thing(`toy block ${i + 1}`, { rel: i > 4 ? { on: `toy block ${i - 4}`, yaw: i * 0.5, margin: -0.05 } : { floor: [x, z], yaw: i * 0.5 }, mass: 0.2, name: 'the toy block' }, (k) => k.box(0, 0, 0, 0.12, 0.12, 0.12, [0xc0453a, 0x3a7ac0, 0xd9a52e][i % 3]))
  }

  // Consulting room: exam bed, curtain, desk with the doctor's laptop, sink.
  examBed(kit.at(-4.9, 0, -2.6, Math.PI / 2))
  kit.box(-4.1, 2.2, -2.6, 0.04, 0.03, 2.4, steel, { surface: 'metal' })
  for (const z of [-3.75, -1.45]) kit.box(-4.1, 2.23, z, 0.015, 0.77, 0.015, steel, { surface: 'metal' })
  for (let i = 0; i < 9; i++) kit.box(-4.1 + (i % 2) * 0.05, 0.25, -3.7 + i * 0.11, 0.04, 1.95, 0.11, 0x7fb3ad, { jitter: 0.1 })
  desk(kit, -1.5, -3.8, 0)
  stage.thing('doctor’s chair', { rel: { floor: [-1.5, -3.0], yaw: Math.PI }, mass: 9, friction: 0.35, name: 'the chair' }, (k) => officeChair(k))
  stage.thing('patient’s chair', { rel: { floor: [-0.3, -2.2], yaw: -0.9 }, mass: 6, friction: 0.5, name: 'the chair' }, (k) => chair(k, 0, 0, 0, 0xc07a4a))
  own('laptop', () => laptop(kit.at(-1.5, 0.77, -3.8)))
  kit.box(-5.55, 0, 0.6, 0.6, 0.85, 0.7, 0xc9c6ba, { surface: 'satin' })
  kit.box(-5.55, 0.85, 0.6, 0.64, 0.04, 0.74, steel, { surface: 'metal' })
  own('tap', () => kit.box(-5.75, 0.89, 0.6, 0.05, 0.25, 0.05, steel, { surface: 'metal' }))

  // Records room: cabinets, the little file server on its shelf, a patch panel, the bin.
  for (let i = 0; i < 4; i++) filingCabinet(kit.at(5.6, 0, -3.9 + i * 0.85, -Math.PI / 2), i === 2)
  kit.box(2.4, 0.9, -4.2, 1.5, 0.05, 0.45, wood, { surface: 'satin' })
  for (const x of [1.75, 3.05]) kit.box(x, 0, -4.2, 0.05, 0.9, 0.4, dark, { surface: 'metal' })
  serverBody(kit.at(2.2, 0.95, -4.22), 0.55, 0.38, 0.36)
  kit.box(2.44, 1.17, -4.028, 0.02, 0.02, 0.006, 0x5dd68a, { surface: 'glow', power: 2 })

  own('server screen', () => {
    monitorBody(kit.at(2.86, 0.95, -4.255), 0.42, 0.26, 0.08)
  })
  own('server keys', () => {
    keyboardBody(kit.at(2.82, 0.95, -4.08), { w: 0.34, shell: 0x3c4147, keys: 0x8a929c })
  })
  desk(kit, 3, -0.2, Math.PI)
  stage.thing('records chair', { rel: { floor: [3, -1] }, mass: 9, friction: 0.35, name: 'the chair' }, (k) => officeChair(k))
  stage.thing('paper bin', { rel: { floor: [1.2, 0.9] }, mass: 1.5, name: 'the bin' }, (k) => {
    k.box(0, 0, 0, 0.32, 0.38, 0.32, 0x4a5258, { surface: 'metal' })
    for (let i = 0; i < 5; i++) k.box(-0.05 + i * 0.025, 0.36 + i * 0.012, -0.04 + i * 0.02, 0.14, 0.03, 0.14, 0xe8e6dc, { turn: i, roll: 0.3 })
  })

  // The ceiling, windows onto a bright morning, a sign, posters and a clock: a place people use.
  kit.box(0, 3, 1.25, 12.2, 0.1, 11.7, 0xd9d6cc)
  windowOn(kit, scene, { x: -3.4, z: 6.93, turn: Math.PI }, { view: 'street', seed: 3, blind: 0.22, deep: true })
  windowOn(kit, scene, { x: 2.6, z: 6.93, turn: Math.PI }, { view: 'street', seed: 8, blind: 0.22, deep: true })
  windowOn(kit, scene, { x: -2.6, z: -4.43, turn: 0 }, { view: 'street', seed: 12, blind: 0.4, deep: true })
  windowOn(kit, scene, { x: 5.93, z: 4.2, turn: -Math.PI / 2 }, { view: 'street', seed: 21, blind: 0.15, deep: true })
  fittings(kit, scene)
  panel(scene, 1.8, 0.34, screenMaterial(sign('RIVERSIDE CLINIC', '#2f5c58', '#f4f1e8', 640, 120, 58), 0.9), new THREE.Vector3(-0.4, 2.35, 1.58))
  poster(scene, -5, 1.6, 1.58, 0, 0.6, 0.8, 'Be seen', ['Book online', 'or by phone'], '#3a7ac0')
  poster(scene, 4.6, 1.6, 1.58, 0, 0.6, 0.8, 'Quiet please', ['Patients resting'], '#4f8a52')
  wallClock(kit.at(1.4, 2.18, 1.6, 0), MORNING.hour, MORNING.minute)
  furnish(kit, scene)
  deskThings(kit, scene)

  // Ceiling panels and the light they give, softer now that the windows do their share.
  const glow = new THREE.MeshBasicMaterial({ color: 0xfff6e2, fog: false })
  const ceiling = [[-2.5, 4.5, 0xffd6a0, 15], [3, 5, 0xffd6a0, 11], [-2.8, -1.5, 0xffe8cc, 12], [3.2, -1.8, 0xf0f0f5, 15]].map(([x, z, color, power]) => {
    const tile = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.5), glow)
    tile.position.set(x, 2.98, z)
    scene.add(tile)
    // A material has room for only so many shadow pictures: the suns have most, the waiting room's lamps the rest.
    return { light: lamp(scene, x, 2.6, z, color, power * 0.4, z > 1.5), power: power * 0.4 }
  })
  // Low sun from the south-east, through the three windows it can reach.
  // Each patch of light has the stripes of that window's own blind.
  sunThrough(scene, [2.6, 1.72, 6.93], [0.55, 0.5, 0.67], { facing: 'z', blind: 0.22 })
  sunThrough(scene, [-3.4, 1.72, 6.93], [0.55, 0.5, 0.67], { facing: 'z', blind: 0.22 })
  sunThrough(scene, [5.93, 1.72, 4.2], [0.55, 0.5, 0.67], { facing: 'x', blind: 0.15 })
  // The consulting room's window gets its share too, whatever a compass would say.
  sunThrough(scene, [-2.6, 1.72, -4.43], [0.55, 0.5, -0.67], { facing: 'z', blind: 0.4 })
  // The records room has no window: its desk lamp and one over the shelves give it pools of warm light.
  for (const [x, y, z, power] of [[3.55, 1.12, -0.42, 2.4], [2.2, 2.3, -2.8, 4]]) {
    const pool = new THREE.PointLight(0xffb060, power, 3.4, 1.6)
    pool.position.set(x, y, z)
    scene.add(pool)
  }
  // The lamp on the front desk.
  const reading = new THREE.PointLight(0xffb060, 2.2, 2.6, 1.6)
  reading.position.set(3.02, 1.05, 3.05)
  scene.add(reading)
  // The waiting room's switch works its two lamps.
  const switched = (on: boolean) => {
    for (const { light, power } of ceiling) light.intensity = on ? power : power * 0.08
    glow.color.set(on ? 0xfff6e2 : 0x8d8a80)
  }
  // Morning light through the four windows.
  daylight(scene, -3.4, 1.72, 6.82, Math.PI, 1.6, 1.15, 0xdce6f2, 2)
  daylight(scene, 2.6, 1.72, 6.82, Math.PI, 1.6, 1.15, 0xdce6f2, 2)
  daylight(scene, -2.6, 1.72, -4.32, 0, 1.6, 1.15, 0xc8dcf8, 2.5)
  daylight(scene, 5.82, 1.72, 4.2, -Math.PI / 2, 1.6, 1.15, 0xdce6f2, 1.8)

  // The people of the practice: Ana at the front desk, the doctor by her sink, the locum waiting on his phone.
  const people = [
    atKeys(person(scene, 'ana', cast.ana, [ana.person[0], ana.person[1], 0, 'type', 0])),
    person(scene, 'okafor', cast.okafor, [-4.3, 0.1, 1.9, 'write', 14], [-2.4, -1.7, 2.9, 'pockets', 9]),
    person(scene, 'sam', cast.sam, [-4.5, 5.6, 2.4, 'phone', 18], [-3.6, 6.15, 0, 'cup', 8]),
  ]
  // A coffee table by the records door, then the small things a surgery has.
  kit.box(4.55, 0.72, 1.82, 0.7, 0.04, 0.4, 0x9a7552, { surface: 'satin' })
  for (const u of [-0.31, 0.31]) kit.box(4.55 + u, 0, 1.82, 0.05, 0.72, 0.36, 0x2b3033, { surface: 'satin' })
  const things = [
    coffee(kit, { x: 4.45, y: 0.76, z: 1.8 }),
    cooler(kit, { x: 5.65, z: 2.3, turn: -Math.PI / 2 }),
    bell(scene, { x: 2.15, y: 1.1, z: 3.75 }),
    handset({ x: 1.65, y: 1.15, z: 3.5 }, '“Riverside Clinic.” A dial tone. Nobody there.', '“Hello? Is this about the printer again?” They hang up.'),
    lights({ x: 0.36, y: 1.13, z: 6.9 }, switched),
    bin(kit, scene, { x: 1.0, z: 6.6, turn: Math.PI }),
    fishTank(kit, scene, { x: 5.72, z: 5.5, turn: -Math.PI / 2 }),
    duck(scene, { x: 1.2 + 0.25, z: 3.4, y: 1.1, turn: 0.5 }),
    oldServer(kit, { x: 3.45, z: -4.2 }),
  ]
  return { people, things, ...visitors(scene) }
}

export const clinic: Place = {
  id: 'clinic',
  name: 'The clinic',
  // Bright and friendly: a little glow round the lamps and windows, soft corners, hardly any darkening at the edges.
  mood: { bloom: { strength: 0.25, radius: 0.4, threshold: 1.0 }, shade: 1.1, vignette: 0.18 },
  look: { background: 0x2c3036, exposure: 1.08, sky: 0xcfdcf4, ground: 0x8a6a4e, fill: 0.34, reflect: 0.16, floor: { area: [-6, -4.5, 6, 7], y: 0.013, dark: 0.62 } },
  start: { x: 0, z: 6.2, yaw: 0 },
  // Ana leaves the desk, goes through to the consulting room's laptop, tries it and comes back.
  tries: {
    who: 'ana',
    path: [
      [1.0, 2.6, 0, 'walk', 0], [-2.7, 2.3, 0, 'walk', 0], [-2.7, 0.7, 0, 'walk', 0], [-2.2, -1.9, 0, 'walk', 0],
      [-2.15, -3.05, 2.43, 'lean', 3.5],
      [-2.2, -1.9, 0, 'walk', 0], [-2.7, 0.7, 0, 'walk', 0], [-2.7, 2.3, 0, 'walk', 0], [1.0, 2.6, 0, 'walk', 0],
      [ana.person[0], ana.person[1], 0, 'type', 0],
    ],
  },
  // Sam's way to the consulting room's laptop and back, for when there is something to see that should not be.
  errands: {
    sam: [
      [-3.6, 3.0, 0, 'walk', 0], [-2.7, 2.3, 0, 'walk', 0], [-2.7, 0.7, 0, 'walk', 0], [-2.2, -1.9, 0, 'walk', 0],
      [-2.15, -3.05, 2.43, 'lean', 6],
      [-2.2, -1.9, 0, 'walk', 0], [-2.7, 0.7, 0, 'walk', 0], [-2.7, 2.3, 0, 'walk', 0], [-3.6, 3.0, 0, 'walk', 0],
      [-4.5, 5.6, 2.4, 'phone', 18],
    ],
  },
  reactions: {
    bell: ['ana', 'I am sitting right here.', 'Ring it again and it’s yours to answer.'],
    coffee: ['sam', 'If you’re making one, milk, no sugar.', 'That’s your second. I’m counting.'],
    fish: ['sam', 'They’ve been fed. Twice. They lie.', 'The orange one is called Printer. Don’t ask.'],
    lights: ['okafor', 'I was reading that.', 'Thank you.'],
    duck: ['ana', 'He’s our senior consultant.'],
    'paper-bin': ['sam', 'Show-off.', 'Do it from the door.'],
  },
  // Boards in the waiting room, tiles behind. The street is at the windows, the server hums in the records room.
  scape: {
    floor: (_, z) => (z > 1.5 ? 'wood' : 'tile'),
    beds: [
      { at: [2.2, 1.1, -4.2], kind: 'fan', level: 0.35 },
      { at: [-3.4, 1.7, 7.2], kind: 'street', level: 0.3 }, { at: [2.6, 1.7, 7.2], kind: 'street', level: 0.3 },
      { at: [-2.6, 1.7, -4.7], kind: 'street', level: 0.2 }, { at: [6.2, 1.7, 4.2], kind: 'street', level: 0.26 },
    ],
    events: [
      { at: [2.6, 1.1, 3.4], sound: 'typing', every: [4, 12] },
      { at: [1.65, 1.15, 3.5], sound: 'phone', every: [50, 110] },
      { at: [-3.4, 1.8, 7.2], sound: 'birds', every: [9, 25] }, { at: [6.2, 1.8, 4.2], sound: 'birds', every: [14, 32] },
      { at: [5.65, 1.1, 2.3], sound: 'cooler', every: [30, 80] },
      { at: [1.4, 2.2, 1.65], sound: 'tick', every: [1, 1] },
    ],
  },
  build,
  spots: {
    note: { name: 'Sticky note on the front desk', at: [2.2, 1.11, 3.7], box: [0.34, 0.12, 0.26], sheet: { at: [2.2, 1.104, 3.7], flat: true, w: 0.3, h: 0.22, size: 44, paper: '#f2df7a' } },
    screen: { name: 'Laptop in the consulting room', at: [-1.5, 0.93, -3.93], box: [0.44, 0.3, 0.16], sheet: { at: [-1.5, 0.898, -3.927], tilt: -0.2, w: 0.3, h: 0.182, size: 38, desktop: 'Consulting room' } },
    log: { name: 'Change log on the wall', at: [3, 1.85, -4.4], box: [0.74, 0.94, 0.08], sheet: { at: [3, 1.85, -4.42], w: 0.7, h: 0.9, size: 32 } },
    printout: { name: 'Printout on the records desk', at: [2.75, 0.79, -0.2], box: [0.55, 0.1, 0.36], sheet: { at: [2.75, 0.775, -0.2], flat: true, w: 0.5, h: 0.32, size: 27 } },
    bin: { name: 'Crumpled page in the bin', at: [1.2, 0.46, 0.9], box: [0.4, 0.2, 0.4], sheet: { at: [1.2, 0.46, 0.9], flat: true, turn: 0.4, w: 0.34, h: 0.24, size: 29 } },
    board: { name: 'Staff board by the door', at: [-0.4, 1.6, 1.59], box: [0.74, 0.54, 0.1], sheet: { at: [-0.4, 1.6, 1.58], w: 0.7, h: 0.5, size: 40 } },
    console: { name: 'The server’s screen', at: [2.86, 1.17, -4.22], box: [0.46, 0.32, 0.12], sheet: { at: [2.86, 1.17, -4.232], w: 0.4, h: 0.25, size: 46, desktop: 'File server' } },
    memo: { name: 'Sticky note on the consulting room wall', at: [-0.3, 1.45, -4.41], box: [0.34, 0.34, 0.08], sheet: { at: [-0.3, 1.45, -4.42], w: 0.28, h: 0.28, size: 54, paper: '#f2b8a0' } },
    label: { name: 'Label on the server', at: [2.17, 1.23, -4.02], box: [0.56, 0.3, 0.1], sheet: { at: [2.17, 1.235, -4.031], w: 0.42, h: 0.12, size: 40, paper: '#e9edf2' } },
  },
}
