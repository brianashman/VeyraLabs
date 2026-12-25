import * as THREE from 'three'
import { bundle, run } from '../places/lead'
import { behind } from '../places/wired'
import * as P from './parts'
import { battery, cableTray, cooling, rackRow, rackType } from './racktypes'
import type { Kit } from './kit'
import { realMachines } from './rackList'

/**
 * Handmade rooms. A template draws into a floor of `w` by `depth` metres centred on the origin: the back wall is at
 * -depth/2, the left wall at -w/2, and the way in is the middle of the front edge. Every one of them makes its own
 * choices from the seeded `rng`, so the same template is rarely the same room twice.
 *
 * To add a room, add one entry here. Nothing else needs to change.
 */
export type RoomKind = 'servers' | 'work' | 'welcome' | 'meet' | 'rest' | 'support'

export type RoomTemplate = {
  id: string
  name: string
  kind: RoomKind
  w: number
  depth: number
  /** 'tile' raised floor for machine rooms; otherwise the floor the look chooses. */
  floor?: 'tile' | 'concrete' | 'carpet'
  build: (d: P.Draw, at: Kit) => void
  /** For rows of tall things: look along the gap at this depth, not in from the front. */
  aisle?: number
}

const tau = Math.PI * 2

/** A tag on a rack that is one of the real servers: its terminal opens from here. */
function service(d: P.Draw, at: Kit, x: number, y: number, z: number) {
  const { name } = P.pick(d.rng, realMachines)
  at.box(x, y - 0.07, z - 0.012, 0.34, 0.14, 0.014, 0x23262a, { surface: 'metal' })
  at.box(x - 0.14, y - 0.012, z, 0.022, 0.022, 0.006, 0x6ab8ff, { surface: 'glow', power: 2 })
  P.plaque(d, at, name, x + 0.02, y, z + 0.014, 0.24, 0.085, '#d8d5c6', '#14170f')
  at.uses?.add(at, `${name}, from here`, 'Open its terminal', [x, y, z, 0.36, 0.18, 0.08], { server: name })
}

/** Ceiling strip lights on rods, with the light they throw. */
function strip(d: P.Draw, at: Kit, x: number, z: number, length = 1.4, color = 0xcfe4ff, power = 5) {
  at.box(x, 2.95, z, length, 0.05, 0.14, 0x2a2e33, { surface: 'metal' })
  at.box(x, 2.94, z, length - 0.08, 0.012, 0.08, color, { surface: 'glow', power: 1.5 })
  for (const side of [-length / 2 + 0.15, length / 2 - 0.15]) at.box(x + side, 3, z, 0.012, 0.3, 0.012, 0x5b6065, { surface: 'metal' })
  P.light(d, at, x, 2.75, z, color, power, 6)
}

/** One thing from a list at a spot along a wall. */
type Filler = (d: P.Draw, at: Kit) => void
const fillers: Filler[] = [
  (d, at) => P.plant(d, at, 1.1 + d.rng() * 0.8),
  (d, at) => P.cabinet(d, at, 0.8, 0.8 + d.rng() * 0.6, P.pick(d.rng, [0x6b7173, d.company.woodDark, d.company.accent])),
  (_, at) => P.drawers(at, 0.45, 3 + Math.floor(_.rng() * 2)),
  (d, at) => P.cabinet(d, at, 0.6, 0.75, d.company.woodDark),
  (d, at) => P.bookshelf(d, at, 0.9, 3 + Math.floor(d.rng() * 3)),
  (_, at) => P.cooler(at),
  (d, at) => P.floorLamp(d, at),
  (d, at) => P.bin(d, at),
]
const some = (d: P.Draw, at: Kit, from: number[] = [0, 1, 2, 3, 4, 5, 6, 7]) => fillers[P.pick(d.rng, from)](d, at)

/** Something on the back wall, chosen each time. */
function wallThing(d: P.Draw, at: Kit, x: number, z: number) {
  const roll = d.rng()
  if (roll < 0.35) P.artwork(d, at, x, 1.7, z, 0.6 + d.rng() * 0.4, 0.45 + d.rng() * 0.2)
  else if (roll < 0.6) P.whiteboard(d, at, x, 1.65, z, 1.4, 0.85)
  else if (roll < 0.8) P.corkboard(d, at, x, 1.7, z)
  else {
    P.artwork(d, at, x - 0.34, 1.75, z, 0.5, 0.62)
    P.artwork(d, at, x + 0.34, 1.75, z, 0.5, 0.62)
  }
}

export const roomTemplates: RoomTemplate[] = [
  {
    id: 'cold-aisle', name: 'Cold aisle', kind: 'servers', w: 6, depth: 5, floor: 'tile', aisle: 0,
    build: (d, at) => {
      // Two rows facing each other across a blue-lit aisle.
      const kinds = P.pick(d.rng, [['cabinet', 'meshed'], ['meshed', 'blade'], ['cabinet', 'array'], ['pale', 'cabinet']])
      for (const [z, turn] of [[-1.35, 0], [1.35, Math.PI]]) {
        const row = at.at(-0.35, 0, z, turn)
        const width = rackRow(d, row, turn ? 4 : 5, kinds)
        cableTray(d, row, width + 0.3)
        service(d, row, 0, 1.45, 0.62)
      }
      for (let x = -2.2; x < 1.6; x += 0.66) {
        for (let i = 0; i < 36; i++) at.box(x - 0.2 + (i % 6) * 0.08, 0.001, -0.2 + Math.floor(i / 6) * 0.08, 0.04, 0.005, 0.04, 0x14171a)
      }
      const glow = P.pick(d.rng, [0x3f8fd0, 0x3f9fb0, 0x5a7ad0, 0x3fae8a])
      for (const z of [-0.78, 0.78]) at.box(-0.35, 0.002, z, 3.9, 0.008, 0.04, glow, { surface: 'glow', power: 0.9 })
      P.light(d, at, -1.3, 0.5, 0, glow, 3.5, 3.5)
      P.light(d, at, 0.7, 0.5, 0, glow, 3.5, 3.5)
      cooling(d, at.at(2.6, 0, -0.6, -Math.PI / 2))
      if (d.rng() < 0.7) battery(d, at.at(2.62, 0, 1.3, -Math.PI / 2))
      P.extinguisher(at.at(2.75, 0, 2.2))
      strip(d, at, -0.35, 0, 2.4)
      P.plaque(d, at, `AISLE ${P.pick(d.rng, ['A', 'B', 'C', 'D'])}`, -0.35, 2.3, -2.46, 1.1, 0.28, '#1c2226', '#c9d1c6')
    },
  },
  {
    id: 'machine-hall', name: 'Machine hall', kind: 'servers', w: 6, depth: 5, floor: 'tile', aisle: 0.95,
    build: (d, at) => {
      for (const z of [-1.9, -0.1]) {
        const row = at.at(-0.7, 0, z)
        const width = rackRow(d, row, 4 + Math.floor(d.rng() * 2), ['cabinet', 'blade', 'array', 'frame', 'meshed'])
        cableTray(d, row, width + 0.2)
        service(d, row, 0, 1.45, 0.62)
        for (let x = -width / 2; x < width / 2; x += 0.3) row.box(x, 0.002, 0.68, 0.18, 0.004, 0.05, 0xa88a2c)
      }
      cooling(d, at.at(2.6, 0, -1.6, -Math.PI / 2))
      rackType('tape').draw(d, at.at(2.55, 0, 0.3, -Math.PI / 2))
      // A trolley with a laptop, left mid-job.
      const cart = at.at(0.8 + d.rng(), 0, 1.5, -0.6 + d.rng())
      for (const x of [-0.3, 0.3]) for (const z of [-0.2, 0.2]) cart.box(x, 0, z, 0.035, 0.9, 0.035, 0x8b9197, { surface: 'metal' })
      for (const y of [0.3, 0.9]) cart.box(0, y, 0, 0.7, 0.03, 0.48, 0x50565c, { surface: 'metal' })
      P.laptop(d, cart, 0, 0.93, 0.02)
      P.carton(d, cart.at(0, 0.33, 0), 0.34, 0.14, 0.3)
      for (let i = 0; i < 18; i++) at.box(0.8 - i * 0.12, 0.006, 1.2 - i * 0.04 + Math.sin(i * 0.7) * 0.1, 0.13, 0.016, 0.016, 0xb08a2a, { turn: 0.3 + Math.cos(i * 0.7) * 0.5 })
      strip(d, at, -1.4, 0.9)
      strip(d, at, 1.2, 0.9)
      P.plaque(d, at, 'AUTHORISED STAFF ONLY', -1.6, 2.6, -2.46, 1.6, 0.26, '#3a2f14', '#f0c14b')
    },
  },
  {
    id: 'closet', name: 'Patch room', kind: 'servers', w: 3, depth: 3, floor: 'concrete',
    build: (d, at) => {
      rackType(P.pick(d.rng, ['frame', 'cabinet', 'meshed', 'pale'])).draw(d, at.at(-0.7, 0, -0.85))
      rackType('wallmount').draw(d, at.at(0.45, 0, -1.25))
      at.uses?.add(at, 'Patch panel', 'See which port goes where', [0.45, 1.5, -1.05, 0.65, 0.6, 0.2], { opens: 'switch' })
      if (d.rng() < 0.6) rackType('wallmount').draw(d, at.at(-1.28, 0, 0.35, Math.PI / 2))
      else P.shelving(d, at.at(-1.2, 0, 0.45, Math.PI / 2), 1.2, 1.9)
      // Trunking and loops of spare cable on the wall.
      for (const y of [2.2, 2.42]) at.box(0, y, -1.45, 2.9, 0.1, 0.07, 0x8d9290, { surface: 'satin' })
      for (const x of [1.0, 1.28]) at.box(x, 0, -1.45, 0.07, 2.2, 0.06, 0x8d9290, { surface: 'satin' })
      const hue = P.pick(d.rng, [0x2f6fb0, 0xb08a2a, 0x9c3f2c])
      for (let i = 0; i < 24; i++) at.box(1.45, 1.3 + Math.sin((i / 24) * tau) * 0.22, -0.3 + Math.cos((i / 24) * tau) * 0.22, 0.04, 0.075, 0.025, hue, { tilt: (i / 24) * tau })
      if (d.rng() < 0.6) P.stool(at.at(0.1, 0, 0.35))
      at.box(0.1, 2.75, 0, 0.3, 0.06, 0.3, 0x2a2e33, { surface: 'metal' })
      at.box(0.1, 2.73, 0, 0.2, 0.03, 0.2, 0xffd9a0, { surface: 'glow', power: 1.6 })
      P.light(d, at, 0.1, 2.4, 0.1, 0xffc58a, 5, 4)
    },
  },
  {
    id: 'basement', name: 'The old server corner', kind: 'servers', w: 4.6, depth: 3.8, floor: 'concrete',
    build: (d, at) => {
      rackType('towers').draw(d, at.at(-1.35, 0, -1.5))
      service(d, at, 0.1, 1.45, -0.92)
      rackType('pale').draw(d, at.at(0.1, 0, -1.35))
      rackType(P.pick(d.rng, ['pale', 'frame', 'tape'])).draw(d, at.at(0.95, 0, -1.35))
      P.shelving(d, at.at(-1.95, 0, 0.3, Math.PI / 2), 1.5, 2.1)
      const bench = at.at(1.55, 0, 0.55, -Math.PI / 2)
      P.desk(d, bench, 'bench', 1.4)
      P.stool(at.at(0.85, 0, 0.6))
      for (let i = 0; i < 40; i++) at.box(-0.5 + Math.cos(i * 0.55) * (0.2 + i * 0.006), 0.004 + i * 0.0006, 0.2 + Math.sin(i * 0.55) * (0.2 + i * 0.006), 0.12, 0.014, 0.014, 0x17191c, { turn: -i * 0.55 + 1.57 })
      // A pipe along the wall and a bare bulb.
      at.box(0, 2.45, -1.82, 4.5, 0.11, 0.11, 0x7a4d33, { surface: 'metal' })
      at.box(1.9, 0, -1.8, 0.09, 2.5, 0.09, 0x7a4d33, { surface: 'metal' })
      at.box(0, 2.3, 0, 0.01, 0.8, 0.01, 0x17191c)
      at.box(0, 2.2, 0, 0.09, 0.11, 0.09, 0xffd28a, { surface: 'glow', power: 2.6 })
      P.light(d, at, 0, 2.05, 0, 0xffb866, 7, 5.5)
    },
  },
  {
    id: 'ops-wall', name: 'Operations wall', kind: 'work', w: 6, depth: 4.4, floor: 'carpet',
    build: (d, at) => {
      const columns = 3 + Math.floor(d.rng() * 2)
      for (let i = 0; i < columns; i++) for (let j = 0; j < 2; j++) {
        const x = (i - (columns - 1) / 2) * 1.14, y = 1.25 + j * 0.68
        at.box(x, y, -2.14, 1.1, 0.64, 0.05, 0x121416, { surface: 'satin' })
        P.picture(d, at, x, y + 0.32, -2.11, 1.06, 0.6, P.screenGlowMaterial(d))
      }
      at.box(0, 0.6, -2.02, columns * 1.14, 0.06, 0.3, d.company.woodDark)
      const style = P.pick<P.DeskStyle>(d.rng, ['plank', 'white', 'standing'])
      for (const [x, z, turn] of [[-1.55, -0.35, 0.22], [0.25, -0.55, 0], [2.0, -0.35, -0.22]]) {
        const desk = at.at(x, 0, z, turn)
        P.desk(d, desk, style, 1.55)
        if (style !== 'standing') P.chair(d, desk.at((d.rng() - 0.5) * 0.4, 0, 0.72, (d.rng() - 0.5) * 0.9))
      }
      some(d, at.at(-2.6, 0, 1.4), [0, 1, 5])
      some(d, at.at(2.6, 0, 1.5), [0, 3, 6])
      strip(d, at, 0, 0.6, 2.6, 0x9ec4ff, 4)
      P.light(d, at, 0, 1.6, -1.4, 0x8fd2c4, 4, 4)
      P.plaque(d, at, `${d.company.name} · OPERATIONS`, 0, 2.85, -2.15, 2.3, 0.28)
    },
  },
  {
    id: 'pods', name: 'Desk pods', kind: 'work', w: 6, depth: 4.6,
    build: (d, at) => {
      const style = P.pick<P.DeskStyle>(d.rng, ['plank', 'white', 'bench'])
      const centres = d.rng() < 0.5 ? [-1.45, 1.45] : [-1.3, 1.6]
      for (const cx of centres) {
        // Back to back across the screen between them, so each sitter is on the outside facing in.
        for (const [z, turn] of [[-0.42, Math.PI], [0.42, 0]]) {
          const desk = at.at(cx, 0, z - 0.3, turn)
          P.desk(d, desk, style, 1.7)
          P.chair(d, desk.at((d.rng() - 0.5) * 0.5, 0, 0.72, (d.rng() - 0.5) * 1.2))
        }
        at.box(cx, 0.77, -0.3, 1.6, 0.42, 0.04, d.company.fabric, { jitter: 0.04 })
        if (d.rng() < 0.6) P.pendant(d, at.at(cx, 0, -0.3))
        else strip(d, at, cx, -0.3, 1.5, 0xdfe8ff, 4)
      }
      for (const x of [-2.4, -0.8, 0.9]) if (d.rng() < 0.8) some(d, at.at(x, 0, -2.0), [0, 1, 2, 4])
      wallThing(d, at, P.pick(d.rng, [-1.6, 0, 1.6]), -2.28)
      some(d, at.at(2.55, 0, 1.6, -Math.PI / 2), [0, 3, 5, 7])
      some(d, at.at(-2.6, 0, 1.2, Math.PI / 2), [0, 1, 6])
    },
  },
  {
    id: 'study', name: 'Two-person office', kind: 'work', w: 4.4, depth: 3.8,
    build: (d, at) => {
      const style = P.pick<P.DeskStyle>(d.rng, ['plank', 'white', 'bench'])
      const first = at.at(-0.95, 0, -1.35)
      P.desk(d, first, style)
      P.chair(d, first.at(0.1, 0, 0.75, 0.3))
      const second = at.at(1.55, 0, 0.1, -Math.PI / 2)
      P.desk(d, second, style, 1.45)
      P.chair(d, second.at(-0.1, 0, 0.72, -0.4))
      P.bookshelf(d, at.at(0.9, 0, -1.66), 1.2, 4 + Math.floor(d.rng() * 2))
      P.rug(d, at.at(-0.3, 0, 0.3), 2.2, 1.7)
      P.plant(d, at.at(-1.85, 0, 1.2), 1.3 + d.rng() * 0.6)
      some(d, at.at(-1.95, 0, -0.2, Math.PI / 2), [1, 2, 3, 6])
      P.artwork(d, at, -0.95, 1.85, -1.88)
      strip(d, at, 0, 0, 1.3, 0xffe6c4, 3.5)
    },
  },
  {
    id: 'manager', name: 'Manager’s office', kind: 'work', w: 4.4, depth: 3.8, floor: 'carpet',
    build: (d, at) => {
      const desk = at.at(0.3, 0, -0.6, Math.PI)
      P.desk(d, desk, 'bench', 1.9)
      // They sit facing the door.
      P.chair(d, at.at(0.3, 0, -1.35, Math.PI), d.company.woodDark)
      for (const x of [-0.25, 0.9]) P.chair(d, at.at(x, 0, 0.45, (d.rng() - 0.5) * 0.5), d.company.fabric2)
      for (const x of [-1.45, -0.55]) P.bookshelf(d, at.at(x, 0, -1.66), 0.88, 5)
      P.cabinet(d, at.at(1.35, 0, -1.6), 1.1, 0.75, d.company.woodDark)
      P.artwork(d, at, 1.35, 1.6, -1.88, 0.9, 0.6)
      P.rug(d, at.at(0.3, 0, 0), 2.6, 2.1)
      P.plant(d, at.at(1.85, 0, 1.3), 1.7)
      P.floorLamp(d, at.at(-1.8, 0, 0.9))
      P.pendant(d, at.at(0.3, 0, -0.4), 2.15)
    },
  },
  {
    id: 'reception', name: 'Reception', kind: 'welcome', w: 5.4, depth: 4,
    build: (d, at) => {
      // A curved-end counter with the company name on its front.
      const counter = at.at(0.5, 0, -0.5)
      counter.box(0, 0, 0, 2.2, 1.05, 0.55, d.company.woodDark, { surface: 'satin' })
      for (let x = -1.05; x <= 1.06; x += 0.105) counter.box(x, 0.06, 0.29, 0.06, 0.93, 0.03, d.company.wood, { surface: 'satin', jitter: 0.1 })
      counter.box(0, 1.05, 0.06, 2.34, 0.05, 0.72, 0x8d8577, { surface: 'satin' })
      counter.box(0, 0.03, 0.31, 2.2, 0.025, 0.012, 0xffd9a0, { surface: 'glow', power: 1.2 })
      P.monitor(d, counter, -0.5, 1.1, -0.1, Math.PI)
      const leads = new THREE.Group()
      d.group.add(leads)
      behind(leads, counter.at(-0.5, 1.1, -0.1, Math.PI))
      bundle(leads)
      P.clutter(d, counter, 0.3, 1.1, 0.12, 1.4)
      P.chair(d, at.at(0.1, 0, -1.2, Math.PI))
      P.plaque(d, at, d.company.name, 0.5, 2.1, -1.97, 2.4, 0.5)
      for (const x of [-0.5, 1.5]) at.box(x, 2.55, -1.92, 0.3, 0.05, 0.08, 0xffd9a0, { surface: 'glow', power: 1.4 })
      P.light(d, at, 0.5, 2.3, -1.4, 0xffc58a, 5, 3.5)
      P.sofa(d, at.at(-2.2, 0, 0.45, Math.PI / 2), 2)
      const low = at.at(-1.25, 0, 0.5)
      P.table(d, low, 0.55, 0.85, 0.36)
      P.clutter(d, low, 0, 0.405, 0, 0.5)
      P.plant(d, at.at(-2.25, 0, -1.55), 1.8)
      P.plant(d, at.at(2.25, 0, -1.55), 1.8)
      if (d.rng() < 0.5) P.cooler(at.at(2.4, 0, 0.3, -Math.PI / 2))
      else P.vending(d, at.at(2.25, 0, 0.3, -Math.PI / 2))
      P.rug(d, at.at(0.4, 0, 1.0), 2.4, 1.2)
    },
  },
  {
    id: 'meeting', name: 'Meeting room', kind: 'meet', w: 5, depth: 4, floor: 'carpet',
    build: (d, at) => {
      const round = d.rng() < 0.35
      if (round) {
        P.table(d, at, 1.8, 1.8, 0.73, true)
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * tau + 0.5
          P.chair(d, at.at(Math.sin(a) * 1.22, 0, Math.cos(a) * 1.22, a + (d.rng() - 0.5) * 0.6))
        }
        P.clutter(d, at, 0, 0.775, 0.1, 1.2)
        P.clutter(d, at, 0, 0.775, -0.35, 1)
      } else {
        P.table(d, at, 2.7, 1.15)
        for (const x of [-0.9, 0, 0.9]) {
          P.chair(d, at.at(x + (d.rng() - 0.5) * 0.2, 0, -0.95, Math.PI + (d.rng() - 0.5) * 0.7))
          P.chair(d, at.at(x + (d.rng() - 0.5) * 0.2, 0, 0.95, (d.rng() - 0.5) * 0.7))
          P.clutter(d, at, x, 0.775, (d.rng() - 0.5) * 0.4, 0.7)
        }
      }
      P.pendant(d, at.at(-0.6, 0, 0))
      P.pendant(d, at.at(0.6, 0, 0))
      // The wall screen still showing the last slide.
      at.box(0, 1.15, -1.95, 1.75, 1, 0.05, 0x121416, { surface: 'satin' })
      P.picture(d, at, 0, 1.65, -1.92, 1.68, 0.94, P.screenGlowMaterial(d))
      P.whiteboard(d, at, -1.75, 1.6, -1.96, 1.1, 0.8)
      P.plant(d, at.at(2.1, 0, -1.55), 1.5)
      P.cabinet(d, at.at(1.42, 0, -1.7), 0.8, 0.7, d.company.woodDark)
    },
  },
  {
    id: 'kitchen', name: 'Kitchen', kind: 'rest', w: 4.6, depth: 3.8,
    build: (d, at) => {
      P.coffeeBar(d, at.at(-0.7, 0, -1.55), 2.4)
      P.fridge(d, at.at(0.95, 0, -1.52))
      if (d.rng() < 0.6) P.vending(d, at.at(1.82, 0, -1.5))
      else P.cooler(at.at(1.75, 0, -1.65))
      // Shelf of cups above the counter.
      at.box(-0.7, 1.75, -1.78, 2.3, 0.04, 0.22, d.company.wood)
      for (let i = 0; i < 12; i++) if (d.rng() < 0.8) P.mug(at, -1.7 + i * 0.18, 1.79, -1.78, P.pick(d.rng, [0xc9c5b8, 0x3b6478, 0x9c3f2c, 0x3f6b4f, d.company.accent]))
      const table = at.at(-0.2, 0, 0.4)
      const round = d.rng() < 0.5
      P.table(d, table, round ? 1.25 : 1.5, round ? 1.25 : 0.85, 0.73, round)
      P.clutter(d, table, 0, 0.775, 0, 1)
      // A late pizza.
      table.box(0.2, 0.775, 0.1, 0.4, 0.04, 0.4, 0xa8875c, { turn: 0.3 })
      table.box(0.2, 0.815, 0.1, 0.33, 0.01, 0.33, 0x8d6f49, { turn: 0.3 })
      for (const [x, z, t] of [[-0.95, 0.4, -Math.PI / 2], [0.55, 0.4, Math.PI / 2], [-0.2, 1.25, 0]]) if (d.rng() < 0.85) P.stool(at.at(x + (d.rng() - 0.5) * 0.2, 0, z, t), d.company.fabric)
      P.pendant(d, table, 2.0)
      P.corkboard(d, at, -1.95, 1.6, -1.87, 0.6, 0.7)
      P.bin(d, at.at(1.95, 0, 1.4))
      P.plant(d, at.at(-1.95, 0, 1.3), 1.2)
    },
  },
  {
    id: 'lounge', name: 'Night-shift lounge', kind: 'rest', w: 4.6, depth: 4,
    build: (d, at) => {
      P.sofa(d, at.at(-0.3, 0, -1.45), 3)
      if (d.rng() < 0.6) P.sofa(d, at.at(-1.8, 0, 0.35, Math.PI / 2), 2)
      else P.bookshelf(d, at.at(-2.05, 0, 0.1, Math.PI / 2), 1.4, 4)
      const low = at.at(-0.2, 0, -0.35)
      P.table(d, low, 1.2, 0.65, 0.36)
      P.clutter(d, low, 0, 0.405, 0, 1.1)
      P.rug(d, at.at(-0.25, 0, -0.45), 2.8, 2)
      P.floorLamp(d, at.at(1.45, 0, -1.55))
      // A television on a low unit.
      const tv = at.at(1.95, 0, 0.1, -Math.PI / 2)
      P.cabinet(d, tv, 1.4, 0.45, d.company.woodDark)
      P.monitor(d, tv, 0, 0.45, 0, 0, 1.1, 0.62)
      // The television's lead, down into the unit.
      const tvLead = new THREE.Group()
      d.group.add(tvLead)
      run(tvLead, { at: tv.point(0, 0.54, -0.05).toArray(), out: tv.point(0, 0, -1).sub(tv.point(0, 0, 0)).toArray() }, { at: tv.point(0, 0.452, -0.16).toArray(), out: [0, 1, 0] }, 0x1d2024)
      P.plant(d, at.at(1.9, 0, 1.45), 1.5)
      P.artwork(d, at, -0.3, 1.7, -1.98, 1.1, 0.65)
      P.light(d, at, 1.3, 1.1, 0.1, 0x7fa8d8, 2.5, 3)
    },
  },
  {
    id: 'workshop', name: 'Repair workshop', kind: 'support', w: 5, depth: 3.8, floor: 'concrete',
    build: (d, at) => {
      const bench = at.at(-0.5, 0, -1.45)
      bench.box(0, 0.82, 0, 2.8, 0.075, 0.75, d.company.wood, { surface: 'satin', jitter: 0.06 })
      for (const x of [-1.3, 0, 1.3]) for (const z of [-0.3, 0.3]) bench.box(x, 0, z, 0.07, 0.82, 0.07, 0x23262a, { surface: 'metal' })
      bench.box(0, 0.3, 0, 2.7, 0.035, 0.66, 0x2d3236, { surface: 'metal' })
      // A server with its lid off, a board on a mat, and parts.
      bench.box(-0.7, 0.895, 0, 0.8, 0.03, 0.52, 0x5a6066, { surface: 'metal' })
      for (const x of [-1.09, -0.31]) bench.box(x, 0.895, 0, 0.022, 0.11, 0.52, 0x5a6066, { surface: 'metal' })
      bench.box(-0.8, 0.925, 0.03, 0.4, 0.012, 0.38, 0x1f5136, { surface: 'satin' })
      for (let i = 0; i < 6; i++) bench.box(-0.94 + i * 0.055, 0.937, -0.02, 0.018, 0.05, 0.19, 0x8b9197, { surface: 'metal' })
      for (let i = 0; i < 3; i++) bench.box(-0.46, 0.925, -0.16 + i * 0.16, 0.13, 0.085, 0.12, 0x15181b)
      P.laptop(d, bench, 0.25, 0.895, 0, -0.2)
      for (let i = 0; i < 6; i++) bench.box(0.65 + i * 0.075, 0.895, (d.rng() - 0.5) * 0.3, 0.03, 0.022, 0.2 + d.rng() * 0.12, P.pick(d.rng, [0xc9791f, 0x9c3f2c, 0x8b9197, 0x2f5c8a]), { turn: (d.rng() - 0.5) * 1.4 })
      P.lamp(d, bench, 1.2, 0.895, -0.22, true)
      // Pegboard of tools.
      at.box(-0.5, 1.2, -1.86, 2.7, 1.1, 0.035, 0x7a6448, { jitter: 0.02 })
      for (let i = 0; i < 16; i++) {
        const x = -1.7 + (i % 8) * 0.34 + (d.rng() - 0.5) * 0.08, y = 1.4 + Math.floor(i / 8) * 0.45
        const kind = Math.floor(d.rng() * 3)
        if (kind === 0) { at.box(x, y, -1.83, 0.035, 0.26, 0.02, 0x8b9197, { surface: 'metal' }); at.box(x, y - 0.02, -1.825, 0.055, 0.1, 0.03, P.pick(d.rng, [0xc9791f, 0x9c3f2c, 0x2f5c8a])) }
        else if (kind === 1) { at.box(x, y, -1.83, 0.03, 0.24, 0.015, 0x6d7378, { surface: 'metal' }); at.box(x, y + 0.22, -1.83, 0.14, 0.06, 0.04, 0x3a3f44, { surface: 'metal' }) }
        else for (let k = 0; k < 14; k++) at.box(x + Math.cos((k / 14) * tau) * 0.1, y + 0.1 + Math.sin((k / 14) * tau) * 0.1, -1.83, 0.022, 0.05, 0.02, i % 2 ? 0x2f6fb0 : 0x17191c, { roll: (k / 14) * tau })
      }
      P.stool(at.at(-0.7 + d.rng() * 0.6, 0, -0.75))
      P.shelving(d, at.at(2.15, 0, -0.5, -Math.PI / 2), 1.6, 2.1)
      P.shelving(d, at.at(-2.15, 0, 0.3, Math.PI / 2), 1.4, 1.6)
      P.extinguisher(at.at(2.3, 0, 1.2))
      strip(d, at, -0.5, -0.6, 2.2, 0xdfe8ff, 5)
    },
  },
  {
    id: 'stores', name: 'Stores', kind: 'support', w: 4.4, depth: 3.6, floor: 'concrete',
    build: (d, at) => {
      for (const x of [-1.35, 0.15]) P.shelving(d, at.at(x, 0, -1.45), 1.4, 2.2)
      P.shelving(d, at.at(-1.85, 0, 0.35, Math.PI / 2), 1.5, 2.2)
      for (let i = 0; i < 3; i++) P.stack(d, at.at(1.4 + (d.rng() - 0.5) * 0.4, 0, -1.25 + i * 0.75, d.rng() - 0.5), 1 + Math.floor(d.rng() * 3))
      // Retired screens waiting for someone to deal with them.
      for (let i = 0; i < 3; i++) at.box(-0.3 + i * 0.09, 0, 0.3 + i * 0.02, 0.05, 0.42, 0.62, 0x17191c, { surface: 'satin', turn: 1.45 + i * 0.05, roll: 0.06 })
      const ladder = at.at(0.7, 0, 0.55, -0.4)
      for (const x of [-0.2, 0.2]) for (const z of [-0.2, 0.2]) ladder.box(x, 0, z * (1 - 0.2), 0.04, 1.3, 0.04, 0xc99a2e, { surface: 'satin', tilt: z > 0 ? -0.14 : 0.14 })
      for (let i = 1; i < 5; i++) ladder.box(0, i * 0.26, 0.23 - i * 0.033, 0.4, 0.028, 0.09, 0x8b9197, { surface: 'metal' })
      strip(d, at, 0, 0.1, 1.4, 0xdfe8ff, 4)
    },
  },
  {
    id: 'mailroom', name: 'Print and post room', kind: 'support', w: 3.8, depth: 3.4,
    build: (d, at) => {
      P.printer(d, at.at(-1.0, 0, -1.35))
      if (d.rng() < 0.6) P.printer(d, at.at(0, 0, -1.35))
      else P.cabinet(d, at.at(0, 0, -1.4), 0.9, 0.9)
      // Pigeonholes.
      const holes = at.at(1.15, 0, -1.5)
      holes.box(0, 0.85, -0.1, 1.2, 1.1, 0.03, d.company.woodDark)
      for (let i = 0; i <= 4; i++) holes.box(-0.6 + i * 0.3, 0.85, 0, 0.025, 1.1, 0.24, d.company.wood)
      for (let j = 0; j <= 4; j++) holes.box(0, 0.85 + j * 0.27, 0, 1.22, 0.025, 0.24, d.company.wood)
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (d.rng() < 0.55) P.papers(d, holes, -0.45 + i * 0.3, 0.875 + j * 0.27, 0, 2 + Math.floor(d.rng() * 5))
      const sorting = at.at(0.1, 0, 0.25)
      P.table(d, sorting, 1.5, 0.75, 0.88)
      P.clutter(d, sorting, 0, 0.925, 0, 1.4)
      P.carton(d, sorting.at(-0.4, 0.925, 0, 0.2), 0.34, 0.18, 0.28)
      P.bin(d, at.at(1.45, 0, 0.9))
      P.light(d, at, 0, 2.4, 0.2, 0xffe6c4, 5, 4.5)
    },
  },
  {
    id: 'training', name: 'Training room', kind: 'meet', w: 5.4, depth: 4.4,
    build: (d, at) => {
      P.whiteboard(d, at, -0.2, 1.65, -2.16, 2.4, 1.1)
      const style = P.pick<P.DeskStyle>(d.rng, ['plank', 'white'])
      for (const z of [-0.45, 1.05]) for (const x of [-1.35, 0.75]) {
        const desk = at.at(x, 0, z)
        P.table(d, desk, 1.5, 0.6, 0.73)
        for (const u of [-0.36, 0.36]) {
          if (d.rng() < 0.7) P.laptop(d, desk, u, 0.775, -0.04, (d.rng() - 0.5) * 0.3, d.rng() < 0.8)
          if (d.rng() < 0.85) P.chair(d, desk.at(u, 0, 0.56, (d.rng() - 0.5) * 0.8), style === 'white' ? d.company.fabric2 : d.company.fabric)
        }
      }
      const lectern = at.at(1.75, 0, -1.45, -0.4)
      lectern.box(0, 0, 0, 0.55, 1.05, 0.4, d.company.woodDark)
      P.laptop(d, lectern, 0, 1.05, 0, Math.PI)
      P.plant(d, at.at(-2.35, 0, -1.8), 1.6)
      some(d, at.at(2.35, 0, 0.8, -Math.PI / 2), [1, 2, 4, 5])
      strip(d, at, -1.3, 0.3, 1.5, 0xffe6c4, 4)
      strip(d, at, 0.8, 0.3, 1.5, 0xffe6c4, 4)
    },
  },
]
