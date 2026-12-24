import { facing, led, pick, type Draw } from './parts'
import type { Kit } from './kit'

/**
 * The kinds of rack and server a room can hold. All are scenery, drawn around their own origin on the floor, fronts
 * facing +z. `size` is the floor space one takes, so a template can stand several in a row.
 */
export type RackType = { id: string; name: string; width: number; depth: number; height: number; draw: (d: Draw, at: Kit) => void }

const frameColor = 0x24282c, face = 0x353b41

export function posts(at: Kit, w: number, depth: number, h: number, color = frameColor) {
  for (const x of [-w / 2 + 0.025, w / 2 - 0.025]) for (const z of [-depth / 2 + 0.025, depth / 2 - 0.025]) at.box(x, 0.06, z, 0.05, h - 0.06, 0.05, color, { surface: 'metal' })
  for (const x of [-w / 2 + 0.03, w / 2 - 0.03]) at.box(x, 0, 0, 0.06, 0.06, depth, 0x0e1012, { surface: 'metal' })
  at.box(0, 0.06, 0, w, 0.04, depth, color, { surface: 'metal' })
  at.box(0, h, 0, w, 0.05, depth, color, { surface: 'metal' })
}

export type Unit = 'server' | 'storage' | 'switch' | 'patch' | 'blank' | 'vent' | 'shelf' | 'gap'
const unitHeight: Record<Unit, number> = { server: 0.092, storage: 0.19, switch: 0.092, patch: 0.092, blank: 0.092, vent: 0.092, shelf: 0.17, gap: 0.092 }

/** One unit of equipment, its front at z = `front`. */
function unit(d: Draw, at: Kit, kind: Unit, y: number, inner: number, front: number, deep: number) {
  const height = unitHeight[kind]
  if (kind === 'gap') return
  const skin = front - 0.015
  const plate = (color: number, depth = deep) => at.box(0, y + 0.004, skin - depth / 2, inner, height - 0.008, depth, color, { surface: 'metal', jitter: 0.12 })
  for (const x of [-inner / 2 - 0.012, inner / 2 + 0.012]) {
    at.box(x, y + 0.006, front - 0.018, 0.022, height - 0.012, 0.01, 0x55595e, { surface: 'metal' })
    at.box(x, y + height / 2 - 0.006, front - 0.01, 0.01, 0.01, 0.008, 0xaeb2b5, { surface: 'metal' })
  }
  const s = inner / 0.57
  if (kind === 'server') {
    plate(face)
    for (let i = 0; i < 4; i++) {
      at.box((-0.22 + i * 0.07) * s, y + 0.016, skin + 0.004, 0.062 * s, height - 0.032, 0.01, 0x1c2024, { surface: 'satin' })
      at.box((-0.2 + i * 0.07) * s, y + 0.024, skin + 0.011, 0.008, height - 0.048, 0.008, 0x8b9197, { surface: 'metal' })
    }
    for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) at.box((0.08 + i * 0.015) * s, y + 0.022 + j * 0.018, skin + 0.001, 0.008, 0.009, 0.004, 0x07090a)
    led(d, at, 0.238 * s, y + 0.058, skin + 0.004, 'power')
    led(d, at, 0.238 * s, y + 0.03, skin + 0.004, 'activity', d.rng() < 0.7 ? 0x4fd185 : 0x6ab8ff)
  } else if (kind === 'storage') {
    plate(0x2b3035)
    for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) {
      const x = (-0.21 + i * 0.084) * s, by = y + 0.016 + j * 0.083
      at.box(x, by, skin + 0.004, 0.076 * s, 0.072, 0.012, 0x41474e, { surface: 'metal', jitter: 0.15 })
      at.box(x - 0.006, by + 0.052, skin + 0.012, 0.05 * s, 0.01, 0.008, 0x17191c)
      led(d, at, x + 0.024 * s, by + 0.015, skin + 0.013, 'activity', 0x6ab8ff, 0.011, 0.009)
    }
  } else if (kind === 'switch') {
    plate(0x1d3038, 0.3)
    for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) {
      const x = (-0.215 + i * 0.037) * s
      at.box(x, y + 0.012 + j * 0.033, skin + 0.001, 0.028 * s, 0.025, 0.006, 0x050708)
      if (d.rng() < 0.62) led(d, at, x, y + 0.076 + j * 0.008, skin + 0.004, 'port', d.rng() < 0.85 ? 0x4fd185 : 0xe6b04a, 0.01, 0.006)
    }
    const hue = pick(d.rng, [0x245784, 0x7d6426, 0x565d64, 0x8a3b30, 0x3f6b4f])
    for (let i = 0; i < 4; i++) {
      if (d.rng() < 0.45) continue
      const from = (-0.2 + i * 0.09) * s, drop = 0.03 + i * 0.012 + d.rng() * 0.02
      at.box(from, y + 0.022, front + 0.002, 0.016, 0.016, 0.034, 0x9aa0a6)
      at.box(from, y + 0.03 - drop, front + 0.016, 0.007, drop, 0.007, hue, { shape: 'round' })
      at.box((from + 0.26 * s) / 2, y + 0.0315 - drop - (0.26 * s - from) / 2, front + 0.016, 0.007, 0.26 * s - from, 0.007, hue, { shape: 'round', roll: Math.PI / 2 })
    }
  } else if (kind === 'patch') {
    plate(0x1b1e21, 0.1)
    for (let i = 0; i < 12; i++) at.box((-0.215 + i * 0.039) * s, y + 0.035, skin + 0.001, 0.026 * s, 0.024, 0.006, 0x5d6368, { surface: 'metal' })
    at.box(0, y + 0.072, skin + 0.001, inner - 0.08, 0.007, 0.004, 0xc9c5b8)
  } else if (kind === 'vent') {
    plate(0x22262a, 0.08)
    for (let i = 0; i < 24; i++) at.box((-0.22 + i * 0.019) * s, y + 0.026, skin + 0.001, 0.008, 0.042, 0.004, 0x090b0c)
  } else if (kind === 'blank') plate(0x1b1f23, 0.02)
  else {
    at.box(0, y, skin - 0.2, inner, 0.012, 0.4, 0x55595e, { surface: 'metal' })
    const on = (d.rng() - 0.5) * 0.2
    at.box(on, y + 0.012, skin - 0.16, 0.24, 0.07 + d.rng() * 0.07, 0.24, pick(d.rng, [0x2a2e33, 0xbfc1ba, 0x32506b]), { surface: 'satin' })
    led(d, at, on + 0.07, y + 0.04, skin - 0.037, 'activity', 0xe6b04a)
  }
}

/** Fills the space between `from` and `to` with equipment in the given mix. */
export function fill(d: Draw, at: Kit, from: number, to: number, inner: number, front: number, deep: number, mix: Unit[]) {
  let y = from
  while (true) {
    const kind = pick(d.rng, mix)
    if (y + unitHeight[kind] > to) break
    unit(d, at, kind, y, inner, front, deep)
    y += unitHeight[kind] + 0.004
  }
}

const mixes: Unit[][] = [
  ['server', 'server', 'server', 'storage', 'switch', 'vent', 'blank'],
  ['storage', 'storage', 'storage', 'server', 'vent'],
  ['switch', 'patch', 'switch', 'patch', 'blank', 'vent'],
  ['server', 'server', 'vent', 'blank', 'gap', 'shelf'],
]

export function sides(at: Kit, w: number, depth: number, h: number, color: number) {
  for (const x of [-w / 2 + 0.008, w / 2 - 0.008]) at.box(x, 0.1, 0, 0.012, h - 0.1, depth - 0.1, color, { surface: 'metal' })
  at.box(0, 0.1, -depth / 2 + 0.05, w - 0.05, h - 0.1, 0.02, 0x15181b, { surface: 'metal' })
}

function cabinetRack(d: Draw, at: Kit, color: number, mesh: boolean) {
  const w = 0.68, depth = 0.9, h = 2.14
  posts(at, w, depth, h, color)
  sides(at, w, depth, h, color)
  fill(d, at, 0.13, h - 0.06, w - 0.11, depth / 2, 0.5, pick(d.rng, mixes))
  for (let i = 0; i < 8; i++) at.box(0, h + 0.05, -0.28 + i * 0.07, w - 0.2, 0.006, 0.025, 0x0c0e10)
  if (!mesh) return
  // A perforated front door: thin bars, so the lights still show through.
  for (let x = -w / 2 + 0.05; x < w / 2 - 0.03; x += 0.042) at.box(x, 0.1, depth / 2 + 0.014, 0.006, h - 0.12, 0.006, 0x14171a, { surface: 'metal' })
  for (const y of [0.1, h / 2, h - 0.04]) at.box(0, y, depth / 2 + 0.014, w - 0.02, 0.035, 0.014, color, { surface: 'metal' })
  for (const x of [-w / 2 + 0.02, w / 2 - 0.02]) at.box(x, 0.1, depth / 2 + 0.014, 0.035, h - 0.1, 0.018, color, { surface: 'metal' })
  at.box(w / 2 - 0.06, 1.05, depth / 2 + 0.03, 0.025, 0.16, 0.02, 0xaeb2b5, { surface: 'metal' })
}

export const rackTypes: RackType[] = [
  { id: 'cabinet', name: 'Open-front cabinet', width: 0.72, depth: 0.95, height: 2.2, draw: (d, at) => cabinetRack(d, at, frameColor, false) },
  { id: 'meshed', name: 'Cabinet with a mesh door', width: 0.72, depth: 0.95, height: 2.2, draw: (d, at) => cabinetRack(d, at, pick(d.rng, [0x1b1e22, 0x2c333d, 0x3a3f44]), true) },
  { id: 'pale', name: 'Older beige cabinet', width: 0.72, depth: 0.95, height: 2.2, draw: (d, at) => cabinetRack(d, at, 0x8e8b7e, false) },
  {
    id: 'frame', name: 'Open four-post frame', width: 0.72, depth: 0.8, height: 2.1, draw: (d, at) => {
      posts(at, 0.66, 0.7, 2.05, 0x8b9197)
      fill(d, at, 0.13, 1.95, 0.55, 0.35, 0.55, ['server', 'gap', 'switch', 'shelf', 'gap', 'patch'])
      // Cables spilling down the back.
      for (let i = 0; i < 7; i++) {
        const x = -0.22 + i * 0.07, hue = pick(d.rng, [0x2f6fb0, 0xb08a2a, 0x17191c, 0x9c3f2c, 0x8b9197])
        const top = 0.9 + d.rng() * 1
        at.box(x, 0.1, -0.4 - d.rng() * 0.03, 0.016, top, 0.016, hue)
        at.box(x, 0.02, -0.4, 0.016, 0.016, 0.25 + d.rng() * 0.2, hue, { turn: (d.rng() - 0.5) * 1.2 })
      }
    },
  },
  {
    id: 'blade', name: 'Blade chassis', width: 0.72, depth: 0.95, height: 2.2, draw: (d, at) => {
      posts(at, 0.68, 0.9, 2.14)
      sides(at, 0.68, 0.9, 2.14, 0x1b1f23)
      for (let chassis = 0; chassis < 3; chassis++) {
        const y = 0.14 + chassis * 0.63
        at.box(0, y, 0.19, 0.58, 0.58, 0.48, 0x2b3035, { surface: 'metal' })
        for (let i = 0; i < 8; i++) {
          const x = -0.245 + i * 0.07
          if (d.rng() < 0.12) { at.box(x, y + 0.03, 0.434, 0.06, 0.52, 0.008, 0x0d0f11); continue }
          at.box(x, y + 0.03, 0.44, 0.062, 0.52, 0.02, 0x4a525a, { surface: 'metal', jitter: 0.18 })
          for (let v = 0; v < 9; v++) at.box(x, y + 0.12 + v * 0.022, 0.452, 0.04, 0.009, 0.004, 0x0b0d0f)
          at.box(x, y + 0.44, 0.454, 0.03, 0.06, 0.008, 0xaeb2b5, { surface: 'metal' })
          led(d, at, x - 0.012, y + 0.075, 0.453, 'power')
          led(d, at, x + 0.012, y + 0.075, 0.453, 'activity', 0x6ab8ff)
        }
      }
    },
  },
  {
    id: 'array', name: 'Disk array', width: 0.72, depth: 0.95, height: 2.2, draw: (d, at) => {
      posts(at, 0.68, 0.9, 2.14, 0x3a4a5e)
      sides(at, 0.68, 0.9, 2.14, 0x25344a)
      fill(d, at, 0.13, 2.1, 0.57, 0.45, 0.45, ['storage'])
      at.box(0, 2.0, 0.455, 0.5, 0.012, 0.006, 0x6ab8ff, { surface: 'glow', power: 1.4 })
    },
  },
  {
    id: 'towers', name: 'Tower servers on a shelf', width: 1.3, depth: 0.6, height: 1.7, draw: (d, at) => {
      for (const x of [-0.62, 0.62]) for (const z of [-0.26, 0.26]) at.box(x, 0, z, 0.04, 1.55, 0.04, 0x6b7173, { surface: 'metal' })
      for (const y of [0.14, 0.86]) {
        at.box(0, y, 0, 1.3, 0.035, 0.6, 0x80603f)
        let x = -0.55
        while (x < 0.42) {
          const w = 0.17 + d.rng() * 0.07, h = 0.4 + d.rng() * 0.17, mid = x + w / 2
          const color = pick(d.rng, [0x1c1f23, 0x8e8b7e, 0x3a3f44, 0xbfc1ba])
          at.box(mid, y + 0.035, 0, w, h, 0.46, color, { surface: 'satin' })
          for (let i = 0; i < 2; i++) at.box(mid, y + h - 0.07 - i * 0.06, 0.233, w - 0.05, 0.035, 0.006, 0x23262a)
          for (let i = 0; i < 6; i++) at.box(mid, y + 0.08 + i * 0.022, 0.233, w - 0.06, 0.008, 0.006, 0x0b0d0f)
          led(d, at, mid - w / 4, y + h - 0.17, 0.237, 'power')
          led(d, at, mid + w / 4, y + h - 0.17, 0.237, 'activity', 0xe6b04a)
          x += w + 0.05 + d.rng() * 0.05
        }
      }
      for (let i = 0; i < 8; i++) at.box(-0.55 + i * 0.15, 0.12 + d.rng() * 0.05, -0.33, 0.014, 0.75, 0.014, pick(d.rng, [0x17191c, 0x2f6fb0, 0xb08a2a]), { roll: (d.rng() - 0.5) * 0.3 })
    },
  },
  {
    id: 'wallmount', name: 'Wall cabinet with a switch', width: 0.75, depth: 0.45, height: 2, draw: (d, at) => {
      at.box(0, 1.1, -0.2, 0.7, 0.7, 0.03, 0x1f2428, { surface: 'metal' })
      for (const x of [-0.34, 0.34]) at.box(x, 1.1, 0, 0.025, 0.7, 0.42, 0x1f2428, { surface: 'metal' })
      for (const y of [1.1, 1.775]) at.box(0, y, 0, 0.7, 0.025, 0.42, 0x1f2428, { surface: 'metal' })
      const inner = at.at(0, 0, 0)
      let y = 1.16
      for (const kind of ['patch', 'switch', 'switch', 'patch', 'blank'] as Unit[]) {
        unit(d, inner, kind, y, 0.55, 0.16, 0.2)
        y += 0.11
      }
      for (let i = 0; i < 6; i++) at.box(-0.2 + i * 0.08, 0.02, -0.19, 0.015, 1.09, 0.015, pick(d.rng, [0x2f6fb0, 0x17191c, 0x8b9197, 0xb08a2a]))
    },
  },
  {
    id: 'tape', name: 'Tape library', width: 0.95, depth: 0.8, height: 1.9, draw: (d, at) => {
      at.box(0, 0, 0, 0.92, 1.85, 0.74, 0x2c333d, { surface: 'metal' })
      at.box(-0.1, 0.5, 0.372, 0.58, 1.15, 0.008, 0x0c141a, { surface: 'satin' })
      for (let row = 0; row < 11; row++) for (let i = 0; i < 7; i++) if (d.rng() < 0.82) at.box(-0.34 + i * 0.08, 0.55 + row * 0.098, 0.378, 0.062, 0.062, 0.006, pick(d.rng, [0x4b5158, 0x5a3b32, 0x32506b, 0x6b6a52]))
      at.box(0.32, 1.25, 0.378, 0.18, 0.13, 0.008, 0x4fb8c8, { surface: 'glow', power: 0.5 })
      for (let i = 0; i < 3; i++) led(d, at, 0.27 + i * 0.05, 1.15, 0.383, i === 2 ? 'activity' : 'power')
    },
  },
]

export const rackType = (id: string) => rackTypes.find((r) => r.id === id)!

/** A run of racks side by side along x, centred on the origin, mostly of one family with the odd one out. */
export function rackRow(d: Draw, at: Kit, count: number, kinds: string[]) {
  const main = rackType(pick(d.rng, kinds))
  const chosen = Array.from({ length: count }, () => (d.rng() < 0.65 ? main : rackType(pick(d.rng, kinds))))
  const width = chosen.reduce((sum, r) => sum + r.width + 0.03, -0.03)
  let x = -width / 2
  for (const r of chosen) {
    r.draw(d, at.at(x + r.width / 2, 0, 0))
    x += r.width + 0.03
  }
  return width
}

/** A ladder tray of cables over a run of racks. */
export function cableTray(d: Draw, at: Kit, length: number, y = 2.62) {
  for (const z of [-0.16, 0.16]) at.box(0, y, z, length, 0.045, 0.022, 0x777d82, { surface: 'metal' })
  for (let x = -length / 2; x <= length / 2; x += 0.22) at.box(x, y - 0.01, 0, 0.032, 0.018, 0.32, 0x777d82, { surface: 'metal' })
  const colors = [0x2f6fb0, 0xb08a2a, 0x8b9197, 0x17191c, pick(d.rng, [0x9c3f2c, 0x3f6b4f, 0x6b5b8c])]
  const n = Math.max(1, Math.round(length / 0.4)), step = length / n
  colors.forEach((c, i) => {
    for (let k = 0; k < n; k++) {
      const x = -length / 2 + (k + 0.5) * step
      at.box(x, y + 0.02 + (i % 2) * 0.026 + Math.sin(x * 2.3 + i * 4) * 0.008, -0.1 + i * 0.048, step + 0.02, 0.024, 0.024, c, { turn: Math.sin(x * 3 + i) * 0.04 })
    }
  })
  for (const x of [-length / 2 + 0.2, length / 2 - 0.2]) for (const z of [-0.16, 0.16]) at.box(x, y + 0.045, z, 0.014, 0.55, 0.014, 0x5b6065, { surface: 'metal' })
}

/** A floor-standing cooling unit. */
export function cooling(d: Draw, at: Kit) {
  at.box(0, 0, 0, 1.3, 1.95, 0.7, 0x9aa09f, { surface: 'satin' })
  at.box(0, 1.95, 0, 1.12, 0.08, 0.56, 0x6b7173, { surface: 'metal' })
  for (let i = 0; i < 15; i++) at.box(0, 0.16 + i * 0.062, 0.355, 1.1, 0.028, 0.012, 0x2a3033, { surface: 'metal' })
  at.box(-0.22, 1.35, 0.358, 0.42, 0.22, 0.01, 0x14191c, { surface: 'satin' })
  led(d, at, -0.3, 1.45, 0.366, 'power', 0x6ab8ff, 0.14, 0.05)
  led(d, at, -0.1, 1.45, 0.366, 'power', 0x4fd185, 0.04, 0.05)
  for (let i = 0; i < 10; i++) at.box(0.35 + Math.cos(i * 0.628) * 0.13, 1.42 + Math.sin(i * 0.628) * 0.13, 0.358, 0.09, 0.03, 0.012, 0x4b5156, { surface: 'metal', roll: i * 0.628 + 1.57 })
  return facing(at)
}

export function battery(d: Draw, at: Kit) {
  at.box(0, 0, 0, 0.8, 1.2, 0.65, 0x1f2428, { surface: 'metal' })
  at.box(0, 0.88, 0.33, 0.45, 0.18, 0.01, 0x0d1412, { surface: 'satin' })
  led(d, at, -0.09, 0.97, 0.338, 'power', 0x4fd185, 0.19, 0.04)
  for (let i = 0; i < 8; i++) at.box(0, 0.12 + i * 0.065, 0.33, 0.62, 0.022, 0.008, 0x0b0d0f)
}
