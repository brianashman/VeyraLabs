import * as THREE from 'three'
import { Kit, panel, random } from './kit'
import { clockFace, codeScreen, logScreen, monitorScreen, painted, screenMaterial, sign, whiteboard } from './textures'
import { foliage } from './parts'
import { FLOOR } from './floor'
import type { Walls } from './room'
import type { Variation } from './variants'
import { eggs } from './eggs'
import { powerButtons } from './power'

/** The office half: desks, the on-call engineer's things, a coffee corner and somewhere to sleep. */
export function buildOffice(scene: THREE.Scene, kit: Kit, walls: Walls, healthy: (name: string) => boolean, vary: Variation) {
  const rng = random(53)
  const steam: THREE.Vector3[] = []
  const monitor = monitorScreen(healthy)
  const logs = [logScreen('journalctl -f', 2), logScreen('access.log', 9)]
  const code = codeScreen(4)

  /** A screen on a stand. The place and turn are the desk's, so the picture faces whoever sits there. */
  const display = (desk: Kit, turn: number, x: number, z: number, yaw: number, texture: THREE.Texture, w = 0.78, h = 0.46) => {
    const stand = desk.at(x, 0.77, z, yaw)
    stand.box(0, 0, 0, 0.24, 0.018, 0.17, 0x1a1d20, { surface: 'metal' })
    stand.box(0, 0.018, -0.03, 0.05, 0.19, 0.035, 0x1a1d20, { surface: 'metal' })
    stand.box(0, 0.12, 0, w + 0.035, h + 0.035, 0.032, 0x121416, { surface: 'satin' })
    panel(scene, w, h, screenMaterial(texture), stand.point(0, 0.138 + h / 2, 0.019), turn + yaw)
    // The stand's back and vents.
    stand.box(0, 0.2, -0.03, 0.3, 0.2, 0.03, 0x1b1e22, { surface: 'satin' })
  }

  const keyboard = (desk: Kit, x: number, z: number) => {
    desk.box(x, 0.77, z, 0.5, 0.022, 0.18, 0x23262a, { surface: 'satin' })
    for (let row = 0; row < 5; row++)
      for (let key = 0; key < 14; key++) desk.box(x - 0.222 + key * 0.034, 0.792, z - 0.067 + row * 0.033, 0.027, 0.012, 0.026, 0x3c4147, { jitter: 0.2 })
    desk.box(x + 0.37, 0.77, z + 0.01, 0.07, 0.032, 0.11, 0x2a2e33, { surface: 'satin' })
  }

  const mug = (at: Kit, x: number, y: number, z: number, color: number, hot = false) => {
    at.box(x, y, z, 0.085, 0.1, 0.085, color, { surface: 'satin' })
    at.box(x, y + 0.092, z, 0.062, 0.01, 0.062, 0x2b170c, { surface: 'satin' })
    at.box(x + 0.058, y + 0.025, z, 0.02, 0.055, 0.025, color, { surface: 'satin' })
    if (hot) steam.push(at.point(x, y + 0.13, z))
  }

  const papers = (at: Kit, x: number, y: number, z: number, count: number) => {
    for (let i = 0; i < count; i++) at.box(x + (rng() - 0.5) * 0.05, y + i * 0.004, z + (rng() - 0.5) * 0.05, 0.21, 0.004, 0.29, 0xb9b8ae, { turn: (rng() - 0.5) * 0.5, jitter: 0.1 })
  }

  const desk = (x: number, z: number, turn: number) => {
    const d = kit.at(x, 0, z, turn)
    for (let i = 0; i < 6; i++) d.box(0, 0.72, -0.4 + i * 0.16, 2.0, 0.05, 0.156, 0x80603f, { surface: 'satin', jitter: 0.14 })
    for (const lx of [-0.92, 0.92]) {
      d.box(lx, 0, -0.3, 0.07, 0.72, 0.07, 0x23262a, { surface: 'metal' })
      d.box(lx, 0, 0.3, 0.07, 0.72, 0.07, 0x23262a, { surface: 'metal' })
      d.box(lx, 0, 0, 0.09, 0.04, 0.82, 0x23262a, { surface: 'metal' })
    }
    d.box(0, 0.42, -0.36, 1.8, 0.24, 0.025, 0x23262a, { surface: 'metal' })
    // Computer underneath, with its cables.
    d.box(0.68, 0.04, -0.14, 0.22, 0.46, 0.48, 0x1c1f23, { surface: 'satin' })
    for (let i = 0; i < 6; i++) d.box(0.68, 0.09 + i * 0.035, 0.103, 0.15, 0.012, 0.006, 0x0b0d0f)
    d.box(0.61, 0.43, 0.104, 0.018, 0.018, 0.008, 0x57b7ff, { surface: 'glow', power: 2 })
    for (let i = 0; i < 9; i++) d.box(0.55 - i * 0.075, 0.03 + Math.sin(i * 0.8) * 0.012, -0.3 + Math.sin(i * 1.7) * 0.06, 0.09, 0.022, 0.022, 0x101214)
    d.box(-0.02, 0.05, -0.33, 0.022, 0.68, 0.022, 0x101214)
    return d
  }

  const chair = (x: number, z: number, turn: number, color = 0x2b3234, jacket = false) => {
    const place = kit.at(x, 0, z, turn)
  const seat = (c: Kit) => {
    for (let i = 0; i < 5; i++) {
      const leg = c.at(0, 0, 0, (i / 5) * Math.PI * 2)
      leg.box(0, 0.05, 0.17, 0.055, 0.04, 0.34, 0x1b1e21, { surface: 'metal' })
      leg.box(0, 0, 0.33, 0.06, 0.055, 0.06, 0x0d0f11)
    }
    c.box(0, 0.08, 0, 0.06, 0.36, 0.06, 0x8a9096, { surface: 'metal' })
    c.box(0, 0.44, 0, 0.52, 0.09, 0.5, color, { jitter: 0.06 })
    c.box(0, 0.5, 0.25, 0.08, 0.32, 0.05, 0x1b1e21, { surface: 'metal' })
    c.box(0, 0.68, 0.29, 0.48, 0.58, 0.08, color)
    for (const side of [-0.29, 0.29]) {
      c.box(side, 0.5, 0.05, 0.04, 0.17, 0.05, 0x1b1e21, { surface: 'metal' })
      c.box(side, 0.67, 0.02, 0.075, 0.035, 0.3, 0x15181a, { surface: 'satin' })
    }
    if (jacket) {
      c.box(0, 0.86, 0.3, 0.56, 0.42, 0.13, 0x5b3f2c, { jitter: 0.08 })
      c.box(-0.31, 0.6, 0.29, 0.09, 0.5, 0.11, 0x533a29)
      c.box(0.31, 0.66, 0.29, 0.09, 0.45, 0.11, 0x533a29)
      c.box(0, 1.25, 0.29, 0.3, 0.07, 0.15, 0x4c3525)
    }
  }
    if (place.uses) place.uses.add(place, 'Chair', 'Give it a spin', [0, 0.68, 0.05, 0.62, 1.1, 0.62], { motion: { spin: true }, parts: seat })
    else seat(place)
  }

  /** A desk lamp, on. */
  const lamp = (at: Kit, x: number, z: number, on: boolean) => {
    at.box(x, 0.77, z, 0.16, 0.025, 0.16, 0x1f3a30, { surface: 'metal' })
    at.box(x, 0.79, z, 0.028, 0.34, 0.028, 0x1f3a30, { surface: 'metal', roll: 0.22 })
    at.box(x - 0.01, 1.1, z + 0.02, 0.025, 0.028, 0.22, 0x1f3a30, { surface: 'metal' })
    at.box(x - 0.03, 1.08, z + 0.14, 0.2, 0.09, 0.16, 0x254a3c, { surface: 'metal' })
    at.box(x - 0.03, 1.07, z + 0.14, 0.15, 0.012, 0.11, on ? 0xffd9a0 : 0x444444, { surface: on ? 'glow' : 'matte', power: on ? 1.3 : 1 })
    return at.point(x - 0.03, 1.06, z + 0.14)
  }

  // The on-call desk, by the back windows.
  const main = desk(-4.7, -3.75, 0)
  display(main, 0, -0.45, -0.18, 0.22, monitor.texture, 0.8, 0.47)
  display(main, 0, 0.42, -0.19, -0.2, logs[0].texture)
  keyboard(main, -0.08, 0.17)
  const lampAt = lamp(main, -0.86, -0.2, true)
  mug(main, 0.68, 0.77, 0.14, 0x9c3f2c, true)
  papers(main, -0.66, 0.77, 0.16, 5)
  for (let i = 0; i < 4; i++) main.box(0.83 + (i % 2) * 0.01, 0.77 + i * 0.045, -0.2, 0.16, 0.043, 0.22, [0x32506b, 0x6a3b32, 0x43604a, 0x8a7a52][i], { turn: (rng() - 0.5) * 0.3 })
  // Headphones left on the desk.
  main.box(0.52, 0.775, 0.22, 0.09, 0.05, 0.1, 0x15171a, { surface: 'satin' })
  main.box(0.66, 0.775, 0.3, 0.09, 0.05, 0.1, 0x15171a, { surface: 'satin' })
  main.box(0.59, 0.79, 0.26, 0.2, 0.02, 0.025, 0x2b2f34, { surface: 'metal', turn: -0.52 })
  chair(-3.95, -2.55, 0.95, 0x2b3234, true)

  if (!vary.secondDesk()) {
    // A second desk, its owner long gone home.
    const second = desk(-2.3, -3.75, 0)
    display(second, 0, 0, -0.2, 0, code.texture, 0.9, 0.5)
    keyboard(second, 0, 0.16)
    lamp(second, 0.8, -0.18, false)
    mug(second, -0.6, 0.77, 0.1, 0x3b6478)
    second.box(-0.82, 0.77, -0.18, 0.15, 0.14, 0.15, 0x8c5a3c)
    for (let i = 0; i < 14; i++) second.box(-0.82 + (rng() - 0.5) * 0.14, 0.9 + rng() * 0.1, -0.18 + (rng() - 0.5) * 0.14, 0.06, 0.05, 0.06, 0x3f7a4a, { jitter: 0.4, turn: rng() * 3 })
    // Its desk phone.
    second.box(0.55, 0.77, 0.14, 0.2, 0.05, 0.22, 0x23262a, { surface: 'satin' })
    second.box(0.58, 0.82, 0.14, 0.09, 0.006, 0.12, 0x6b7378, { surface: 'metal' })
    chair(-2.3, -2.95, -0.15)
  }

  if (!vary.thirdDesk()) {
    // A third desk turned to face the server room.
    const third = desk(-4.3, 0.35, -Math.PI / 2)
    display(third, -Math.PI / 2, -0.4, -0.18, 0.2, logs[1].texture)
    display(third, -Math.PI / 2, 0.45, -0.18, -0.2, monitor.texture)
    keyboard(third, 0, 0.16)
    mug(third, -0.72, 0.77, 0.14, 0xc9c5b8)
    papers(third, 0.7, 0.77, 0.14, 8)
    chair(-5.2, 0.45, -Math.PI / 2 - 0.25, 0x33302b)
    // Rug under it.
    for (let ix = 0; ix < 17; ix++) for (let iz = 0; iz < 19; iz++) {
      const edge = ix === 0 || iz === 0 || ix === 16 || iz === 18, inner = ix === 2 || iz === 2 || ix === 14 || iz === 16
      kit.box(-6.0 + ix * 0.16, 0, -1.1 + iz * 0.16, 0.158, 0.012, 0.158, edge ? 0x5e4a38 : inner ? 0x78654a : 0x2f4540, { jitter: 0.12 })
    }
  }

  // Waste bin with crumpled paper.
  for (const [dx, dz, w, d] of [[0, 0.13, 0.28, 0.02], [0, -0.13, 0.28, 0.02], [0.13, 0, 0.02, 0.28], [-0.13, 0, 0.02, 0.28]]) kit.box(-3.55 + dx, 0, -3.1 + dz, w, 0.34, d, 0x2d3236, { surface: 'metal' })
  for (let i = 0; i < 7; i++) kit.box(-3.55 + (rng() - 0.5) * 0.18, 0.16 + rng() * 0.13, -3.1 + (rng() - 0.5) * 0.18, 0.09, 0.08, 0.09, 0xb9b8ae, { turn: rng() * 3, tilt: rng() * 3 })

  // Coffee corner on the left wall.
  const bar = kit.at(-FLOOR.x + 0.42, 0, -0.3, Math.PI / 2)
  bar.box(0, 0, 0, 1.9, 0.86, 0.6, 0x2c3a34, { surface: 'satin' })
  bar.box(0, 0.86, 0.02, 2.0, 0.06, 0.68, 0x8d8577, { surface: 'satin', jitter: 0.03 })
  for (const u of [-0.48, 0.48]) {
    const door = (leaf: Kit) => {
      leaf.box(u, 0.08, 0.31, 0.9, 0.72, 0.02, 0x354740, { surface: 'satin' })
      leaf.box(u - Math.sign(u) * 0.34, 0.55, 0.33, 0.03, 0.18, 0.025, 0xa7a49a, { surface: 'metal' })
    }
    bar.box(u, 0.1, 0.3, 0.86, 0.68, 0.002, 0x0e1210)
    for (let i = 0; i < 6; i++) bar.box(u - 0.32 + i * 0.13, 0.12, 0.303, 0.1, 0.1 + (i % 3) * 0.05, 0.002, [0xc9c5b8, 0x3b6478, 0x6c5a45][i % 3])
    if (bar.uses) bar.uses.add(bar, 'Cupboard', 'Open it', [u, 0.44, 0.32, 0.9, 0.72, 0.08], { motion: { swing: [u + Math.sign(u) * 0.45, 0.31, Math.sign(u) * 1.8] }, parts: door, sound: 'bin' })
    else door(bar)
  }
  // Coffee machine, on and waiting.
  bar.box(-0.55, 0.92, -0.08, 0.4, 0.46, 0.34, 0x17191c, { surface: 'satin' })
  bar.box(-0.55, 1.14, 0.1, 0.34, 0.16, 0.05, 0x9aa0a4, { surface: 'metal' })
  bar.box(-0.55, 1.06, 0.12, 0.08, 0.07, 0.07, 0x6d7378, { surface: 'metal' })
  bar.box(-0.55, 0.92, 0.12, 0.26, 0.02, 0.14, 0x6d7378, { surface: 'metal' })
  bar.box(-0.45, 1.2, 0.128, 0.03, 0.03, 0.008, 0xff5b3a, { surface: 'glow', power: 3 })
  bar.box(-0.55, 1.38, -0.08, 0.3, 0.1, 0.26, 0x3a2416, { surface: 'satin' })
  mug(bar, -0.55, 0.94, 0.11, 0xc9c5b8, true)
  mug(bar, 0.05, 0.92, 0.05, 0x3f6b4f)
  mug(bar, 0.2, 0.92, -0.08, 0x9c3f2c)
  // Kettle, jars and a fruit bowl.
  bar.box(0.55, 0.92, -0.04, 0.2, 0.24, 0.2, 0x8f969b, { surface: 'metal' })
  bar.box(0.55, 1.16, -0.04, 0.1, 0.05, 0.1, 0x23262a)
  bar.box(0.68, 1.02, -0.04, 0.07, 0.04, 0.04, 0x8f969b, { surface: 'metal' })
  for (const u of [-0.14, 0.02]) {
    bar.box(u, 0.92, -0.2, 0.13, 0.2, 0.13, 0x6c5a45, { surface: 'satin' })
    bar.box(u, 1.12, -0.2, 0.14, 0.035, 0.14, 0x2a241d)
  }
  bar.box(0.82, 0.92, 0.1, 0.26, 0.06, 0.26, 0x6b4a33)
  for (const [u, v, c] of [[0.77, 0.06, 0xc9791f], [0.88, 0.1, 0x9b2f23], [0.81, 0.16, 0x8fa13a]]) bar.box(u, 0.98, v, 0.09, 0.08, 0.09, c, { surface: 'satin', turn: rng() })
  // Shelf of cups above.
  const shelf = new Kit()
  shelf.box(-FLOOR.x + 0.14, 1.72, -0.3, 0.22, 0.04, 1.6, 0x80603f)
  for (let i = 0; i < 9; i++) mug(shelf.at(-FLOOR.x + 0.14, 0, -0.95 + i * 0.165), 0, 1.76, 0, [0xc9c5b8, 0x3b6478, 0x9c3f2c, 0x3f6b4f][i % 4])
  shelf.build(walls.left)

  if (!vary.corner()) {
    // Bookshelf in the corner.
    const books = kit.at(-FLOOR.x + 0.26, 0, -4.6, Math.PI / 2)
    for (const u of [-0.72, 0.72]) books.box(u, 0, 0, 0.05, 2.15, 0.4, 0x5d452f)
    books.box(0, 0, -0.19, 1.44, 2.15, 0.025, 0x3f2f22)
    for (let level = 0; level < 5; level++) {
      const y = 0.05 + level * 0.43
      books.box(0, y - 0.05, 0, 1.44, 0.05, 0.4, 0x5d452f)
      let u = -0.66
      while (u < 0.6) {
        if (rng() < 0.08) { u += 0.16; continue }
        const w = 0.035 + rng() * 0.05, h = 0.23 + rng() * 0.11
        books.box(u + w / 2, y, 0.02, w, h, 0.27, [0x6a3b32, 0x32506b, 0x43604a, 0x8a7a52, 0x4a4458, 0x9b9689][Math.floor(rng() * 6)], { jitter: 0.2 })
        books.box(u + w / 2, y + h * 0.7, 0.157, w * 0.8, 0.02, 0.005, 0xc2b280)
        u += w + 0.004
      }
    }
    books.box(0, 2.15, 0, 1.5, 0.05, 0.42, 0x5d452f)
    // A plant trailing from the top.
    books.box(0.4, 2.2, 0, 0.22, 0.2, 0.22, 0x8c5a3c)
    for (let i = 0; i < 46; i++) {
      const fall = rng()
      books.box(0.4 + (rng() - 0.5) * 0.42, 2.38 - fall * fall * 0.75, 0.05 + rng() * 0.18, 0.07, 0.05, 0.07, 0x44804f, { jitter: 0.45, turn: rng() * 3 })
    }
  }

  /** A tall floor plant. */
  const plant = (x: number, z: number, height: number) => {
    const p = kit.at(x, 0, z)
    p.box(0, 0, 0, 0.46, 0.42, 0.46, 0x8c5a3c)
    p.box(0, 0.42, 0, 0.52, 0.06, 0.52, 0x7a4d33)
    p.box(0, 0.47, 0, 0.4, 0.02, 0.4, 0x2a1d14)
    p.box(0, 0.45, 0, 0.06, height * 0.55, 0.06, 0x4c3a25)
    foliage(p, rng, height)
  }
  plant(0.8, -4.85, 2.0)
  plant(-7.45, -5.0 + 8.25, 1.5)

  // Sofa with a blanket, where the last shift slept.
  const sofa = kit.at(-7.25, 0, 4.25, Math.PI / 2)
  for (const u of [-0.85, 0.85]) for (const v of [-0.3, 0.3]) sofa.box(u, 0, v, 0.07, 0.12, 0.07, 0x2b1f16)
  sofa.box(0, 0.12, 0, 1.95, 0.22, 0.82, vary.company.fabric)
  for (const u of [-0.47, 0.47]) sofa.box(u, 0.34, 0.07, 0.9, 0.15, 0.66, vary.company.fabric, { jitter: 0.07 })
  for (const u of [-0.47, 0.47]) sofa.box(u, 0.45, -0.3, 0.9, 0.5, 0.2, vary.company.fabric, { tilt: -0.12, jitter: 0.07 })
  for (const u of [-1.06, 1.06]) sofa.box(u, 0.12, 0, 0.2, 0.55, 0.86, vary.company.fabric)
  sofa.box(0.68, 0.49, 0, 0.36, 0.14, 0.42, 0xb0895a, { roll: 0.2, turn: 0.3 })
  for (let i = 0; i < 9; i++) for (let j = 0; j < 6; j++) {
    const u = -0.78 + i * 0.085, v = -0.14 + j * 0.095
    sofa.box(u, 0.485 + Math.sin(i * 1.3 + j) * 0.018, v, 0.09, 0.045, 0.1, (i + j) % 4 === 0 ? 0xb4a68a : vary.company.fabric2, { jitter: 0.12 })
  }
  for (let j = 0; j < 5; j++) sofa.box(-0.7 + j * 0.09, 0.22, 0.43, 0.085, 0.3 - j * 0.015, 0.03, vary.company.fabric2, { jitter: 0.12 })

  // Low table with a late dinner.
  const table = kit.at(-5.75, 0, 4.25)
  table.box(0, 0.36, 0, 0.75, 0.05, 1.15, 0x6b4a33, { surface: 'satin' })
  for (const u of [-0.32, 0.32]) for (const v of [-0.5, 0.5]) table.box(u, 0, v, 0.05, 0.36, 0.05, 0x23262a, { surface: 'metal' })
  table.box(0.02, 0.41, -0.22, 0.46, 0.04, 0.46, 0xa8875c, { turn: 0.25 })
  table.box(0.02, 0.45, -0.22, 0.4, 0.008, 0.4, 0x8d6f49, { turn: 0.25 })
  table.box(0.18, 0.41, 0.24, 0.07, 0.14, 0.07, 0x9c3f2c, { surface: 'metal' })
  table.box(0.04, 0.41, 0.36, 0.07, 0.14, 0.07, 0x2f5c8a, { surface: 'metal' })
  table.box(-0.18, 0.41, 0.2, 0.2, 0.012, 0.26, 0x1b1e22, { surface: 'satin', turn: -0.4 })

  // Floor lamp over the sofa.
  const floorLamp = new THREE.Vector3(-7.45, 1.62, 5.05)
  kit.box(floorLamp.x, 0, floorLamp.z, 0.34, 0.04, 0.34, 0x1d2023, { surface: 'metal' })
  kit.box(floorLamp.x, 0.04, floorLamp.z, 0.035, 1.55, 0.035, 0x1d2023, { surface: 'metal' })
  for (const [dx, dz, w, d] of [[0, 0.17, 0.36, 0.02], [0, -0.17, 0.36, 0.02], [0.17, 0, 0.02, 0.32], [-0.17, 0, 0.02, 0.32]]) kit.box(floorLamp.x + dx, 1.5, floorLamp.z + dz, w, 0.3, d, 0xd9a566, { surface: 'glow', power: 0.85 })

  // Meeting table with a laptop and a sketch on paper.
  const meet = kit.at(-1.45, 0, 2.55)
  for (let i = -5; i <= 5; i++) {
    const w = 2 * Math.sqrt(Math.max(0, 0.9 * 0.9 - (i * 0.15) ** 2))
    meet.box(0, 0.72, i * 0.15, w, 0.05, 0.149, 0x80603f, { surface: 'satin', jitter: 0.1 })
  }
  meet.box(0, 0, 0, 0.12, 0.72, 0.12, 0x23262a, { surface: 'metal' })
  meet.box(0, 0, 0, 0.8, 0.04, 0.1, 0x23262a, { surface: 'metal' })
  meet.box(0, 0, 0, 0.1, 0.04, 0.8, 0x23262a, { surface: 'metal' })
  meet.box(-0.2, 0.77, 0.1, 0.42, 0.018, 0.3, 0x6d7378, { surface: 'metal' })
  meet.box(-0.2, 0.788, -0.05, 0.42, 0.27, 0.014, 0x6d7378, { surface: 'metal', tilt: -0.25 })
  panel(scene, 0.38, 0.23, screenMaterial(logs[1].texture, 0.9), meet.point(-0.2, 0.923, -0.0408), 0, -0.25)
  for (let row = 0; row < 4; row++) for (let key = 0; key < 12; key++) meet.box(-0.36 + key * 0.029, 0.788, 0.03 + row * 0.033, 0.023, 0.004, 0.025, 0x23262a)
  meet.box(-0.2, 0.788, 0.2, 0.13, 0.002, 0.07, 0x565c61, { surface: 'metal' })
  papers(meet, 0.32, 0.77, -0.15, 4)
  mug(meet, 0.42, 0.77, 0.3, 0x3b6478)
  chair(-1.45, 3.65, 0.3, 0x33302b)
  chair(-2.55, 2.45, -Math.PI / 2 + 0.3, 0x33302b)

  // Printer and boxes of spares by the partition.
  const printer = kit.at(0.65, 0, 4.6, -Math.PI / 2)
  printer.box(0, 0, 0, 0.8, 0.6, 0.55, 0x2d3236, { surface: 'satin' })
  printer.box(0, 0.6, 0, 0.66, 0.3, 0.5, 0xa9aba4, { surface: 'satin' })
  printer.box(0, 0.9, -0.04, 0.62, 0.05, 0.42, 0x3a3f44, { surface: 'satin' })
  printer.box(0, 0.72, 0.29, 0.42, 0.012, 0.18, 0xd5d3c8)
  printer.box(0.22, 0.86, 0.253, 0.12, 0.04, 0.008, 0x6fbf8a, { surface: 'glow', power: 1.6 })

  const carton = (x: number, y: number, z: number, w: number, h: number, d: number, turn: number) => {
    const c = kit.at(x, y, z, turn)
    c.box(0, 0, 0, w, h, d, 0x8a6a45, { jitter: 0.1 })
    c.box(0, h, 0, w * 0.22, 0.004, d + 0.004, 0xb49a6c, { surface: 'satin' })
    c.box(w * 0.18, h * 0.35, d / 2 + 0.003, w * 0.34, h * 0.3, 0.004, 0xc9c5b8)
  }
  carton(0.75, 0, 0.4 - 1.9, 0.55, 0.42, 0.5, 0.15)
  carton(0.73, 0.42, -1.48, 0.42, 0.3, 0.38, -0.25)
  carton(0.7, 0, -0.85, 0.36, 0.26, 0.42, 0.5)

  // Water cooler.
  const cooler = kit.at(0.85, 0, -2.75, -Math.PI / 2)
  cooler.box(0, 0, 0, 0.36, 0.95, 0.34, 0xbfc1ba, { surface: 'satin' })
  cooler.box(0, 0.95, 0, 0.26, 0.42, 0.26, 0x5f93b5, { surface: 'metal' })
  cooler.box(0, 1.37, 0, 0.14, 0.05, 0.14, 0x3d6f8f, { surface: 'satin' })
  cooler.box(-0.06, 0.75, 0.185, 0.04, 0.05, 0.035, 0x2f6fb0)
  cooler.box(0.06, 0.75, 0.185, 0.04, 0.05, 0.035, 0xb04a34)

  // Coat stand, coat, and an umbrella that is still dripping.
  const coat = kit.at(-3.5, 0, 4.95)
  coat.box(0, 0, 0, 0.5, 0.05, 0.07, 0x3a2b1f)
  coat.box(0, 0, 0, 0.07, 0.05, 0.5, 0x3a2b1f)
  coat.box(0, 0.05, 0, 0.055, 1.75, 0.055, 0x4a3727)
  for (const t of [0, 1.57, 3.14, 4.71]) coat.at(0, 0, 0, t).box(0, 1.72, 0.09, 0.035, 0.035, 0.18, 0x4a3727)
  // A raincoat on the front hook: collar, shoulders, a body that widens to the hem, and two sleeves hanging.
  coat.box(0, 1.66, 0.12, 0.14, 0.08, 0.1, 0x4c4a30)
  coat.box(0, 1.56, 0.13, 0.34, 0.11, 0.13, 0x5d5a3a)
  for (let i = 0; i < 8; i++) coat.box(0, 1.47 - i * 0.09, 0.13 + (i % 2) * 0.006, 0.36 + i * 0.016, 0.092, 0.12 + i * 0.005, 0x5d5a3a, { jitter: 0.05 })
  coat.box(0, 0.86, 0.204, 0.012, 0.68, 0.006, 0x3d3b26)
  for (let i = 0; i < 4; i++) coat.box(0.035, 0.98 + i * 0.15, 0.205, 0.022, 0.022, 0.008, 0x2a2820)
  for (const side of [-1, 1]) {
    coat.box(side * 0.215, 1.02, 0.13, 0.085, 0.6, 0.095, 0x555235, { roll: side * 0.1 })
    coat.box(side * 0.247, 0.96, 0.13, 0.09, 0.07, 0.1, 0x46442c, { roll: side * 0.1 })
  }
  coat.box(0.3, 0.1, -0.12, 0.08, 0.72, 0.08, 0x1d2a3a, { roll: -0.25 })
  coat.box(0.39, 0.8, -0.12, 0.035, 0.2, 0.035, 0x8a6a45, { roll: -0.25 })
  kit.box(-3.12, 0.001, 4.8, 0.46, 0.004, 0.34, 0x20303a, { surface: 'metal' })

  // On the back wall: the whiteboard, the clock, notes and an exit sign.
  const wallZ = FLOOR.back + 0.005
  const board = new Kit()
  board.box(-3.2, 1.02, wallZ + 0.02, 2.64, 1.5, 0.04, 0x8b9094, { surface: 'metal' })
  board.box(-3.2, 0.99, wallZ + 0.08, 1.5, 0.035, 0.1, 0x8b9094, { surface: 'metal' })
  for (const [i, c] of [0x9c3f2c, 0x2f5c8a, 0x31513a].entries()) board.box(-3.6 + i * 0.2, 1.025, wallZ + 0.09, 0.13, 0.028, 0.028, c)
  for (let i = 0; i < 7; i++) board.box(-2.5 + (i % 4) * 0.16 + rng() * 0.02, 2.3 - Math.floor(i / 4) * 0.17, wallZ + 0.05, 0.13, 0.13, 0.006, [0xd9b94a, 0xd9b94a, 0x9cc47a, 0xd98f5a][i % 4], { roll: (rng() - 0.5) * 0.3 })
  board.build(walls.back)
  let boardPage = 0
  const tips = whiteboard(() => boardPage)
  const nextTip = () => { boardPage++; tips.paint() }
  const boardMaterial = new THREE.MeshStandardMaterial({ map: tips.texture, roughness: 0.45 })
  panel(walls.back, 2.52, 1.38, boardMaterial, new THREE.Vector3(-3.2, 1.77, wallZ + 0.043))
  let secondsLeft = 0
  const clock = clockFace(() => secondsLeft > 0)
  /** Shows the second hand for a while. */
  const watchClock = () => {
    const tick = () => { clock.paint(); if (secondsLeft-- > 0) setTimeout(tick, 1000) }
    const running = secondsLeft > 0
    secondsLeft = 20
    if (!running) tick()
  }
  panel(walls.back, 0.46, 0.46, new THREE.MeshStandardMaterial({ map: clock.texture, roughness: 0.6, transparent: true }), new THREE.Vector3(-3.2, 2.9, wallZ + 0.03))

  // On the left wall: a cork board of rotas, and the way out.
  const cork = new Kit()
  const wallX = -FLOOR.x + 0.005
  cork.box(wallX + 0.015, 1.3, -0.3 + 0.75 + 0.1, 0.03, 0.34, 0.02, 0x6b4a33)
  cork.box(wallX + 0.02, 2.05, -0.3, 0.035, 0.66, 1.3, 0x9b7448, { jitter: 0.05 })
  for (let i = 0; i < 9; i++) cork.box(wallX + 0.042, 2.12 + Math.floor(i / 3) * 0.19 + rng() * 0.02, -0.78 + (i % 3) * 0.44 + rng() * 0.05, 0.006, 0.15, 0.2, i % 4 === 0 ? 0xd9b94a : 0xc9c7bc, { tilt: (rng() - 0.5) * 0.2 })
  cork.build(walls.left)
  const exit = painted(256, 96, (g, w, h) => {
    g.fillStyle = '#1f7a46'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#e8f5ec'
    g.font = "700 52px 'Source Sans 3 Variable', sans-serif"
    g.textAlign = 'center'
    g.fillText('EXIT →', w / 2, 66)
  }).texture
  panel(walls.left, 0.56, 0.21, screenMaterial(exit, 1.1), new THREE.Vector3(wallX + 0.02, 2.3, 4.3), Math.PI / 2)
  panel(walls.back, 1.1, 0.27, new THREE.MeshStandardMaterial({ map: sign(`${vary.company.name} · NETWORK OPERATIONS`, ...vary.company.sign, 512, 128, 34), roughness: 0.7 }), new THREE.Vector3(-0.55, 3.02, wallZ + 0.02))

  eggs(scene, kit)
  powerButtons(scene, kit)

  return { lampAt, floorLamp, steam, monitor, logs, clock, nextTip, watchClock }
}
