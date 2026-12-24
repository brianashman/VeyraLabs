import * as THREE from 'three'
import { panel, type Kit } from '../night/kit'
import { clockFace, screenMaterial, sign } from '../night/textures'
import type { Place } from './types'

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

function build(kit: Kit, scene: THREE.Scene) {
  // Floor: warm boards in the waiting room, pale squares where patients are seen, grey where the records are.
  for (let x = -5.75; x < 6; x += 0.5) for (let z = -4.25; z < 7; z += 0.5) {
    const odd = (Math.round(x * 2) + Math.round(z * 2)) & 1
    const color = z > 1.5 ? (odd ? 0x8d6a49 : 0x97734f) : x < 0.5 ? (odd ? 0xb9c4bd : 0xaab7b0) : (odd ? 0x6c6f6d : 0x64676a)
    kit.box(x, -0.05, z, 0.49, 0.05, 0.49, color, { surface: 'satin', jitter: 0.05 })
  }
  run(kit, -6, -4.5, 6, -4.5); run(kit, -6, 7, 6, 7); run(kit, -6, -4.5, -6, 7); run(kit, 6, -4.5, 6, 7)
  // Two rooms at the back, each with a doorway off the waiting room.
  run(kit, -6, 1.5, -3.4, 1.5); run(kit, -2, 1.5, 2, 1.5); run(kit, 3.4, 1.5, 6, 1.5); run(kit, 0.5, -4.5, 0.5, 1.5)

  // Waiting room: a row of seats, the front desk, a low table and a plant.
  for (let i = 0; i < 4; i++) chair(kit, -5.3, 3.2 + i * 0.75, -Math.PI / 2, i % 2 ? 0x3f7a72 : 0xc07a4a)
  kit.box(2.6, 0, 3.6, 2.4, 1.05, 0.55, trim, { surface: 'satin' })
  kit.box(2.6, 1.05, 3.6, 2.55, 0.05, 0.7, wood, { surface: 'satin' })
  chair(kit, 2.6, 2.8, Math.PI, dark)
  kit.box(-3.4, 0, 4.4, 0.9, 0.42, 0.6, wood, { surface: 'satin' })
  for (let i = 0; i < 3; i++) kit.box(-3.55 + i * 0.16, 0.42 + i * 0.012, 4.4, 0.24, 0.012, 0.3, [0x2f6fb0, 0xc9791f, 0x8e3b30][i], { turn: i * 0.3 })
  kit.box(5.4, 0, 6.4, 0.42, 0.4, 0.42, 0x8a5a3a)
  for (let i = 0; i < 26; i++) kit.box(5.4 + Math.cos(i * 2.4) * 0.2, 0.45 + i * 0.035, 6.4 + Math.sin(i * 2.4) * 0.2, 0.26, 0.015, 0.09, 0x4f8a52, { turn: -i * 2.4, roll: 0.3, jitter: 0.25 })
  // Toy blocks left by a young patient.
  for (let i = 0; i < 7; i++) kit.box(-2.2 + (i % 3) * 0.16, i > 4 ? 0.12 : 0, 5.6 + (i % 2) * 0.17, 0.12, 0.12, 0.12, [0xc0453a, 0x3a7ac0, 0xd9a52e][i % 3], { turn: i * 0.5 })

  // Consulting room: exam bed, curtain, desk with the doctor's laptop, sink.
  kit.box(-4.9, 0.55, -2.6, 0.8, 0.12, 2, 0x3f7a72, { surface: 'satin' })
  for (const z of [-3.5, -1.7]) for (const x of [-5.2, -4.6]) kit.box(x, 0, z, 0.06, 0.55, 0.06, steel, { surface: 'metal' })
  kit.box(-4.9, 0.67, -3.4, 0.6, 0.1, 0.35, 0xe8e6dc)
  kit.box(-4.1, 2.2, -2.6, 0.04, 0.03, 2.4, steel, { surface: 'metal' })
  for (let i = 0; i < 9; i++) kit.box(-4.1 + (i % 2) * 0.05, 0.25, -3.7 + i * 0.11, 0.04, 1.95, 0.11, 0x7fb3ad, { jitter: 0.1 })
  desk(kit, -1.5, -3.8, 0)
  chair(kit, -1.5, -3.0, 0, dark)
  chair(kit, -0.3, -2.2, -0.9, 0xc07a4a)
  kit.box(-1.5, 0.77, -3.8, 0.42, 0.02, 0.3, steel, { surface: 'metal' })
  for (let row = 0; row < 4; row++) for (let key = 0; key < 12; key++) kit.box(-1.66 + key * 0.029, 0.79, -3.79 + row * 0.033, 0.023, 0.004, 0.025, 0x23262a)
  kit.box(-1.5, 0.785, -3.95, 0.42, 0.28, 0.014, steel, { surface: 'metal' })
  kit.box(-5.55, 0, 0.6, 0.6, 0.85, 0.7, 0xc9c6ba, { surface: 'satin' })
  kit.box(-5.55, 0.85, 0.6, 0.64, 0.04, 0.74, steel, { surface: 'metal' })
  kit.box(-5.75, 0.89, 0.6, 0.05, 0.25, 0.05, steel, { surface: 'metal' })

  // Records room: cabinets, the little file server on its shelf, a patch panel, the bin.
  for (let i = 0; i < 4; i++) {
    const z = -3.9 + i * 0.85
    kit.box(5.6, 0, z, 0.6, 1.35, 0.8, 0x7d8a86, { surface: 'metal', jitter: 0.08 })
    for (let j = 0; j < 4; j++) kit.box(5.29, 0.16 + j * 0.32, z, 0.02, 0.04, 0.22, dark, { surface: 'metal' })
  }
  kit.box(2.4, 0.9, -4.2, 1.5, 0.05, 0.45, wood, { surface: 'satin' })
  for (const x of [1.75, 3.05]) kit.box(x, 0, -4.2, 0.05, 0.9, 0.4, dark, { surface: 'metal' })
  kit.box(2.2, 0.95, -4.22, 0.55, 0.36, 0.36, 0x23282e, { surface: 'metal' })
  for (let i = 0; i < 3; i++) kit.box(2.04 + i * 0.16, 1.02, -4.03, 0.12, 0.22, 0.01, 0x3a4046, { surface: 'metal' })
  kit.box(2.41, 1.24, -4.03, 0.02, 0.02, 0.01, 0x5dd68a, { surface: 'glow', power: 2 })
  for (let i = 0; i < 14; i++) kit.box(1.9 - i * 0.02, 0.94 - i * 0.065, -4.0, 0.02, 0.07, 0.02, 0x2f6fb0)
  desk(kit, 3, -0.2, Math.PI)
  chair(kit, 3, -1, Math.PI, dark)
  kit.box(1.2, 0, 0.9, 0.32, 0.38, 0.32, 0x4a5258, { surface: 'metal' })
  for (let i = 0; i < 5; i++) kit.box(1.15 + i * 0.03, 0.36 + i * 0.012, 0.86 + i * 0.02, 0.14, 0.03, 0.14, 0xe8e6dc, { turn: i, roll: 0.3 })

  // The ceiling, windows onto a bright morning, a sign, posters and a clock: a place people use.
  kit.box(0, 3, 1.25, 12.2, 0.1, 11.7, 0xbdb9ae)
  const pane = (x: number, z: number, turn: number) => {
    const w = kit.at(x, 0, z, turn)
    w.box(0, 1.15, 0, 1.6, 1.15, 0.04, 0xbfdcf0, { surface: 'glow', power: 0.9 })
    for (const u of [-0.82, 0, 0.82]) w.box(u, 1.12, 0.03, 0.05, 1.21, 0.04, 0xf4f1e8, { surface: 'satin' })
    for (const y of [1.11, 2.3]) w.box(0, y, 0.03, 1.69, 0.05, 0.08, 0xf4f1e8, { surface: 'satin' })
  }
  pane(-3.4, 6.91, Math.PI); pane(2.6, 6.91, Math.PI); pane(-2.6, -4.41, 0); pane(5.91, 4.2, -Math.PI / 2)
  panel(scene, 1.8, 0.34, screenMaterial(sign('RIVERSIDE CLINIC', '#2f5c58', '#f4f1e8', 640, 120, 58), 0.9), new THREE.Vector3(-0.4, 2.35, 1.58))
  for (const [x, color] of [[-5, 0x3a7ac0], [-4.3, 0xc0704a], [4.6, 0x4f8a52]]) {
    kit.box(x, 1.25, 1.585, 0.52, 0.72, 0.02, 0xf4f1e8, { surface: 'satin' })
    kit.box(x, 1.5, 1.598, 0.4, 0.36, 0.006, color)
    for (let i = 0; i < 3; i++) kit.box(x, 1.31 + i * 0.05, 1.598, 0.38 - i * 0.05, 0.018, 0.006, dark)
  }
  const face = screenMaterial(clockFace().texture, 0.9)
  face.transparent = true
  panel(scene, 0.4, 0.4, face, new THREE.Vector3(1.4, 2.4, 1.58))

  // Ceiling panels and the light they give.
  for (const [x, z, color, power] of [[-2.5, 4.5, 0xffe3bd, 22], [3, 5, 0xffe3bd, 16], [-2.8, -1.5, 0xf2f6ff, 20], [3.2, -1.8, 0xcfe0ff, 16]]) {
    kit.box(x, 2.96, z, 0.9, 0.04, 0.5, 0xfff6e2, { surface: 'glow', power: 1.4 })
    const light = new THREE.PointLight(color, power, 9, 1.6)
    light.position.set(x, 2.6, z)
    scene.add(light)
  }
  scene.add(new THREE.HemisphereLight(0xe8eef5, 0x5a4a3a, 0.75))
}

export const clinic: Place = {
  id: 'clinic',
  name: 'The clinic',
  start: { x: 0, z: 6.2, yaw: 0 },
  build,
  spots: {
    note: { name: 'Sticky note on the front desk', at: [2.2, 1.11, 3.7], box: [0.34, 0.12, 0.26], sheet: { at: [2.2, 1.104, 3.7], flat: true, w: 0.3, h: 0.22, size: 44, paper: '#f2df7a' } },
    screen: { name: 'Laptop in the consulting room', at: [-1.5, 0.93, -3.93], box: [0.44, 0.3, 0.16], sheet: { at: [-1.5, 0.925, -3.937], w: 0.38, h: 0.24, size: 34, paper: '#e9edf2' } },
    log: { name: 'Change log on the wall', at: [3, 1.55, -4.4], box: [0.74, 0.94, 0.08], sheet: { at: [3, 1.55, -4.42], w: 0.7, h: 0.9, size: 32 } },
    printout: { name: 'Printout on the records desk', at: [2.75, 0.79, -0.2], box: [0.55, 0.1, 0.36], sheet: { at: [2.75, 0.775, -0.2], flat: true, turn: Math.PI, w: 0.5, h: 0.32, size: 27 } },
    bin: { name: 'Crumpled page in the bin', at: [1.2, 0.46, 0.9], box: [0.4, 0.2, 0.4], sheet: { at: [1.2, 0.46, 0.9], flat: true, turn: 0.4, w: 0.34, h: 0.24, size: 29 } },
    board: { name: 'Staff board by the door', at: [-0.4, 1.6, 1.59], box: [0.74, 0.54, 0.1], sheet: { at: [-0.4, 1.6, 1.58], w: 0.7, h: 0.5, size: 40 } },
    label: { name: 'Label on the server', at: [2.2, 1.14, -4.02], box: [0.56, 0.4, 0.1], sheet: { at: [2.2, 1.14, -4.028], w: 0.26, h: 0.09, size: 44, paper: '#e9edf2' } },
  },
}
