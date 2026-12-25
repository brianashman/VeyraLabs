import type { Variation } from './variants'
import * as THREE from 'three'
import { own, Kit, panel, random } from './kit'
import { screenMaterial, sign } from './textures'
import { consoleScreen } from './laptops'
import { machines, rackX } from './rackList'
import { FLOOR } from './floor'
import type { Walls } from './room'

/** The server room. The real racks show what their simulated servers are really doing. */
export type Led = {
  position: THREE.Vector3
  turn: number
  w: number
  h: number
  /** The real server it belongs to, if it is on a real rack. */
  rack?: string
  kind: 'power' | 'activity' | 'port' | 'fault'
  color: number
  phase: number
}

export const RACK = { z: -1.15, width: 0.68, depth: 0.95, height: 2.24 }

/** `extra` are lights elsewhere that follow a server, such as its port on the switch. */
export function buildServers(scene: THREE.Scene, kit: Kit, walls: Walls, extra: Led[] = [], vary?: Variation) {
  const rng = random(77)
  const leds: Led[] = [...extra, ...(vary?.draw.leds ?? [])]
  const dark = 0x15181b, frame = 0x24282c, face = 0x353b41

  const rack = (x: number, z: number, name: string, real = false) => {
    const owner = real ? name : undefined
    const r = kit.at(x, 0, z)
    const { width: w, depth: d, height: h } = RACK
    const front = d / 2
    const led = (lx: number, ly: number, kind: Led['kind'], color: number, lw = 0.018, lh = 0.012, lz = front + 0.004) =>
      leds.push({ position: r.point(lx, ly, lz), turn: 0, w: lw, h: lh, rack: owner, kind, color, phase: rng() * 100 })

    for (const sx of [-w / 2 + 0.025, w / 2 - 0.025]) for (const sz of [-d / 2 + 0.025, d / 2 - 0.025]) r.box(sx, 0.06, sz, 0.05, h - 0.06, 0.05, frame, { surface: 'metal' })
    for (const sx of [-w / 2 + 0.03, w / 2 - 0.03]) r.box(sx, 0, 0, 0.06, 0.06, d, 0x0e1012, { surface: 'metal' })
    r.box(0, 0.06, 0, w, 0.04, d, frame, { surface: 'metal' })
    r.box(0, h, 0, w, 0.06, d, frame, { surface: 'metal' })
    for (let i = 0; i < 9; i++) r.box(0, h + 0.06, -0.3 + i * 0.07, w - 0.2, 0.006, 0.025, 0x0c0e10)
    // Side panels, and a back that shows fans and power.
    for (const sx of [-w / 2 + 0.008, w / 2 - 0.008]) r.box(sx, 0.1, 0, 0.012, h - 0.1, d - 0.1, 0x1b1f23, { surface: 'metal' })
    r.box(0, 0.1, -d / 2 + 0.06, w - 0.05, h - 0.1, 0.02, dark, { surface: 'metal' })
    for (let y = 0.2; y < h - 0.2; y += 0.16) {
      for (const fx of [-0.17, 0.0]) {
        r.box(fx, y, -d / 2 + 0.042, 0.12, 0.11, 0.015, face, { surface: 'metal', jitter: 0.1 })
        for (let s = 0; s < 4; s++) r.box(fx, y + 0.014 + s * 0.025, -d / 2 + 0.032, 0.1, 0.008, 0.006, 0x08090a)
      }
      r.box(0.19, y + 0.02, -d / 2 + 0.04, 0.09, 0.06, 0.02, 0x41474d, { surface: 'metal' })
      leds.push({ position: r.point(0.19, y + 0.09, -d / 2 + 0.035), turn: Math.PI, w: 0.016, h: 0.012, rack: owner, kind: 'power', color: 0x4fd185, phase: rng() * 100 })
    }

    const inner = w - 0.11
    let y = 0.13
    let placedName = false
    while (y < h - 0.1) {
      let kind = Math.floor(rng() * 6)
      if (real && !placedName && y > 1.05) kind = 6
      const height = kind === 1 || kind === 6 ? 0.19 : 0.092
      if (y + height > h - 0.02) break
      const plate = (color: number, depth = 0.06) => r.box(0, y + 0.004, front - depth / 2 - 0.015, inner, height - 0.008, depth, color, { surface: 'metal', jitter: 0.12 })
      // Rails and screws.
      for (const sx of [-inner / 2 - 0.012, inner / 2 + 0.012]) {
        r.box(sx, y + 0.006, front - 0.018, 0.022, height - 0.012, 0.01, 0x55595e, { surface: 'metal' })
        r.box(sx, y + height / 2 - 0.006, front - 0.01, 0.01, 0.01, 0.008, 0xaeb2b5, { surface: 'metal' })
      }
      const skin = front - 0.015
      if (kind === 6) {
        placedName = true
        plate(0x47505a, 0.5)
        for (let i = 0; i < 4; i++) {
          r.box(-0.21 + i * 0.082, y + 0.024, skin + 0.006, 0.07, 0.07, 0.012, 0x22272c, { surface: 'satin' })
          r.box(-0.21 + i * 0.082, y + 0.079, skin + 0.015, 0.055, 0.008, 0.008, 0x9aa0a6, { surface: 'metal' })
          led(-0.19 + i * 0.082, y + 0.04, 'activity', 0x4fd185, 0.012, 0.012, skin + 0.015)
        }
        panel(scene, 0.24, 0.062, new THREE.MeshBasicMaterial({ map: sign(name, '#d8d5c6', '#14170f', 384, 100, 70), color: 0x9a9a92, fog: false }), r.point(-0.1, y + 0.143, skin + 0.002))
        // A wide status bar that is easy to read from across the room.
        led(0.15, y + 0.143, 'fault', 0x4fd185, 0.17, 0.028, skin + 0.008)
        for (let i = 0; i < 3; i++) led(0.11 + i * 0.045, y + 0.06, 'fault', 0x4fd185, 0.022, 0.022, skin + 0.008)
      } else if (kind === 0 || kind === 4) {
        plate(face, 0.5)
        for (let i = 0; i < 4; i++) {
          r.box(-0.22 + i * 0.07, y + 0.016, skin + 0.004, 0.062, height - 0.032, 0.01, 0x1c2024, { surface: 'satin' })
          r.box(-0.2 + i * 0.07, y + 0.024, skin + 0.011, 0.008, height - 0.048, 0.008, 0x8b9197, { surface: 'metal' })
        }
        for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) r.box(0.08 + i * 0.015, y + 0.022 + j * 0.018, skin + 0.001, 0.008, 0.009, 0.004, 0x07090a)
        led(0.238, y + 0.058, 'power', 0x4fd185)
        led(0.238, y + 0.03, 'activity', rng() < 0.7 ? 0x4fd185 : 0x6ab8ff)
      } else if (kind === 1) {
        plate(0x2b3035, 0.5)
        for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) {
          const bx = -0.21 + i * 0.084, by = y + 0.016 + j * 0.083
          r.box(bx, by, skin + 0.004, 0.076, 0.072, 0.012, 0x41474e, { surface: 'metal', jitter: 0.15 })
          r.box(bx - 0.006, by + 0.052, skin + 0.012, 0.05, 0.01, 0.008, 0x17191c)
          led(bx + 0.024, by + 0.015, 'activity', 0x6ab8ff, 0.011, 0.009, skin + 0.013)
        }
      } else if (kind === 2) {
        plate(0x1d3038)
        for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) {
          r.box(-0.215 + i * 0.037, y + 0.012 + j * 0.033, skin + 0.001, 0.028, 0.025, 0.006, 0x050708)
          if (rng() < 0.62) led(-0.215 + i * 0.037, y + 0.076 + j * 0.008, 'port', rng() < 0.85 ? 0x4fd185 : 0xe6b04a, 0.01, 0.006, skin + 0.004)
        }
        // A few patch cables drooping to the side.
        const hue = [0x245784, 0x7d6426, 0x565d64][Math.floor(rng() * 3)]
        for (let i = 0; i < 4; i++) {
          if (rng() < 0.45) continue
          const from = -0.2 + i * 0.09, drop = 0.03 + i * 0.012 + rng() * 0.02
          r.box(from, y + 0.022, front + 0.004, 0.016, 0.016, 0.022, 0x9aa0a6)
          r.box(from, y + 0.03 - drop, front + 0.018, 0.007, drop, 0.007, hue)
          r.box((from + 0.26) / 2, y + 0.028 - drop, front + 0.018, 0.26 - from, 0.007, 0.007, hue)
        }
      } else if (kind === 3) {
        plate(0x1b1e21)
        for (let i = 0; i < 12; i++) r.box(-0.215 + i * 0.039, y + 0.035, skin + 0.001, 0.026, 0.024, 0.006, 0x5d6368, { surface: 'metal' })
        r.box(0, y + 0.072, skin + 0.001, inner - 0.08, 0.007, 0.004, 0xc9c5b8)
      } else {
        plate(0x22262a)
        for (let i = 0; i < 24; i++) r.box(-0.22 + i * 0.019, y + 0.026, skin + 0.001, 0.008, 0.042, 0.004, 0x090b0c)
      }
      y += height + 0.004
    }
  }

  for (const machine of machines) rack(rackX(machine.name), RACK.z, machine.name, !!machine.real)
  if (!vary?.backRow()) for (const x of [3.02, 3.76, 4.5, 5.24, 5.98]) rack(x, -3.85, '')

  const beacons = new Map<string, THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>>()
  for (const { name, real } of machines) {
    const x = rackX(name)
    if (!real) {
      // A name plate over the rack.
      panel(scene, 0.3, 0.075, new THREE.MeshBasicMaterial({ map: sign(name, '#1c2226', '#b9c2b8', 384, 100, 62), fog: false }), new THREE.Vector3(x, RACK.height + 0.031, RACK.z + RACK.depth / 2 + 0.006))
      continue
    }
    // A real rack carries a status beacon instead.
    kit.box(x, RACK.height + 0.06, RACK.z + 0.3, 0.16, 0.04, 0.16, 0x111315, { surface: 'metal' })
    const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.11, 0.1), new THREE.MeshBasicMaterial({ fog: false }))
    beacon.position.set(x, RACK.height + 0.155, RACK.z + 0.3)
    scene.add(beacon)
    beacons.set(name, beacon)
    kit.box(x, RACK.height + 0.21, RACK.z + 0.3, 0.12, 0.018, 0.12, 0x111315, { surface: 'metal' })
  }

  // Cable trays overhead with bundles, dropping into each rack.
  const tray = (z: number) => {
    for (const side of [-0.17, 0.17]) kit.box(4.6, 2.66, z + side, 5.3, 0.05, 0.025, 0x777d82, { surface: 'metal' })
    for (let x = 2.0; x <= 7.2; x += 0.22) kit.box(x, 2.65, z, 0.035, 0.02, 0.34, 0x777d82, { surface: 'metal' })
    const colors = [0x2f6fb0, 0x2f6fb0, 0x8b9197, 0xb08a2a, 0x17191c, 0x17191c]
    colors.forEach((c, i) => {
      for (let x = 2.0; x < 7.2; x += 0.4) kit.box(x + 0.2, 2.68 + (i % 2) * 0.028 + Math.sin(x * 2.3 + i * 4) * 0.008, z - 0.12 + i * 0.048, 0.42, 0.026, 0.026, c, { turn: Math.sin(x * 3 + i) * 0.04 })
    })
    // A drop for each rack below: the front row follows the list.
    for (let i = 0; i < (z === -1.3 ? machines.length : 5); i++) {
      const x = 3.02 + i * 0.74
      for (let k = 0; k < 3; k++) kit.box(x - 0.08 + k * 0.05, 2.28, z - 0.05 - k * 0.04, 0.022, 0.42, 0.022, colors[(i + k) % 6], { shape: 'round' })
    }
    // Rods to the structure above.
    for (const x of [2.2, 4.6, 7.0]) for (const side of [-0.17, 0.17]) kit.box(x, 2.7, z + side, 0.016, 0.62, 0.016, 0x5b6065, { surface: 'metal' })
  }
  tray(-1.3)
  tray(-3.95)
  for (const side of [-0.14, 0.14]) kit.box(2.2 + side, 2.66, -2.62, 0.025, 0.05, 2.3, 0x777d82, { surface: 'metal' })
  for (let k = 0; k < 4; k++) kit.box(2.11 + k * 0.05, 2.69, -2.62, 0.024, 2.5, 0.024, [0x2f6fb0, 0xb08a2a, 0x17191c, 0x8b9197][k], { shape: 'round', tilt: Math.PI / 2 })

  // Cooling unit against the right wall.
  const cooling = kit.at(FLOOR.x - 0.45, 0, -3.6, -Math.PI / 2)
  cooling.box(0, 0, 0, 1.7, 2.1, 0.75, 0x9aa09f, { surface: 'satin' })
  cooling.box(0, 2.1, 0, 1.5, 0.08, 0.62, 0x6b7173, { surface: 'metal' })
  for (let i = 0; i < 16; i++) cooling.box(0, 0.16 + i * 0.062, 0.38, 1.45, 0.028, 0.012, 0x2a3033, { surface: 'metal' })
  cooling.box(-0.35, 1.45, 0.383, 0.42, 0.22, 0.01, 0x14191c, { surface: 'satin' })
  cooling.box(-0.45, 1.53, 0.39, 0.14, 0.05, 0.004, 0x6ab8ff, { surface: 'glow', power: 1.8 })
  cooling.box(-0.25, 1.53, 0.39, 0.04, 0.05, 0.004, 0x4fd185, { surface: 'glow', power: 1.8 })
  const fan = new THREE.Group()
  const blades = new Kit()
  for (let i = 0; i < 5; i++) blades.at(0, 0, 0).box(Math.cos((i / 5) * 6.283) * 0.11, Math.sin((i / 5) * 6.283) * 0.11 - 0.035, 0, 0.17, 0.07, 0.012, 0x3b4246, { surface: 'metal', roll: (i / 5) * 6.283 })
  blades.box(0, -0.04, 0.012, 0.08, 0.08, 0.02, 0x8b9197, { surface: 'metal' })
  blades.build(fan, false)
  const rotor = new THREE.Group()
  rotor.add(fan)
  rotor.position.copy(cooling.point(0.42, 1.55, 0.395))
  rotor.rotation.y = -Math.PI / 2
  scene.add(rotor)

  // Battery cabinet.
  const ups = kit.at(FLOOR.x - 0.45, 0, -0.9, -Math.PI / 2)
  ups.box(0, 0, 0, 0.9, 1.25, 0.7, 0x1f2428, { surface: 'metal' })
  ups.box(0, 0.92, 0.355, 0.5, 0.18, 0.01, 0x0d1412, { surface: 'satin' })
  ups.box(-0.1, 0.99, 0.362, 0.2, 0.04, 0.004, 0x4fd185, { surface: 'glow', power: 1.8 })
  for (let i = 0; i < 9; i++) ups.box(0, 0.12 + i * 0.06, 0.355, 0.7, 0.022, 0.008, 0x0b0d0f)

  // Crash cart with a laptop plugged in.
  const cart = kit.at(6.35, 0, 1.15, -0.55)
  for (const sx of [-0.33, 0.33]) for (const sz of [-0.23, 0.23]) {
    cart.box(sx, 0.05, sz, 0.035, 0.86, 0.035, 0x8b9197, { surface: 'metal' })
    cart.box(sx, 0, sz, 0.06, 0.06, 0.06, 0x0d0f11)
  }
  for (const y of [0.3, 0.9]) cart.box(0, y, 0, 0.76, 0.035, 0.54, 0x50565c, { surface: 'metal' })
  own('cart laptop', () => {
    cart.box(0, 0.935, 0.05, 0.44, 0.022, 0.3, 0x2a2e33, { surface: 'metal' })
    cart.box(0, 0.955, -0.11, 0.44, 0.29, 0.016, 0x2a2e33, { surface: 'metal', tilt: -0.22 })
  })
  panel(scene, 0.4, 0.25, screenMaterial(consoleScreen(), 1), cart.point(0, 1.1, -0.1), -0.55, -0.22)
  cart.box(-0.2, 0.335, 0, 0.24, 0.12, 0.3, 0x9c3f2c, { surface: 'satin' })
  cart.box(0.17, 0.335, 0.04, 0.3, 0.06, 0.2, 0x2f5c8a, { surface: 'satin' })
  // Its cable runs back into the rack.
  for (let i = 0; i < 16; i++) {
    const t = i / 15
    kit.box(6.15 - t * 1.4, 0.008, 1.1 - t * 1.75 + Math.sin(t * 7) * 0.09, 0.12, 0.018, 0.018, 0xb08a2a, { turn: 1.05 + Math.cos(t * 7) * 0.4 })
  }

  // A stool, pulled up.
  const stool = kit.at(5.45, 0, 1.75)
  stool.box(0, 0.5, 0, 0.34, 0.06, 0.34, 0x23262a, { surface: 'satin' })
  for (const sx of [-0.12, 0.12]) for (const sz of [-0.12, 0.12]) stool.box(sx, 0, sz, 0.035, 0.5, 0.035, 0x8b9197, { surface: 'metal' })
  stool.box(0, 0.18, 0.12, 0.27, 0.025, 0.025, 0x8b9197, { surface: 'metal' })

  if (!vary?.bench()) {
    // Workbench with a server opened up.
    const bench = kit.at(5.2, 0, 4.4)
    bench.box(0, 0.82, 0, 2.4, 0.07, 0.8, 0x6b4a33, { surface: 'satin', jitter: 0.06 })
    for (const sx of [-1.12, 1.12]) for (const sz of [-0.33, 0.33]) bench.box(sx, 0, sz, 0.07, 0.82, 0.07, 0x23262a, { surface: 'metal' })
    bench.box(0, 0.3, 0, 2.3, 0.04, 0.7, 0x2d3236, { surface: 'metal' })
    bench.box(-0.5, 0.89, 0, 0.82, 0.03, 0.55, 0x5a6066, { surface: 'metal' })
    for (const sx of [-0.9, -0.1]) bench.box(sx, 0.89, 0, 0.025, 0.11, 0.55, 0x5a6066, { surface: 'metal' })
    bench.box(-0.62, 0.92, 0.04, 0.42, 0.012, 0.4, 0x1f5136, { surface: 'satin' })
    for (let i = 0; i < 6; i++) bench.box(-0.76 + i * 0.055, 0.932, -0.02, 0.018, 0.05, 0.2, 0x8b9197, { surface: 'metal' })
    bench.box(-0.46, 0.932, 0.17, 0.11, 0.06, 0.1, 0x2a2e33, { surface: 'metal' })
    for (let i = 0; i < 3; i++) bench.box(-0.28, 0.92, -0.18 + i * 0.16, 0.13, 0.085, 0.12, 0x15181b)
    for (let i = 0; i < 4; i++) bench.box(0.35 + i * 0.012, 0.89 + i * 0.033, -0.12, 0.2, 0.03, 0.3, 0x8b9197, { surface: 'metal', turn: (rng() - 0.5) * 0.2 })
    bench.box(0.75, 0.89, 0.15, 0.04, 0.025, 0.26, 0xc9791f, { turn: 0.7 })
    bench.box(0.85, 0.89, 0.06, 0.018, 0.012, 0.2, 0xaeb2b5, { surface: 'metal', turn: 0.5 })
    bench.box(0.9, 0.89, -0.2, 0.14, 0.12, 0.14, 0x32506b, { surface: 'satin' })
    for (let i = 0; i < 20; i++) bench.box(0.5 + Math.cos(i * 0.7) * 0.15, 0.89 + i * 0.001, 0.12 + Math.sin(i * 0.7) * 0.13, 0.11, 0.016, 0.016, 0x2f6fb0, { turn: -i * 0.7 + 1.57 })
    for (let i = 0; i < 3; i++) bench.box(-0.65 + i * 0.55, 0.34, 0.02, 0.46, 0.24 + rng() * 0.12, 0.5, 0x8a6a45, { jitter: 0.15, turn: (rng() - 0.5) * 0.3 })
  }

  // Fire extinguisher by the door, and the warning beside it.
  const ext = kit.at(1.75, 0, 4.95)
  ext.box(0, 0, 0, 0.22, 0.55, 0.22, 0xa3261b, { surface: 'satin' })
  ext.box(0, 0.55, 0, 0.14, 0.07, 0.14, 0xa3261b, { surface: 'satin' })
  ext.box(0, 0.62, 0, 0.06, 0.08, 0.06, 0x17191c, { surface: 'metal' })
  ext.box(0.06, 0.66, 0, 0.14, 0.025, 0.04, 0x17191c, { surface: 'metal' })
  ext.box(0, 0.22, 0.112, 0.16, 0.18, 0.004, 0xc9c5b8)

  // Back wall of the server room: electrical cabinet, conduits and the sign.
  const wallZ = FLOOR.back + 0.005
  const back = new Kit()
  back.box(6.9, 0.9, wallZ + 0.1, 0.8, 1.15, 0.2, 0x8d9290, { surface: 'satin' })
  back.box(6.9, 0.96, wallZ + 0.205, 0.7, 1.03, 0.012, 0x7d8280, { surface: 'satin' })
  back.box(7.17, 1.45, wallZ + 0.22, 0.03, 0.16, 0.02, 0x23262a, { surface: 'metal' })
  back.box(6.7, 1.75, wallZ + 0.214, 0.16, 0.14, 0.004, 0xd9b94a)
  for (const x of [6.7, 6.9, 7.1]) back.box(x, 2.05, wallZ + 0.07, 0.05, 1.2, 0.05, 0x6b7173, { surface: 'metal' })
  for (const x of [2.1, 2.3]) back.box(x, 0.4, wallZ + 0.05, 0.035, 2.9, 0.035, 0x6b7173, { surface: 'metal' })
  back.build(walls.back)
  panel(walls.back, 1.25, 0.25, new THREE.MeshStandardMaterial({ map: sign('SERVER ROOM', '#1c2226', '#c9d1c6', 640, 128, 64), roughness: 0.7 }), new THREE.Vector3(2.9, 2.98, wallZ + 0.11))
  // The light fittings hang where a ceiling would be.
  for (const x of [3.3, 5.7]) {
    kit.box(x, 3.22, 0.35, 1.5, 0.06, 0.16, 0x2a2e33, { surface: 'metal' })
    kit.box(x, 3.21, 0.35, 1.42, 0.012, 0.09, 0xcfe4ff, { surface: 'glow', power: 1.5 })
    for (const side of [-0.6, 0.6]) kit.box(x + side, 3.28, 0.35, 0.012, 0.34, 0.012, 0x5b6065, { surface: 'metal' })
  }

  // One mesh for every light on the racks, coloured each frame.
  const lights = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.006), new THREE.MeshBasicMaterial({ fog: false }), leds.length)
  const place = new THREE.Object3D()
  const none = new THREE.Color(0)
  leds.forEach((led, i) => {
    place.position.copy(led.position)
    place.rotation.y = led.turn
    place.scale.set(led.w, led.h, 1)
    place.updateMatrix()
    lights.setMatrixAt(i, place.matrix)
    lights.setColorAt(i, none)
  })
  lights.frustumCulled = false
  scene.add(lights)

  return { leds, lights, beacons, rotor: fan }
}
