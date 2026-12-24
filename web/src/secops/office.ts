/**
 * The shell of the security office and what a night team keeps along its walls. All of it sits flush to a wall or a
 * ceiling, so that paths, clues and sight lines stay as they were.
 */
import * as THREE from 'three'
import { panel, random, type Kit } from '../night/kit'
import { painted } from '../night/textures'
import { windowOn } from '../places/room'

const panelling = 0x2b3644, rib = 0x222b36, rail = 0x6b7885, skirting = 0x161b21, steel = 0x7d858d, dark = 0x1d2228

/** Carpet tiles: two weaves, a darker field under the consoles and a worn path from the door. */
export function carpet(x: number, z: number) {
  const odd = (Math.round(x * 2) + Math.round(z * 2)) & 1
  // A little wear and dye lot in each tile.
  const n = random(Math.round(x * 4) * 97 + Math.round(z * 4) + 1000)()
  const under = Math.abs(x) < 2.8 && z > -3.6 && z < -0.6
  const path = Math.abs(x) < 0.75 && z > -0.6
  const base = under ? (odd ? 0x21424a : 0x1d3a42) : path ? (odd ? 0x3d434e : 0x383e48) : odd ? 0x292f39 : 0x2f3641
  return new THREE.Color(base).multiplyScalar(n < 0.08 ? 1.22 : 0.9 + n * 0.2).getHex()
}

/** Panelling to hand height with a rail over it, along the face of a wall from one end to the other. */
function panelled(kit: Kit, x1: number, z1: number, x2: number, z2: number) {
  const long = Math.hypot(x2 - x1, z2 - z1), turn = Math.atan2(-(z2 - z1), x2 - x1)
  const k = kit.at((x1 + x2) / 2, 0, (z1 + z2) / 2, turn)
  k.box(0, 0.12, 0.004, long, 0.93, 0.008, panelling)
  for (let u = -long / 2 + 0.6; u < long / 2 - 0.2; u += 1.2) k.box(u, 0.14, 0.01, 0.022, 0.9, 0.005, rib)
  k.box(0, 1.05, 0.01, long, 0.035, 0.02, rail, { surface: 'metal' })
  k.box(0, 0, 0.011, long, 0.12, 0.022, skirting, { surface: 'satin' })
}

/** Rain running on a pane: thin bright streaks, drawn once. */
function rain() {
  const rng = random(11)
  return painted(512, 160, (g, w, h) => {
    g.clearRect(0, 0, w, h)
    g.lineCap = 'round'
    for (let i = 0; i < 260; i++) {
      const x = rng() * w, y = rng() * h, long = 6 + rng() * 26
      g.strokeStyle = `rgba(190,215,255,${0.12 + rng() * 0.3})`
      g.lineWidth = 1 + rng()
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x - long * 0.18, y + long)
      g.stroke()
    }
  }).texture
}

export function office(kit: Kit, scene: THREE.Scene) {
  // The four walls of the office; the rack room keeps its own.
  panelled(kit, -6.93, 7.93, -6.93, -4.43)
  panelled(kit, -6.93, -4.43, 3.55, -4.43)
  panelled(kit, -0.62, 7.93, -6.93, 7.93)
  panelled(kit, 4.6, 7.93, 0.62, 7.93)
  panelled(kit, 6.93, 1.58, 6.93, 7.93)
  // Slats that deaden the sound, left of the video wall.
  for (let x = -2.66; x < -2.36; x += 0.09) kit.box(x, 1.12, -4.418, 0.045, 1.9, 0.025, 0x4a3a2c, { jitter: 0.2 })

  // High windows along the west wall: the city at night, in the rain.
  const wet = new THREE.MeshBasicMaterial({ map: rain(), transparent: true, depthWrite: false })
  for (const [i, z] of [1.05, 3.25, 5.45].entries()) {
    windowOn(kit, scene, { x: -6.93, z, turn: Math.PI / 2 }, { view: 'city', seed: 3 + i, w: 1.8, h: 0.48, sill: 2.48 })
    panel(scene, 1.8, 0.48, wet, new THREE.Vector3(-6.902, 2.72, z), Math.PI / 2)
  }
  panel(scene, 1.6, 0.8, wet, new THREE.Vector3(5.6, 1.9, 7.9), Math.PI)

  // Ceiling: beams, a round duct with its collars, and a tray of cable running to the rack room.
  for (const z of [-3.3, -0.4, 2.6, 5.5]) kit.box(-1.7, 2.98, z, 10.5, 0.12, 0.18, 0x1b212a)
  for (let x = -6.6; x < 3.3; x += 0.66) kit.box(x + 0.33, 2.84, 4.1, 0.34, 0.68, 0.34, 0x646d78, { surface: 'metal', shape: 'round', roll: Math.PI / 2 })
  for (let x = -6.4; x < 3.4; x += 1.32) kit.box(x, 2.99, 4.1, 0.38, 0.05, 0.38, 0x3c444f, { surface: 'metal', shape: 'round', roll: Math.PI / 2 })
  for (const s of [-0.14, 0.14]) kit.box(-1.7, 2.9, 0.9 + s, 10.5, 0.04, 0.025, steel, { surface: 'metal' })
  for (let x = -6.8; x < 3.5; x += 0.3) kit.box(x, 2.895, 0.9, 0.035, 0.015, 0.29, steel, { surface: 'metal' })
  for (const [i, c] of [0x1f3f5e, 0x6e5626, 0x15181b].entries()) kit.box(-1.7, 2.925, 0.82 + i * 0.08, 10.5, 0.03, 0.03, c)

  // Lamps hung low over the places people sit. Those by the video wall are kept high, out of the way of it.
  for (const [x, y, z] of [[-1.3, 2.68, -1.9], [1.3, 2.68, -1.9], [-5.9, 2.3, -2.4], [0, 2.36, 1.95], [-4.8, 2.36, 6], [3, 2.36, 5.1]] as const) {
    kit.box(x, y + 0.1, z, 0.012, 3.1 - y - 0.1, 0.012, dark)
    kit.box(x, y, z, 0.5, 0.1, 0.24, dark, { surface: 'metal', shape: 'soft' })
    kit.box(x, y - 0.008, z, 0.42, 0.01, 0.18, 0xffe3bd, { surface: 'glow', power: 1.5 })
  }

  // A side table under the left screen, with the night team's radios on charge.
  const radios = kit.at(-3.75, 0, -4.18)
  radios.box(0, 0.72, 0, 1.0, 0.04, 0.46, 0x5b4634, { surface: 'satin' })
  for (const u of [-0.46, 0.46]) radios.box(u, 0, 0, 0.04, 0.72, 0.4, dark, { surface: 'metal' })
  radios.box(0, 0.76, -0.05, 0.7, 0.05, 0.16, dark, { surface: 'satin' })
  for (let i = 0; i < 4; i++) {
    const u = -0.25 + i * 0.165
    radios.box(u, 0.81, -0.05, 0.07, 0.17, 0.045, 0x23272c, { surface: 'satin', shape: 'soft' })
    radios.box(u - 0.018, 0.98, -0.05, 0.016, 0.09, 0.016, 0x15181b, { shape: 'round' })
    radios.box(u, 0.93, -0.025, 0.045, 0.025, 0.006, 0x14301f)
    radios.box(u + 0.02, 0.775, 0.032, 0.012, 0.012, 0.006, i === 2 ? 0xe6b04a : 0x4fd185, { surface: 'glow', power: 1.8 })
  }
  // Below it, hard cases for taking evidence away.
  for (const [u, h, c] of [[-0.22, 0.24, 0xb4772f], [0.24, 0.18, 0x2f3a45]] as const) {
    radios.box(u, 0, 0.02, 0.4, h, 0.32, c, { surface: 'satin', shape: 'soft' })
    radios.box(u, h, 0.02, 0.14, 0.025, 0.04, dark, { surface: 'metal' })
    for (const s of [-0.13, 0.13]) radios.box(u + s, h - 0.07, 0.185, 0.05, 0.05, 0.012, steel, { surface: 'metal' })
  }

  // Under the right screen, a locked cabinet of spare laptops.
  const spares = kit.at(3.05, 0, -4.2)
  spares.box(0, 0, 0, 0.7, 0.95, 0.42, 0x3a4652, { surface: 'satin', shape: 'soft' })
  for (let i = 0; i < 5; i++) {
    spares.box(0, 0.12 + i * 0.16, 0.213, 0.6, 0.012, 0.006, 0x14181d)
    spares.box(0.24, 0.17 + i * 0.16, 0.216, 0.018, 0.018, 0.008, i === 3 ? 0x2a3038 : 0x4fd185, { surface: 'glow', power: 1.6 })
  }
  spares.box(-0.27, 0.5, 0.217, 0.02, 0.09, 0.012, steel, { surface: 'metal' })

  // By the IT desk: the shredder and the locked bin for paper that must not be read.
  const shred = kit.at(-6.66, 0, 0.55, Math.PI / 2)
  shred.box(0, 0, 0, 0.36, 0.52, 0.3, 0x2b3036, { surface: 'satin' })
  shred.box(0, 0.52, 0, 0.4, 0.12, 0.34, dark, { surface: 'satin', shape: 'soft' })
  shred.box(0, 0.642, 0.02, 0.26, 0.004, 0.025, 0x05070a)
  shred.box(0.14, 0.642, 0.11, 0.025, 0.006, 0.025, 0x4fd185, { surface: 'glow', power: 1.6 })
  const bin = kit.at(-6.66, 0, 3.75, Math.PI / 2)
  bin.box(0, 0, 0, 0.42, 0.82, 0.36, 0x2f5670, { surface: 'satin', shape: 'soft' })
  bin.box(0, 0.82, 0, 0.45, 0.05, 0.39, 0x24435a, { surface: 'satin', shape: 'soft' })
  bin.box(0, 0.872, 0.05, 0.28, 0.004, 0.03, 0x05070a)
  bin.box(0.15, 0.66, 0.183, 0.035, 0.035, 0.012, steel, { surface: 'metal' })
}
