import * as THREE from 'three'
import { foliage } from './parts'
import { Kit, panel, random } from './kit'
import { FLOOR } from './floor'
import { realMachines } from './rackList'
import type { Walls } from './room'
import type { Led } from './servers'
import { screenMaterial, sign } from './textures'

/** Something in a room that a click sets going. Nothing it moves casts a shadow. */
export type Effect = { run: () => void; tick?: (delta: number, t: number) => void }

const { x: X, front: F } = FLOOR

/** A group of boxes that moves on its own. */
export function loose(scene: THREE.Object3D, at: [number, number, number], draw: (kit: Kit) => void) {
  const group = new THREE.Group()
  group.position.set(...at)
  const kit = new Kit()
  draw(kit)
  kit.build(group, false)
  scene.add(group)
  return group
}

/** Counts down after a click: 1 at the start, 0 when done. */
export function timed(seconds: number) {
  let left = 0
  return {
    // A click while it plays does nothing: nothing jumps back to its start.
    start: () => { if (left <= 0) left = seconds },
    step: (delta: number) => { left = Math.max(0, left - delta); return left / seconds },
  }
}

/** Reception and the network closet, in the front of the building. */
export function buildWings(scene: THREE.Scene, kit: Kit, walls: Walls) {
  const rng = random(61)
  const effects: Record<string, Effect> = {}
  const leds: Led[] = []

  const plant = (x: number, z: number) => {
    const p = kit.at(x, 0, z)
    p.box(0, 0, 0, 0.42, 0.45, 0.42, 0x2d3236, { surface: 'satin' })
    p.box(0, 0.45, 0, 0.36, 0.02, 0.36, 0x2a1d14)
    p.box(0, 0.45, 0, 0.05, 0.85, 0.05, 0x4c3a25)
    foliage(p, rng, 1.45, 0.34)
  }

  // ---- reception ----
  const desk = kit.at(-2.3, 0, 7.9, -Math.PI / 2)
  desk.box(0, 0, 0.3, 1.9, 1.06, 0.1, 0x2c3a34, { surface: 'satin' })
  for (let i = 0; i < 18; i++) desk.box(-0.9 + i * 0.106, 0.08, 0.36, 0.05, 0.9, 0.02, 0x80603f, { surface: 'satin', jitter: 0.12 })
  desk.box(0, 1.06, 0.24, 2.0, 0.05, 0.34, 0x8d8577, { surface: 'satin' })
  desk.box(0, 0.72, -0.1, 1.8, 0.05, 0.62, 0x80603f, { surface: 'satin', jitter: 0.08 })
  for (const u of [-0.9, 0.9]) desk.box(u, 0, -0.05, 0.08, 1.06, 0.72, 0x2c3a34, { surface: 'satin' })
  desk.box(-0.3, 0.77, -0.02, 0.5, 0.34, 0.03, 0x121416, { surface: 'satin', tilt: -0.1 })
  panel(scene, 0.44, 0.27, screenMaterial(new THREE.CanvasTexture(visitors()), 1.05), desk.point(-0.3, 0.945, -0.04), Math.PI / 2, 0.1)
  desk.box(0.55, 1.11, 0.24, 0.12, 0.03, 0.12, 0x23262a, { surface: 'metal' })
  desk.box(0.55, 1.14, 0.24, 0.07, 0.05, 0.07, 0xc9a45a, { surface: 'metal' })
  for (let i = 0; i < 5; i++) desk.box(0.3, 0.77 + i * 0.005, -0.1, 0.22, 0.005, 0.3, 0xb9b8ae, { turn: (rng() - 0.5) * 0.3 })
  const seat = kit.at(-1.6, 0, 7.9, Math.PI / 2)
  seat.box(0, 0.45, 0, 0.5, 0.08, 0.48, 0x33302b)
  seat.box(0, 0.5, 0.24, 0.46, 0.6, 0.07, 0x33302b)
  seat.box(0, 0.05, 0, 0.06, 0.4, 0.06, 0x8a9096, { surface: 'metal' })
  seat.box(0, 0, 0, 0.5, 0.05, 0.5, 0x1b1e21, { surface: 'metal' })

  // Where visitors wait.
  for (const [z, turn] of [[5.95, 0], [9.0, Math.PI]] as const) {
    const chair = kit.at(-6.7, 0, z, turn)
    chair.box(0, 0.16, 0, 0.78, 0.26, 0.66, 0x6a4636)
    chair.box(0, 0.42, -0.25, 0.78, 0.5, 0.18, 0x6a4636, { tilt: -0.1 })
    for (const u of [-0.43, 0.43]) chair.box(u, 0.16, 0, 0.14, 0.45, 0.7, 0x5c3d2f)
    for (const u of [-0.32, 0.32]) for (const v of [-0.26, 0.26]) chair.box(u, 0, v, 0.05, 0.16, 0.05, 0x23262a, { surface: 'metal' })
  }
  plant(-7.55, 5.95)
  plant(1.0, 9.0)
  plant(-1.55, 9.05)

  // The lift, set into the left wall.
  const inside = new THREE.Group()
  walls.left.add(inside)
  const liftAt = 7.4
  const around = new Kit()
  for (const z of [-0.8, 0.8]) around.box(-X + 0.06, 0, liftAt + z, 0.12, 2.3, 0.12, 0x8b9197, { surface: 'metal' })
  around.box(-X + 0.06, 2.3, liftAt, 0.12, 0.12, 1.72, 0x8b9197, { surface: 'metal' })
  around.box(-X + 0.012, 0, liftAt, 0.02, 2.3, 1.48, 0xd9b483, { surface: 'glow', power: 0.32 })
  around.box(-X + 0.04, 1.0, liftAt, 0.03, 0.04, 1.3, 0x8b9197, { surface: 'metal' })
  around.build(inside)
  const doors = [-1, 1].map((side) => loose(inside, [-X + 0.1, 0, liftAt + side * 0.37], (door) => {
    door.box(0, 0.01, 0, 0.04, 2.28, 0.735, 0x747b80, { surface: 'metal' })
    door.box(0.022, 0.1, -side * 0.34, 0.006, 2.1, 0.012, 0x2a2e33, { surface: 'metal' })
  }))
  panel(walls.left, 0.42, 0.16, screenMaterial(sign('▲ 5', '#10161a', '#ffb765', 256, 96, 60), 1.1), new THREE.Vector3(-X + 0.02, 2.62, liftAt), Math.PI / 2)
  // The doors turn round wherever they are, and close by themselves.
  let shut = 0, goal = 0, wait = 0
  effects.lift = {
    run: () => { goal = goal ? 0 : 1; wait = goal ? 6 : 0 },
    tick: (delta) => {
      if (wait > 0 && (wait -= delta) <= 0) goal = 0
      shut = goal > shut ? Math.min(goal, shut + delta * 0.9) : Math.max(goal, shut - delta * 0.9)
      const open = THREE.MathUtils.smoothstep(shut, 0, 1)
      doors.forEach((door, i) => (door.position.z = liftAt + (i ? 1 : -1) * (0.37 + open * 0.6)))
    },
  }

  // Vending machine, humming by the glass.
  const vend = kit.at(0.2, 0, 5.95)
  vend.box(0, 0, -0.02, 0.92, 1.95, 0.6, 0x6e2f2a, { surface: 'satin' })
  vend.box(-0.1, 0.62, 0.285, 0.6, 1.2, 0.01, 0xbfd6e8, { surface: 'glow', power: 0.5 })
  for (let row = 0; row < 5; row++) {
    vend.box(-0.1, 0.66 + row * 0.23, 0.295, 0.6, 0.015, 0.02, 0x3a3f44, { surface: 'metal' })
    for (let i = 0; i < 6; i++) vend.box(-0.35 + i * 0.1, 0.675 + row * 0.23, 0.3, 0.06, 0.13, 0.02, [0xc9791f, 0x2f6fb0, 0x8e3b30, 0x3f7a4a][(row + i) % 4], { surface: 'satin' })
  }
  vend.box(-0.1, 0.22, 0.29, 0.6, 0.2, 0.02, 0x0b0d0f)
  vend.box(0.31, 0.9, 0.29, 0.18, 0.5, 0.02, 0x23262a, { surface: 'metal' })
  vend.box(0.31, 1.28, 0.302, 0.1, 0.05, 0.006, 0x5dd68a, { surface: 'glow', power: 1.8 })
  const can = loose(scene, [0.1, 1.2, 6.27], (k) => k.box(0, 0, 0, 0.07, 0.13, 0.07, 0xc9791f, { surface: 'metal' }))
  can.visible = false
  const drop = timed(5)
  effects.vending = {
    run: () => { drop.start(); can.visible = true },
    tick: (delta) => {
      const k = drop.step(delta)
      can.position.y = Math.max(0.25, 1.2 - (1 - k) ** 2 * 30)
      can.rotation.z = can.position.y > 0.26 ? (1 - k) * 12 : Math.PI / 2
      if (k === 0) can.visible = false
    },
  }

  // The aquarium.
  const tank = kit.at(-5.6, 0, 9.1, Math.PI)
  tank.box(0, 0, 0, 1.5, 0.78, 0.5, 0x3f2f22, { surface: 'satin' })
  tank.box(0, 0.78, 0, 1.54, 0.05, 0.54, 0x23262a, { surface: 'metal' })
  tank.box(0, 1.44, 0, 1.54, 0.1, 0.54, 0x23262a, { surface: 'metal' })
  for (const u of [-0.74, 0.74]) for (const v of [-0.24, 0.24]) tank.box(u, 0.83, v, 0.03, 0.61, 0.03, 0x23262a, { surface: 'metal' })
  tank.box(0, 1.428, 0, 1.3, 0.012, 0.3, 0x9fe6ff, { surface: 'glow', power: 1.4 })
  for (let i = 0; i < 70; i++) tank.box(-0.68 + rng() * 1.36, 0.83, -0.2 + rng() * 0.4, 0.07, 0.02 + rng() * 0.04, 0.07, 0x9a8a68, { jitter: 0.4, turn: rng() * 3 })
  for (let i = 0; i < 24; i++) tank.box((i % 3 === 0 ? -0.5 : 0.45) + rng() * 0.2, 0.85, -0.15 + rng() * 0.2, 0.025, 0.1 + rng() * 0.3, 0.025, 0x3f9a5a, { jitter: 0.4, roll: (rng() - 0.5) * 0.4 })
  const water = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.55, 0.46), new THREE.MeshBasicMaterial({ color: 0x2f7fa8, transparent: true, opacity: 0.16, depthWrite: false }))
  water.position.set(-5.6, 1.11, 9.1)
  water.userData.glass = true
  scene.add(water)
  const fish = Array.from({ length: 6 }, (_, i) => ({
    body: loose(scene, [-5.6, 1.1, 9.1], (k) => {
      const hue = [0xff8a3a, 0xf2d14a, 0x6ab8ff][i % 3]
      k.box(0, -0.025, 0, 0.1, 0.05, 0.028, hue, { surface: 'glow', power: 0.9 })
      k.box(-0.07, -0.035, 0, 0.04, 0.07, 0.012, hue, { surface: 'glow', power: 0.6 })
    }),
    phase: i * 1.7, pace: 0.35 + rng() * 0.3, height: 0.98 + rng() * 0.28, depth: -0.14 + i * 0.055,
  }))
  const feed = timed(7)
  effects.aquarium = {
    run: feed.start,
    tick: (delta, t) => {
      const hungry = THREE.MathUtils.smoothstep(feed.step(delta), 0, 0.3)
      for (const f of fish) {
        const a = t * f.pace + f.phase
        f.body.position.set(-5.6 + Math.sin(a) * (0.62 - hungry * 0.4), THREE.MathUtils.lerp(f.height + Math.sin(a * 2.3) * 0.04, 1.32, hungry), 9.1 + f.depth)
        f.body.rotation.y = Math.cos(a) > 0 ? 0 : Math.PI
      }
    },
  }

  // The office cat, asleep on the blanket.
  const cat = loose(scene, [-7.2, 0.53, 4.72], (k) => {
    k.box(0, 0, 0, 0.3, 0.16, 0.34, 0x2b2a2c, { jitter: 0.15 })
    k.box(0.02, 0.14, 0.02, 0.24, 0.05, 0.26, 0x333134, { jitter: 0.15 })
  })
  const head = loose(cat, [0.06, 0.08, -0.2], (k) => {
    k.box(0, 0, 0, 0.17, 0.14, 0.14, 0x2f2e30)
    for (const u of [-0.055, 0.055]) k.box(u, 0.13, 0, 0.045, 0.06, 0.03, 0x2b2a2c)
  })
  const eyes = loose(head, [0.087, 0.07, 0], (k) => { for (const v of [-0.035, 0.035]) k.box(0, 0, v, 0.006, 0.02, 0.028, 0xb6e34a, { surface: 'glow', power: 1.6 }) })
  const tail = loose(cat, [0.1, 0.02, 0.17], (k) => k.box(0, 0, 0.11, 0.055, 0.055, 0.24, 0x2b2a2c))
  const awake = timed(6)
  effects.cat = {
    run: awake.start,
    tick: (delta, t) => {
      const up = THREE.MathUtils.smoothstep(awake.step(delta), 0, 0.2)
      cat.scale.y = 1 + Math.sin(t * 1.6) * 0.03
      head.position.y = 0.02 + up * 0.13
      eyes.visible = up > 0.2
      tail.rotation.y = Math.sin(t * 6) * 0.6 * up - 0.5
    },
  }

  // ---- network closet ----
  // The switch, on a frame against the glass, facing into the room.
  const net = kit.at(1.68, 0, 7.7, Math.PI / 2)
  for (const u of [-0.62, 0.62]) net.box(u, 0, 0, 0.06, 2.15, 0.08, 0x23262a, { surface: 'metal' })
  for (const y of [0.04, 0.9, 2.12]) net.box(0, y, 0, 1.3, 0.04, 0.3, 0x2d3236, { surface: 'metal' })
  const unit = (y: number, h: number, color: number) => net.box(0, y, 0.03, 1.18, h, 0.24, color, { surface: 'metal' })
  unit(1.72, 0.14, 0x22262a)
  for (let i = 0; i < 24; i++) net.box(-0.5 + i * 0.0435, 1.765, 0.153, 0.03, 0.035, 0.006, 0x07090a)
  unit(1.36, 0.2, 0x1d3038)
  const blues = [0x245784, 0x7d6426, 0x565d64, 0x3f7a4a]
  for (let i = 0; i < 12; i++) {
    const u = -0.5 + i * 0.09
    const server = realMachines[i / 2]
    net.box(u, 1.42, 0.153, 0.05, 0.045, 0.006, 0x050708)
    leds.push({ position: net.point(u, 1.515, 0.158), turn: Math.PI / 2, w: server ? 0.04 : 0.018, h: server ? 0.022 : 0.01, rack: server?.name, kind: server ? 'fault' : 'port', color: 0x4fd185, phase: rng() * 100 })
    net.box(u, 1.2 - (i % 3) * 0.05, 0.19, 0.012, 0.24 + (i % 3) * 0.05, 0.012, blues[i % 4])
    net.box(u, 1.43, 0.172, 0.022, 0.022, 0.04, 0x9aa0a6)
  }
  realMachines.forEach((machine, i) =>
    panel(scene, 0.17, 0.05, screenMaterial(sign(machine.name, '#d8d5c6', '#14170f', 256, 76, 46), 0.75), net.point(-0.5 + i * 0.18, 1.33, 0.16), Math.PI / 2))
  unit(1.02, 0.1, 0x2a2e33)
  for (const u of [-0.45, 0.45]) net.box(u, 1.12, 0.02, 0.016, 0.22, 0.016, 0x0d0f11)
  for (let i = 0; i < 5; i++) leds.push({ position: net.point(-0.3 + i * 0.07, 1.07, 0.155), turn: Math.PI / 2, w: 0.016, h: 0.012, kind: 'activity', color: 0x6ab8ff, phase: rng() * 100 })
  unit(0.3, 0.34, 0x1f2428)
  for (let i = 0; i < 9; i++) net.box(0, 0.32 + i * 0.034, 0.153, 0.9, 0.012, 0.006, 0x0b0d0f)

  // Shelves of spares along the street wall.
  const shelves = kit.at(5.5, 0, F - 0.3, Math.PI)
  for (const u of [-1.2, 0, 1.2]) shelves.box(u, 0, 0, 0.05, 1.9, 0.45, 0x8b9197, { surface: 'metal' })
  for (const y of [0.15, 0.75, 1.35, 1.88]) {
    shelves.box(0, y, 0, 2.45, 0.03, 0.46, 0x50565c, { surface: 'metal' })
    if (y > 1.8) continue
    for (let u = -1.05; u < 1.05; u += 0.33) {
      if (rng() < 0.2) continue
      const h = 0.14 + rng() * 0.3
      shelves.box(u, y + 0.03, 0, 0.27, h, 0.34, [0x8a6a45, 0x32506b, 0x50524c, 0x6a3b32][Math.floor(rng() * 4)], { jitter: 0.15, turn: (rng() - 0.5) * 0.2 })
      shelves.box(u, y + 0.03 + h * 0.4, 0.175, 0.12, 0.05, 0.006, 0xc9c5b8)
    }
  }
  // Cable drums and a step ladder.
  for (const [x, z, color] of [[6.9, 6.3, 0x2f6fb0], [7.35, 6.85, 0xb08a2a]] as const) {
    kit.box(x, 0, z, 0.46, 0.05, 0.46, 0x6b4a33)
    kit.box(x, 0.05, z, 0.3, 0.26, 0.3, color, { surface: 'satin' })
    kit.box(x, 0.31, z, 0.46, 0.05, 0.46, 0x6b4a33)
  }
  const ladder = kit.at(4.6, 0, 8.3, 0.5)
  for (const u of [-0.24, 0.24]) {
    ladder.box(u, 0, -0.18, 0.04, 1.22, 0.04, 0xc9a45a, { surface: 'metal', tilt: 0.28 })
    ladder.box(u, 0, 0.18, 0.04, 1.22, 0.04, 0xc9a45a, { surface: 'metal', tilt: -0.28 })
  }
  for (let i = 1; i < 5; i++) ladder.box(0, i * 0.25, 0.32 - i * 0.065, 0.48, 0.03, 0.1, 0x8b9197, { surface: 'metal' })

  // The lighting panel by the door.
  const box = kit.at(1.95, 0, 5.62)
  box.box(0, 1.14, 0, 0.44, 0.62, 0.09, 0x8d9290, { surface: 'satin' })
  for (let i = 0; i < 8; i++) box.box(-0.11 + (i % 2) * 0.22, 1.22 + Math.floor(i / 2) * 0.11, 0.052, 0.09, 0.06, 0.02, 0x23262a, { surface: 'satin' })
  box.box(0, 1.69, 0.05, 0.04, 0.03, 0.006, 0xffb765, { surface: 'glow', power: 2 })

  // Signs over the two doors.
  panel(scene, 0.9, 0.2, screenMaterial(sign('RECEPTION', '#1c2226', '#c9d1c6', 512, 112, 56), 0.7), new THREE.Vector3(-2, 2.66, FLOOR.wing + 0.02))
  panel(scene, 0.9, 0.2, screenMaterial(sign('NETWORK', '#1c2226', '#c9d1c6', 512, 112, 56), 0.7), new THREE.Vector3(3.1, 2.66, FLOOR.wing + 0.02))
  for (const x of [-2, 3.1]) kit.box(x, 2.54, FLOOR.wing - 0.02, 1.62, 0.26, 0.05, 0x23282b, { surface: 'metal' })

  return { effects, leds }
}

/** The screen on the reception desk. */
function visitors() {
  const canvas = document.createElement('canvas')
  canvas.width = 352
  canvas.height = 216
  const g = canvas.getContext('2d')!
  g.fillStyle = '#10181a'
  g.fillRect(0, 0, 352, 216)
  g.fillStyle = '#d5ded6'
  g.font = "600 30px 'Source Sans 3 Variable', sans-serif"
  g.textAlign = 'center'
  g.fillText('Visitors', 176, 80)
  g.fillStyle = '#7f9187'
  g.font = "20px 'Source Sans 3 Variable', sans-serif"
  g.fillText('The office is closed.', 176, 126)
  g.fillText('On call: you.', 176, 156)
  return canvas
}
