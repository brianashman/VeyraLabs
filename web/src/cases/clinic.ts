import * as THREE from 'three'
import { panel, type Kit } from '../night/kit'
import { clockFace, painted, screenMaterial, sign } from '../night/textures'
import type { Place } from './types'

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
    for (let i = 0; i < 15; i++) if ((i * 7 + row * 3) % 11) {
      const u = -0.63 + i * 0.09, color = colors[(i + row * 2) % colors.length]
      s.box(u, 0.155 + row * 0.45, 0.02, 0.075, 0.3 + ((i * 5 + row) % 3) * 0.015, 0.26, color, { jitter: 0.12 })
      s.box(u, 0.25 + row * 0.45, 0.153, 0.045, 0.1, 0.004, 0xf4f1e8)
    }
  }
}

/** What makes it a clinic that people work in. Nothing here is a clue. */
function furnish(kit: Kit, scene: THREE.Scene) {
  // Doorway frames, a sign over each room, and a skirting board round the walls.
  for (const x of [-2.7, 2.7]) {
    for (const u of [-0.72, 0.72]) kit.box(x + u, 0, 1.5, 0.07, 2.32, 0.2, 0xf4f1e8, { surface: 'satin' })
    kit.box(x, 2.3, 1.5, 1.51, 0.07, 0.2, 0xf4f1e8, { surface: 'satin' })
    kit.box(x, 2.37, 1.5, 1.4, 0.63, 0.14, wall)
  }
  panel(scene, 0.9, 0.2, screenMaterial(sign('Consulting room', '#f4f1e8', '#23302e', 512, 112, 58), 0.85), new THREE.Vector3(-2.7, 2.55, 1.58))
  panel(scene, 0.9, 0.2, screenMaterial(sign('Records · staff only', '#f4f1e8', '#8e3b30', 512, 112, 54), 0.85), new THREE.Vector3(2.7, 2.55, 1.58))
  for (const [x, z, w, d] of [[0, -4.42, 11.86, 0.02], [0, 6.92, 11.86, 0.02], [-5.92, 1.25, 0.02, 11.3], [5.92, 1.25, 0.02, 11.3]]) kit.box(x, 0, z, w, 0.09, d, dark, { surface: 'satin' })

  // Front desk: a screen and keyboard, the phone, the appointment book, pens, a mug and a tray of forms.
  kit.box(3.3, 1.1, 3.55, 0.2, 0.02, 0.16, dark, { surface: 'metal' })
  kit.box(3.3, 1.12, 3.55, 0.04, 0.16, 0.03, dark, { surface: 'metal' })
  kit.box(3.3, 1.22, 3.53, 0.56, 0.34, 0.03, dark, { surface: 'satin' })
  poster(scene, 3.3, 1.39, 3.512, Math.PI, 0.52, 0.3, 'Tuesday', ['09:00  Mrs Patel', '09:20  J. Hughes'], '#2f5c58')
  kit.box(3.3, 1.1, 3.32, 0.4, 0.018, 0.14, 0x3c4147, { surface: 'satin' })
  kit.box(1.65, 1.1, 3.5, 0.22, 0.06, 0.18, 0x2a2e33, { surface: 'satin' })
  kit.box(1.62, 1.16, 3.5, 0.07, 0.035, 0.2, 0x2a2e33, { surface: 'satin', turn: 0.1 })
  kit.box(2.7, 1.1, 3.55, 0.36, 0.03, 0.26, 0x8e3b30, { turn: -0.15 })
  kit.box(1.3, 1.1, 3.68, 0.08, 0.11, 0.08, 0x2f6fb0, { surface: 'satin' })
  for (let i = 0; i < 4; i++) kit.box(1.28 + i * 0.015, 1.16, 3.66 + (i % 2) * 0.03, 0.01, 0.13, 0.01, [0xc0453a, dark, 0x3a7ac0, dark][i], { roll: -0.2 + i * 0.12 })
  kit.box(3.72, 1.1, 3.7, 0.26, 0.07, 0.34, 0x8b9197, { surface: 'metal' })
  kit.box(3.72, 1.17, 3.7, 0.22, 0.012, 0.3, 0xf4f1e8)
  poster(scene, 2.6, 0.62, 3.882, 0, 1.1, 0.5, 'Reception', ['Please tell us you have arrived'], '#2f5c58')

  // Waiting room: coats on hooks, a water cooler, a rug, a noticeboard of leaflets.
  kit.box(-5.9, 1.62, 6.35, 0.05, 0.08, 0.9, wood, { surface: 'satin' })
  for (const [i, color] of [[0, 0x3d4f6b], [1, 0x8a5a3a]]) {
    const z = 6.1 + i * 0.45
    kit.box(-5.84, 1.52, z, 0.08, 0.1, 0.14, color)
    for (let j = 0; j < 6; j++) kit.box(-5.83, 1.43 - j * 0.1, z, 0.1, 0.105, 0.28 + j * 0.016, color, { jitter: 0.05 })
  }
  kit.box(5.65, 0, 2.3, 0.34, 0.95, 0.34, 0xd9d8d0, { surface: 'satin' })
  kit.box(5.65, 0.95, 2.3, 0.26, 0.4, 0.26, 0x7fb3d0, { surface: 'metal' })
  kit.box(5.47, 0.72, 2.3, 0.03, 0.05, 0.05, 0x2f6fb0)
  kit.box(-3.4, 0.001, 4.4, 2.6, 0.006, 2.2, 0x3f6b66)
  kit.box(-3.4, 0.004, 4.4, 2.2, 0.006, 1.8, 0xc9b98f)
  poster(scene, -5.91, 1.7, 3.3, Math.PI / 2, 0.7, 0.9, 'Flu season', ['Jabs on Fridays', 'Ask at the desk', 'Under fives free'], '#3a7ac0')
  poster(scene, -5.91, 1.7, 4.4, Math.PI / 2, 0.7, 0.9, 'Wash hands', ['20 seconds', 'Warm water', 'Dry well'], '#c0704a')

  // Consulting room: cupboard of supplies, scales, height chart, stethoscope, cuff, sharps box, the doctor's coat.
  kit.box(-5.7, 1.35, -0.6, 0.4, 0.75, 1.1, 0xe8e6dc, { surface: 'satin' })
  for (const y of [1.55, 1.82]) for (let i = 0; i < 6; i++) kit.box(-5.48, y, -1.02 + i * 0.17, 0.07, 0.14 + (i % 3) * 0.03, 0.09, [0x3f7a72, 0xc0704a, 0x3a7ac0][i % 3], { surface: 'satin' })
  kit.box(-5.46, 1.75, -0.6, 0.015, 0.02, 1.1, steel, { surface: 'metal' })
  kit.box(-3.5, 0, -4.1, 0.34, 0.07, 0.4, 0x8b9197, { surface: 'metal' })
  kit.box(-3.5, 0.07, -4.27, 0.05, 1.05, 0.05, steel, { surface: 'metal' })
  kit.box(-3.5, 1.1, -4.27, 0.24, 0.12, 0.08, 0xe8e6dc, { surface: 'satin' })
  kit.box(-4.6, 0.5, -4.41, 0.22, 1.5, 0.02, 0xf4f1e8, { surface: 'satin' })
  for (let i = 0; i < 29; i++) kit.box(-4.56 - (i % 5 ? 0 : 0.02), 0.55 + i * 0.05, -4.397, i % 5 ? 0.05 : 0.09, 0.008, 0.004, dark)
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; kit.box(-2.02 + Math.cos(a) * 0.09, 0.775, -3.62 + Math.sin(a) * 0.12, 0.04, 0.016, 0.018, 0x23262a, { turn: -a + 1.57 }) }
  kit.box(-2.02, 0.775, -3.46, 0.06, 0.03, 0.06, steel, { surface: 'metal' })
  kit.box(-1.0, 0.77, -3.75, 0.2, 0.06, 0.14, 0x2f5c8a, { surface: 'satin' })
  kit.box(-0.87, 0.77, -4.0, 0.09, 0.11, 0.09, 0xf4f1e8, { surface: 'satin' })
  kit.box(-2.15, 0.77, -4.02, 0.16, 0.2, 0.02, wood, { tilt: -0.15, surface: 'satin' })
  kit.box(-5.75, 1.0, 1.1, 0.14, 0.24, 0.2, 0xd9a52e, { surface: 'satin' })
  kit.box(-5.75, 1.24, 1.1, 0.15, 0.04, 0.21, 0xc0453a, { surface: 'satin' })
  for (let j = 0; j < 9; j++) kit.box(0.4, 1.55 - j * 0.11, -0.9, 0.08, 0.115, 0.34 + j * 0.018, 0xf4f1e8, { jitter: 0.04 })
  kit.box(0.34, 1.35, -0.78, 0.02, 0.07, 0.1, 0x3a7ac0)
  poster(scene, 0.42, 1.65, -2.6, -Math.PI / 2, 0.8, 1.0, 'The heart', ['Atria fill', 'Ventricles pump', '60 to 100 a minute'], '#8e3b30')
  poster(scene, -5.91, 1.7, -2.6, Math.PI / 2, 0.6, 0.75, 'Dr. A. Okafor', ['General practice', 'MBBS, MRCGP'], '#2f5c58')

  // Records room: binders, a printer on its stand, the router with its cables, an extinguisher, boxes of forms.
  binders(kit, 0.78, -2.5, Math.PI / 2)
  binders(kit, 0.78, -0.9, Math.PI / 2)
  kit.box(4.9, 0, 0.95, 0.7, 0.62, 0.5, 0xb9b4a6, { surface: 'satin' })
  kit.box(4.9, 0.62, 0.95, 0.56, 0.26, 0.42, 0x3c4147, { surface: 'satin' })
  kit.box(4.9, 0.88, 0.9, 0.5, 0.03, 0.3, 0x55595e, { surface: 'satin' })
  kit.box(4.9, 0.74, 0.72, 0.34, 0.012, 0.12, 0xf4f1e8)
  kit.box(1.95, 1.62, -4.34, 0.42, 0.1, 0.18, 0xe8e6dc, { surface: 'satin' })
  for (let i = 0; i < 5; i++) {
    kit.box(1.81 + i * 0.07, 1.65, -4.24, 0.012, 0.012, 0.006, 0x5dd68a, { surface: 'glow', power: 1.8 })
    kit.box(1.81 + i * 0.07, 1.31, -4.36, 0.016, 0.32, 0.016, [0x2f6fb0, 0xd9a52e, 0x8b9197][i % 3])
  }
  kit.box(5.7, 0, 1.3, 0.16, 0.5, 0.16, 0xc0453a, { surface: 'satin' })
  kit.box(5.7, 0.5, 1.3, 0.06, 0.1, 0.06, dark, { surface: 'metal' })
  for (let i = 0; i < 4; i++) kit.box(5.6, 1.35, -3.9 + i * 0.85, 0.42, 0.24, 0.55, 0x8a6a45, { jitter: 0.2 })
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
  poster(scene, -5, 1.6, 1.58, 0, 0.6, 0.8, 'Be seen', ['Book online', 'or by phone'], '#3a7ac0')
  poster(scene, 4.6, 1.6, 1.58, 0, 0.6, 0.8, 'Quiet please', ['Patients resting'], '#4f8a52')
  const face = screenMaterial(clockFace().texture, 0.9)
  face.transparent = true
  panel(scene, 0.4, 0.4, face, new THREE.Vector3(1.4, 2.4, 1.58))

  furnish(kit, scene)

  // Ceiling panels and the light they give.
  for (const [x, z, color, power] of [[-2.5, 4.5, 0xffe3bd, 22], [3, 5, 0xffe3bd, 16], [-2.8, -1.5, 0xf2f6ff, 20], [3.2, -1.8, 0xcfe0ff, 16]]) {
    kit.box(x, 2.96, z, 0.9, 0.04, 0.5, 0xfff6e2, { surface: 'glow', power: 1.4 })
    const light = new THREE.PointLight(color, power, 9, 1.6)
    light.position.set(x, 2.6, z)
    // Nothing moves, so these shadows are worked out once.
    light.castShadow = true
    light.shadow.mapSize.set(1024, 1024)
    light.shadow.bias = -0.002
    light.shadow.radius = 4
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
    memo: { name: 'Sticky note on the consulting room wall', at: [-0.3, 1.45, -4.41], box: [0.34, 0.34, 0.08], sheet: { at: [-0.3, 1.45, -4.42], w: 0.28, h: 0.28, size: 54, paper: '#f2b8a0' } },
    label: { name: 'Label on the server', at: [2.2, 1.14, -4.02], box: [0.56, 0.4, 0.1], sheet: { at: [2.2, 1.14, -4.028], w: 0.26, h: 0.09, size: 44, paper: '#e9edf2' } },
  },
}
