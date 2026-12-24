import * as THREE from 'three'
import type { Company } from './company'
import { Kit, panel } from './kit'
import { codeScreen, logScreen, painted, screenMaterial, sign } from './textures'
import type { Led } from './servers'

/**
 * Furniture and fittings the room templates are made of. Each is drawn around its own origin on the floor, facing +z,
 * so it can be put anywhere with `kit.at(x, 0, z, turn)`.
 */
export type Light = { at: THREE.Vector3; color: number; power: number; reach: number }

export type Draw = {
  kit: Kit
  /** Where pictures, screens and glass go. */
  group: THREE.Group
  rng: () => number
  company: Company
  /** Lights a room asks for. The scene decides how many it can afford. */
  lights: Light[]
  /** Blinking lights on equipment, drawn together by the scene. */
  leds: Led[]
}

export const pick = <T>(rng: () => number, list: readonly T[]) => list[Math.floor(rng() * list.length)]

/** Which way a builder faces, in radians. */
export function facing(at: Kit) {
  const a = at.point(0, 0, 0), b = at.point(0, 0, 1)
  return Math.atan2(b.x - a.x, b.z - a.z)
}

export function picture(d: Draw, at: Kit, x: number, y: number, z: number, w: number, h: number, material: THREE.Material, yaw = 0, tilt = 0) {
  return panel(d.group, w, h, material, at.point(x, y, z), facing(at) + yaw, tilt)
}

export function light(d: Draw, at: Kit, x: number, y: number, z: number, color: number, power: number, reach: number) {
  d.lights.push({ at: at.point(x, y, z), color, power, reach })
}

export function led(d: Draw, at: Kit, x: number, y: number, z: number, kind: Led['kind'] = 'activity', color = 0x4fd185, w = 0.014, h = 0.01) {
  d.leds.push({ position: at.point(x, y, z), turn: facing(at), w, h, kind, color, phase: d.rng() * 100 })
}

// Screens are painted once and shared: a canvas each would cost memory and upload time for no visible gain.
const shared = new Map<string, THREE.Texture>()
function once(key: string, make: () => THREE.Texture) {
  let texture = shared.get(key)
  if (!texture) shared.set(key, (texture = make()))
  return texture
}

function page(name: string) {
  return once(`page:${name}`, () => {
    const texture = new THREE.TextureLoader().load(`/night/page-${name}.webp`)
    texture.colorSpace = THREE.SRGBColorSpace
    return texture
  })
}

/** The app's mark, as in public/mark-dark.svg. */
const MARK: [string, string][] = [
  ['M5 14C25 14 32 26 38 44C44 63 47 73 53 90C40 90 33 82 27 65C20 44 18 27 5 14Z', '#f6f5f1'],
  ['M5 14C25 14 32 26 38 44C44 63 47 73 53 90C44 74 38 62 32 46C25 28 18 18 5 14Z', '#86c2a2'],
  ['M53 90C57 58 67 28 96 10C87 34 80 68 53 90Z', '#86c2a2'],
  ['M53 90C60 70 70 38 96 10C87 34 80 68 53 90Z', '#63bd96'],
]

function signIn() {
  return painted(384, 240, (g, w, h) => {
    g.fillStyle = '#171a18'
    g.fillRect(0, 0, w, h)
    g.save()
    g.translate(w / 2 - 36, 26)
    g.scale(0.72, 0.72)
    for (const [path, colour] of MARK) {
      g.fillStyle = colour
      g.fill(new Path2D(path))
    }
    g.restore()
    g.textAlign = 'center'
    g.fillStyle = '#f6f5f1'
    g.font = "700 30px 'Source Sans 3 Variable', sans-serif"
    g.fillText('Veyra Labs', w / 2, 138)
    g.strokeStyle = '#4a524d'
    g.strokeRect(w / 2 - 80, 158, 160, 26)
    g.fillStyle = '#86c2a2'
    g.fillRect(w / 2 - 80, 194, 160, 26)
    g.fillStyle = '#12211a'
    g.font = "700 16px 'Source Sans 3 Variable', sans-serif"
    g.fillText('Sign in', w / 2, 213)
  }).texture
}

export function screenTexture(rng: () => number) {
  const n = Math.floor(rng() * 10)
  // Some idle screens are left on a page of the app, or waiting at its sign-in.
  if (n === 6 || n === 7 || n === 8) return page(['today', 'skills', 'problems'][n - 6])
  if (n === 9) return once('sign-in', signIn)
  if (n === 0) return once('code4', () => codeScreen(4).texture)
  if (n === 1) return once('code11', () => codeScreen(11).texture)
  if (n === 2) return once('log1', () => logScreen('journalctl -f', 2).texture)
  if (n === 3) return once('log2', () => logScreen('access.log', 9).texture)
  if (n === 4) return once('graphs', () => graphs('#6fbf8a', 'load · last hour'))
  return once('traffic', () => graphs('#6ab8ff', 'network · eth0'))
}

/** A lit screen for a wall, showing one of the shared pictures. */
export const screenGlowMaterial = (d: Draw) => screenMaterial(screenTexture(d.rng), 1.1)

/** Releases the shared screens when the scene goes. */
export function disposeScreens() {
  shared.forEach((texture) => texture.dispose())
  shared.clear()
}

function graphs(ink: string, title: string) {
  return painted(512, 300, (g, w, h) => {
    g.fillStyle = '#0c1210'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#8fa398'
    g.font = "600 17px 'Source Sans 3 Variable', sans-serif"
    g.fillText(title, 14, 22)
    g.strokeStyle = '#1f2b27'
    for (let y = 60; y < h; y += 46) g.fillRect(12, y, w - 24, 1)
    for (let line = 0; line < 3; line++) {
      g.strokeStyle = ink
      g.globalAlpha = 1 - line * 0.3
      g.lineWidth = 3
      g.beginPath()
      for (let x = 0; x <= 40; x++) {
        const y = 90 + line * 66 + Math.sin(x * 0.7 + line * 2) * 14 + Math.sin(x * 1.9 + line) * 9
        if (x) g.lineTo(12 + x * 12.2, y)
        else g.moveTo(12, y)
      }
      g.stroke()
    }
    g.globalAlpha = 1
  }).texture
}

// ---------------------------------------------------------------- desks and seats

export function monitor(d: Draw, at: Kit, x: number, y: number, z: number, yaw = 0, w = 0.62, h = 0.37) {
  const stand = at.at(x, y, z, yaw)
  stand.box(0, 0, 0, 0.22, 0.018, 0.16, 0x1a1d20, { surface: 'metal' })
  stand.box(0, 0.018, -0.03, 0.045, 0.17, 0.03, 0x1a1d20, { surface: 'metal' })
  stand.box(0, 0.11, 0, w + 0.03, h + 0.03, 0.03, 0x121416, { surface: 'satin' })
  const material = d.rng() < 0.22 ? new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.18, metalness: 0.4 }) : screenMaterial(screenTexture(d.rng), 1.2)
  picture(d, stand, 0, 0.125 + h / 2, 0.017, w, h, material)
  stand.uses?.add(stand, 'Screen', 'Switch it off', [0, 0.125 + h / 2, 0.02, w, h, 0.05], { motion: { show: true }, sound: 'desk-lamp', parts: (off) => off.box(0, 0.125, 0.019, w, h, 0.004, 0x07090b, { surface: 'satin' }) })
}

export function laptop(d: Draw, at: Kit, x: number, y: number, z: number, yaw = 0, open = true) {
  const l = at.at(x, y, z, yaw)
  l.box(0, 0, 0, 0.36, 0.018, 0.25, 0x6d7378, { surface: 'metal' })
  if (!open) return
  for (let row = 0; row < 4; row++) for (let key = 0; key < 11; key++) l.box(-0.14 + key * 0.028, 0.018, -0.07 + row * 0.03, 0.022, 0.005, 0.022, 0x23262a)
  l.box(0, 0.018, 0.075, 0.11, 0.002, 0.065, 0x565c61, { surface: 'metal' })
  l.box(0, 0.016, -0.14, 0.36, 0.24, 0.012, 0x6d7378, { surface: 'metal', tilt: -0.24 })
  picture(d, l, 0, 0.137, -0.1315, 0.32, 0.2, screenMaterial(screenTexture(d.rng), 1), 0, -0.24)
  l.uses?.add(l, 'Laptop', 'Read the tickets and alerts', [0, 0.13, -0.08, 0.38, 0.28, 0.3], { opens: 'laptop' })
}

export function keyboard(at: Kit, x: number, y: number, z: number, yaw = 0) {
  const k = at.at(x, y, z, yaw)
  k.box(0, 0, 0, 0.46, 0.02, 0.16, 0x23262a, { surface: 'satin' })
  for (let row = 0; row < 4; row++) for (let key = 0; key < 13; key++) k.box(-0.2 + key * 0.033, 0.02, -0.05 + row * 0.033, 0.026, 0.01, 0.025, 0x3c4147, { jitter: 0.2 })
  k.box(0.34, 0, 0.01, 0.065, 0.03, 0.1, 0x2a2e33, { surface: 'satin' })
}

export function mug(at: Kit, x: number, y: number, z: number, color: number) {
  at.box(x, y, z, 0.08, 0.095, 0.08, color, { surface: 'satin' })
  at.box(x, y + 0.088, z, 0.058, 0.009, 0.058, 0x2b170c, { surface: 'satin' })
  at.box(x + 0.053, y + 0.022, z, 0.018, 0.05, 0.022, color, { surface: 'satin' })
}

export function papers(d: Draw, at: Kit, x: number, y: number, z: number, count = 4) {
  for (let i = 0; i < count; i++) at.box(x + (d.rng() - 0.5) * 0.05, y + i * 0.004, z + (d.rng() - 0.5) * 0.05, 0.21, 0.004, 0.29, 0xb9b8ae, { turn: (d.rng() - 0.5) * 0.6, jitter: 0.1 })
}

/** The small things that make a surface look used. A different handful each time. */
export function clutter(d: Draw, at: Kit, x: number, y: number, z: number, w: number) {
  const spots = [-0.4, -0.2, 0.2, 0.4].map((f) => x + f * w)
  for (const u of spots) {
    const roll = d.rng()
    const depth = z + (d.rng() - 0.5) * 0.18
    if (roll < 0.14) mug(at, u, y, depth, pick(d.rng, [0xc9c5b8, d.company.accent, 0x9c3f2c, 0x3b6478]))
    else if (roll < 0.28) papers(d, at, u, y, depth, 2 + Math.floor(d.rng() * 5))
    else if (roll < 0.38) for (let i = 0; i < 3; i++) at.box(u, y + i * 0.042, depth, 0.15, 0.04, 0.21, pick(d.rng, [0x32506b, 0x6a3b32, 0x43604a, 0x8a7a52]), { turn: (d.rng() - 0.5) * 0.4 })
    else if (roll < 0.46) {
      at.box(u, y, depth, 0.09, 0.1, 0.09, 0x8c5a3c)
      for (let i = 0; i < 9; i++) at.box(u + (d.rng() - 0.5) * 0.1, y + 0.1 + d.rng() * 0.08, depth + (d.rng() - 0.5) * 0.1, 0.05, 0.04, 0.05, 0x3f7a4a, { jitter: 0.4, turn: d.rng() * 3 })
    } else if (roll < 0.52) {
      at.box(u, y, depth, 0.09, 0.2, 0.09, pick(d.rng, [0x2f5c8a, 0x9c3f2c, 0x31513a]), { surface: 'metal' })
      at.box(u, y + 0.2, depth, 0.04, 0.03, 0.04, 0xaeb2b5, { surface: 'metal' })
    } else if (roll < 0.58) at.box(u, y, depth, 0.12, 0.012, 0.23, 0x14171b, { surface: 'metal', turn: (d.rng() - 0.5) * 0.8 })
  }
}

export type DeskStyle = 'plank' | 'white' | 'bench' | 'standing'

/** A desk with what someone left on it. */
export function desk(d: Draw, at: Kit, style: DeskStyle = 'plank', w = 1.6) {
  const h = style === 'standing' ? 1.05 : 0.73
  const { wood, woodDark, metal } = d.company
  if (style === 'white') at.box(0, h, 0, w, 0.04, 0.78, 0xbfc0b8, { surface: 'satin' })
  else for (let i = 0; i < 5; i++) at.box(0, h, -0.31 + i * 0.156, w, 0.045, 0.152, style === 'bench' ? woodDark : wood, { surface: 'satin', jitter: 0.14 })
  for (const x of [-w / 2 + 0.09, w / 2 - 0.09]) {
    if (style === 'bench') at.box(x, 0, 0, 0.07, h, 0.7, woodDark)
    else {
      for (const z of [-0.29, 0.29]) at.box(x, 0, z, 0.055, h, 0.055, metal, { surface: 'metal' })
      at.box(x, 0, 0, 0.08, 0.035, 0.76, metal, { surface: 'metal' })
    }
  }
  at.box(0, h * 0.55, -0.34, w - 0.2, h * 0.32, 0.022, style === 'white' ? 0x9a9d96 : metal, { surface: 'satin' })
  const top = h + 0.045
  const setup = Math.floor(d.rng() * 4)
  if (setup === 0) { monitor(d, at, -0.34, top, -0.18, 0.22); monitor(d, at, 0.34, top, -0.18, -0.22) }
  else if (setup === 1) monitor(d, at, 0, top, -0.2, (d.rng() - 0.5) * 0.2, 0.86, 0.42)
  else if (setup === 2) { monitor(d, at, -0.2, top, -0.18, 0.1); laptop(d, at, 0.45, top, -0.05, -0.35) }
  else laptop(d, at, (d.rng() - 0.5) * 0.3, top, -0.02, (d.rng() - 0.5) * 0.5)
  if (setup !== 3) keyboard(at, -0.06, top, 0.14, (d.rng() - 0.5) * 0.12)
  clutter(d, at, 0, top, 0.08, w - 0.2)
  if (d.rng() < 0.45) lamp(d, at, (d.rng() < 0.5 ? -1 : 1) * (w / 2 - 0.16), top, -0.22, d.rng() < 0.55)
  // The computer underneath, and its cables.
  if (d.rng() < 0.7) {
    const x = (d.rng() < 0.5 ? -1 : 1) * (w / 2 - 0.3)
    at.box(x, 0.03, -0.12, 0.2, 0.44, 0.44, 0x1c1f23, { surface: 'satin' })
    for (let i = 0; i < 5; i++) at.box(x, 0.09 + i * 0.035, 0.102, 0.13, 0.012, 0.006, 0x0b0d0f)
    led(d, at, x - 0.05, 0.43, 0.105, 'power', 0x57b7ff, 0.016, 0.016)
  }
}

export function lamp(d: Draw, at: Kit, x: number, y: number, z: number, on: boolean) {
  const green = d.company.accent
  at.box(x, y, z, 0.15, 0.022, 0.15, green, { surface: 'metal' })
  at.box(x, y + 0.02, z, 0.025, 0.31, 0.025, green, { surface: 'metal' })
  at.box(x, y + 0.32, z + 0.07, 0.025, 0.025, 0.16, green, { surface: 'metal' })
  at.box(x, y + 0.29, z + 0.15, 0.19, 0.08, 0.15, green, { surface: 'metal' })
  at.box(x, y + 0.282, z + 0.15, 0.14, 0.01, 0.1, on ? 0xffd9a0 : 0x444444, on ? { surface: 'glow', power: 1.3 } : {})
  if (on) light(d, at, x, y + 0.25, z + 0.15, 0xffac5c, 2.2, 2.6)
}

export function chair(d: Draw, at: Kit, color = d.company.fabric) {
  if (at.uses) at.uses.add(at, 'Chair', 'Give it a spin', [0, 0.65, 0.05, 0.56, 1.05, 0.56], { motion: { spin: true }, parts: (seat) => seatOf(d, seat, color) })
  else seatOf(d, at, color)
}

function seatOf(d: Draw, at: Kit, color: number) {
  for (let i = 0; i < 5; i++) {
    const leg = at.at(0, 0, 0, (i / 5) * Math.PI * 2)
    leg.box(0, 0.05, 0.16, 0.05, 0.035, 0.32, 0x1b1e21, { surface: 'metal' })
    leg.box(0, 0, 0.31, 0.055, 0.05, 0.055, 0x0d0f11)
  }
  at.box(0, 0.08, 0, 0.055, 0.36, 0.055, 0x8a9096, { surface: 'metal' })
  at.box(0, 0.44, 0, 0.48, 0.085, 0.47, color, { jitter: 0.06 })
  at.box(0, 0.5, 0.23, 0.07, 0.3, 0.045, 0x1b1e21, { surface: 'metal' })
  at.box(0, 0.66, 0.27, 0.44, 0.52, 0.075, color)
  if (d.rng() < 0.6) for (const side of [-0.27, 0.27]) {
    at.box(side, 0.5, 0.04, 0.035, 0.16, 0.045, 0x1b1e21, { surface: 'metal' })
    at.box(side, 0.65, 0.01, 0.07, 0.03, 0.28, 0x15181a, { surface: 'satin' })
  }
  if (d.rng() < 0.18) {
    const coat = pick(d.rng, [0x5b3f2c, 0x35465a, 0x5d5a3a, 0x6b3430])
    at.box(0, 0.82, 0.29, 0.52, 0.4, 0.12, coat, { jitter: 0.08 })
    for (const side of [-0.29, 0.29]) at.box(side, 0.58, 0.28, 0.08, 0.48, 0.1, coat)
  }
}

export function stool(at: Kit, color = 0x23262a) {
  if (at.uses) at.uses.add(at, 'Stool', 'Give it a spin', [0, 0.35, 0, 0.4, 0.7, 0.4], { motion: { spin: true }, parts: (seat) => stoolOf(seat, color) })
  else stoolOf(at, color)
}

function stoolOf(at: Kit, color: number) {
  at.box(0, 0.5, 0, 0.34, 0.06, 0.34, color, { surface: 'satin' })
  for (const x of [-0.12, 0.12]) for (const z of [-0.12, 0.12]) at.box(x, 0, z, 0.035, 0.5, 0.035, 0x8b9197, { surface: 'metal' })
  at.box(0, 0.18, 0.12, 0.27, 0.025, 0.025, 0x8b9197, { surface: 'metal' })
}

export function sofa(d: Draw, at: Kit, seats = 2) {
  const w = seats * 0.72 + 0.4, color = d.company.fabric
  for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) for (const z of [-0.28, 0.28]) at.box(x, 0, z, 0.07, 0.1, 0.07, 0x2b1f16)
  at.box(0, 0.1, 0, w, 0.24, 0.82, color)
  for (let i = 0; i < seats; i++) {
    const x = -((seats - 1) * 0.72) / 2 + i * 0.72
    at.box(x, 0.34, 0.07, 0.69, 0.14, 0.64, color, { jitter: 0.12 })
    at.box(x, 0.45, -0.29, 0.69, 0.46, 0.2, color, { tilt: -0.12, jitter: 0.12 })
  }
  for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) at.box(x, 0.1, 0, 0.2, 0.55, 0.84, color)
  if (d.rng() < 0.75) at.box(w / 2 - 0.42, 0.48, -0.05, 0.34, 0.3, 0.13, d.company.fabric2, { roll: 0.2, tilt: -0.3 })
  if (d.rng() < 0.4) {
    const folds = d.company.fabric2
    for (let i = 0; i < 7; i++) for (let j = 0; j < 6; j++) at.box(-w / 2 + 0.3 + i * 0.085, 0.475 + Math.sin(i * 1.3 + j) * 0.018, -0.14 + j * 0.095, 0.09, 0.04, 0.1, (i + j) % 4 === 0 ? 0xb4a68a : folds, { jitter: 0.12 })
  }
}

/** A round or square table on a single foot or four legs. */
export function table(d: Draw, at: Kit, w: number, depth: number, h = 0.73, round = false) {
  if (round) {
    const r = w / 2
    for (let z = -r + 0.07; z < r; z += 0.14) at.box(0, h, z, 2 * Math.sqrt(Math.max(0, r * r - z * z)), 0.045, 0.139, d.company.wood, { surface: 'satin', jitter: 0.1 })
    at.box(0, 0, 0, 0.11, h, 0.11, d.company.metal, { surface: 'metal' })
    at.box(0, 0, 0, r, 0.035, 0.09, d.company.metal, { surface: 'metal' })
    at.box(0, 0, 0, 0.09, 0.035, r, d.company.metal, { surface: 'metal' })
    return
  }
  const boards = Math.max(2, Math.round(depth / 0.16))
  for (let i = 0; i < boards; i++) at.box(0, h, -depth / 2 + (i + 0.5) * (depth / boards), w, 0.045, depth / boards - 0.004, d.company.wood, { surface: 'satin', jitter: 0.12 })
  for (const x of [-w / 2 + 0.07, w / 2 - 0.07]) for (const z of [-depth / 2 + 0.07, depth / 2 - 0.07]) at.box(x, 0, z, 0.055, h, 0.055, d.company.metal, { surface: 'metal' })
}

// ---------------------------------------------------------------- storage

const spines = [0x6a3b32, 0x32506b, 0x43604a, 0x8a7a52, 0x4a4458, 0x9b9689, 0xb5651f, 0x274b4a]

export function bookshelf(d: Draw, at: Kit, w = 1.3, levels = 5) {
  at.uses?.add(at, 'Bookshelf', 'Pull out a book', [0.1, 1.0, 0.16, 0.3, 0.34, 0.12], { motion: { slide: [0, 0, 0.16] }, seconds: 6, sound: 'bookshelf', parts: (book) => book.box(0.1, 0.87, 0.03, 0.06, 0.3, 0.27, 0xa8442f, { surface: 'satin' }) })
  const h = levels * 0.42 + 0.08
  for (const x of [-w / 2, w / 2]) at.box(x, 0, 0, 0.045, h, 0.36, d.company.woodDark)
  at.box(0, 0, -0.17, w, h, 0.022, d.company.woodDark, { jitter: 0.02 })
  for (let level = 0; level < levels; level++) {
    const y = 0.06 + level * 0.42
    at.box(0, y - 0.05, 0, w, 0.045, 0.36, d.company.wood)
    let x = -w / 2 + 0.06
    while (x < w / 2 - 0.14) {
      const roll = d.rng()
      if (roll < 0.06) x += 0.16
      else if (roll < 0.12) {
        const bw = 0.16 + d.rng() * 0.14
        at.box(x + bw / 2, y, 0.02, bw, 0.14 + d.rng() * 0.12, 0.24, pick(d.rng, [0x8a6a45, 0x3c4147, d.company.accent]))
        x += bw + 0.02
      } else {
        const bw = 0.03 + d.rng() * 0.05, bh = 0.22 + d.rng() * 0.11
        at.box(x + bw / 2, y, 0.02, bw, bh, 0.25, pick(d.rng, spines), { jitter: 0.2 })
        at.box(x + bw / 2, y + bh * 0.7, 0.147, bw * 0.8, 0.018, 0.005, 0xc2b280)
        x += bw + 0.004
      }
    }
  }
  at.box(0, h, 0, w + 0.06, 0.045, 0.38, d.company.wood)
  if (d.rng() < 0.4) for (let i = 0; i < 30; i++) {
    const fall = d.rng()
    at.box(w * 0.3 + (d.rng() - 0.5) * 0.36, h + 0.2 - fall * fall * 0.6, 0.05 + d.rng() * 0.17, 0.07, 0.045, 0.07, 0x44804f, { jitter: 0.45, turn: d.rng() * 3 })
  }
}

/** Open metal shelving loaded with boxes and spares. */
export function shelving(d: Draw, at: Kit, w = 1.4, h = 2) {
  let pulled = false
  for (const x of [-w / 2, w / 2]) for (const z of [-0.24, 0.24]) at.box(x, 0, z, 0.04, h, 0.04, 0x6b7173, { surface: 'metal' })
  for (let y = 0.15; y < h; y += 0.6) {
    at.box(0, y, 0, w, 0.03, 0.52, 0x777d82, { surface: 'metal' })
    let x = -w / 2 + 0.05
    while (x < w / 2 - 0.2) {
      const bw = 0.2 + d.rng() * 0.3
      const fit = Math.min(bw, w / 2 - x - 0.05)
      const roll = d.rng()
      const mid = x + fit / 2
      if (roll < 0.4) {
        const bh = 0.16 + d.rng() * 0.22
        const turn = (d.rng() - 0.5) * 0.12
        const carton = (k: Kit) => {
          k.box(mid, y + 0.03, 0, fit, bh, 0.42, 0x8a6a45, { jitter: 0.18, turn })
          k.box(mid, y + 0.03 + bh * 0.4, 0.215, fit * 0.4, bh * 0.25, 0.004, 0xc9c5b8)
        }
        // One at hand height comes out.
        if (at.uses && !pulled && y > 0.5 && y < 1.4) {
          pulled = true
          at.uses.add(at, 'Box of spares', 'Pull it out', [mid, y + 0.03 + bh / 2, 0.2, fit, bh, 0.12], { motion: { slide: [0, 0, 0.3] }, parts: carton, sound: 'bookshelf' })
        } else carton(at)
      } else if (roll < 0.58) {
        for (let i = 0; i < 1 + d.rng() * 3; i++) at.box(mid, y + 0.03 + i * 0.075, 0, fit, 0.068, 0.4, 0x3a3f44, { surface: 'metal', jitter: 0.25 })
        led(d, at, mid - fit * 0.3, y + 0.065, 0.202, 'power', 0xe6b04a)
      } else if (roll < 0.72) {
        // A coil of cable.
        const hue = pick(d.rng, [0x2f6fb0, 0xb08a2a, 0x17191c, 0x8b9197, 0x9c3f2c])
        for (let i = 0; i < 16; i++) at.box(mid + Math.cos(i * 0.4) * 0.12, y + 0.03 + i * 0.002, Math.sin(i * 0.4) * 0.12, 0.06, 0.018, 0.018, hue, { turn: -i * 0.4 + 1.57 })
      } else if (roll < 0.85) at.box(mid, y + 0.03, 0, fit, 0.2 + d.rng() * 0.1, 0.4, pick(d.rng, [0x32506b, 0x4b5158, 0x6b3430]), { surface: 'satin' })
      x += fit + 0.05
    }
  }
}

export function cabinet(d: Draw, at: Kit, w = 0.9, h = 1.2, color = 0x6b7173) {
  at.box(0, 0, 0, w, h, 0.5, color, { surface: 'satin' })
  const doors = Math.max(1, Math.round(w / 0.45))
  for (let i = 0; i < doors; i++) {
    const x = -w / 2 + (i + 0.5) * (w / doors), wide = w / doors - 0.025
    const door = (leaf: Kit) => {
      leaf.box(x, 0.05, 0.262, wide, h - 0.1, 0.018, color, { surface: 'metal', jitter: 0.08 })
      leaf.box(x + w / doors / 2 - 0.08, h * 0.55, 0.278, 0.025, 0.12, 0.018, 0xaeb2b5, { surface: 'metal' })
    }
    if (i || !at.uses) { door(at); continue }
    at.box(x, 0.06, 0.2505, wide - 0.02, h - 0.12, 0.002, 0x0e1012)
    for (let y = 0.28; y < h - 0.2; y += 0.3) at.box(x, y, 0.253, wide - 0.05, 0.02, 0.002, 0x6b7173)
    at.uses.add(at, 'Cabinet', 'Open it', [x, h / 2, 0.27, wide, h - 0.1, 0.08], { motion: { swing: [x - wide / 2, 0.265, -1.8] }, parts: door, sound: 'bin' })
  }
  if (d.rng() < 0.5) clutter(d, at, 0, h, 0, w)
}

export function drawers(at: Kit, w = 0.45, count = 4, color = 0x8d9290) {
  at.box(0, 0, 0, w, count * 0.3 + 0.06, 0.55, color, { surface: 'satin' })
  const top = (count - 1) * 0.3 + 0.05
  if (at.uses) {
    at.box(0, top + 0.01, 0.276, w - 0.07, 0.25, 0.006, 0x101214)
    at.uses.add(at, 'Drawer', 'Open it', [0, top + 0.14, 0.27, w, 0.3, 0.1], {
      motion: { slide: [0, 0, 0.32] }, sound: 'bin',
      parts: (tray) => {
        tray.box(0, top, 0.284, w - 0.05, 0.27, 0.016, color, { surface: 'metal' })
        tray.box(0, top + 0.17, 0.3, 0.14, 0.022, 0.018, 0xaeb2b5, { surface: 'metal' })
        tray.box(0, top + 0.02, 0.12, w - 0.09, 0.012, 0.31, 0x2a2e33)
        for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) tray.box(x, top + 0.02, 0.12, 0.012, 0.18, 0.31, color, { surface: 'metal' })
        for (let i = 0; i < 6; i++) tray.box(-w / 2 + 0.1 + i * 0.045, top + 0.035, 0.12, 0.03, 0.13, 0.22, i % 2 ? 0xc9b98a : 0xb9b8ae)
      },
    })
  }
  for (let i = 0; i < count - (at.uses ? 1 : 0); i++) {
    at.box(0, 0.05 + i * 0.3, 0.278, w - 0.05, 0.27, 0.012, color, { surface: 'metal', jitter: 0.06 })
    at.box(0, 0.22 + i * 0.3, 0.292, 0.14, 0.022, 0.014, 0x23262a, { surface: 'metal' })
  }
}

export function carton(d: Draw, at: Kit, w: number, h: number, depth: number) {
  at.box(0, 0, 0, w, h, depth, 0x8a6a45, { jitter: 0.15 })
  at.box(0, h, 0, w * 0.2, 0.004, depth + 0.004, 0xb49a6c, { surface: 'satin' })
  if (d.rng() < 0.7) at.box(w * 0.18, h * 0.35, depth / 2 + 0.003, w * 0.32, h * 0.3, 0.004, 0xc9c5b8)
}

export function stack(d: Draw, at: Kit, count = 3) {
  let y = 0
  for (let i = 0; i < count; i++) {
    const w = 0.55 - i * 0.07 + d.rng() * 0.08, h = 0.22 + d.rng() * 0.18
    carton(d, at.at((d.rng() - 0.5) * 0.08, y, 0, (d.rng() - 0.5) * 0.4), w, h, w * 0.85)
    y += h
  }
}

// ---------------------------------------------------------------- living things and comforts

/** Long leaves in rings round a stem, drooping more the lower they hang: reads as a plant from an arm's length. */
export function foliage(at: Kit, rng: () => number, height: number, spread = 0.4) {
  const low = 0.62, rings = 9
  for (let ring = 0; ring < rings; ring++) {
    const up = ring / (rings - 1), y = low + (height - low) * up
    const length = spread * (1 - up * 0.55)
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + ring * 0.9 + rng() * 0.4, long = length * (0.75 + rng() * 0.4)
      const droop = 0.55 - up * 1.3 + (rng() - 0.5) * 0.3
      const color = rng() < 0.3 ? 0x56905a : 0x35663f
      // Narrow at the stem and at the tip, broad between.
      for (const [from, to, w] of [[0, 0.35, 0.035], [0.3, 0.75, 0.095], [0.72, 1, 0.05]]) {
        const reach = (from + to) / 2 * long
        const out = 0.02 + reach * Math.cos(droop)
        at.box(Math.sin(a) * out, y - reach * Math.sin(droop), Math.cos(a) * out, w, 0.012, (to - from) * long, color, { jitter: 0.25, turn: a, tilt: droop })
      }
    }
  }
}

export function plant(d: Draw, at: Kit, height = 1.4) {
  const kind = Math.floor(d.rng() * 3)
  const pot = pick(d.rng, [0x8c5a3c, 0x3d4447, 0xa8a79e, d.company.accent])
  at.box(0, 0, 0, 0.38, 0.36, 0.38, pot)
  at.box(0, 0.36, 0, 0.43, 0.05, 0.43, pot, { jitter: 0.1 })
  at.box(0, 0.405, 0, 0.33, 0.012, 0.33, 0x2a1d14)
  if (kind === 0) {
    at.box(0, 0.4, 0, 0.05, height * 0.55, 0.05, 0x4c3a25)
    foliage(at, d.rng, height, 0.34)
  } else if (kind === 1) {
    // Tall blades.
    for (let i = 0; i < 26; i++) {
      const h = height * (0.35 + d.rng() * 0.45)
      at.box((d.rng() - 0.5) * 0.22, 0.4, (d.rng() - 0.5) * 0.22, 0.055, h, 0.016, d.rng() < 0.4 ? 0x6f8f3f : 0x3f6b43, { turn: d.rng() * 3, tilt: (d.rng() - 0.5) * 0.3, roll: (d.rng() - 0.5) * 0.3, jitter: 0.25 })
    }
  } else {
    // Broad leaves on stems.
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + d.rng(), h = height * (0.3 + d.rng() * 0.5)
      at.box(Math.cos(a) * 0.07, 0.4, Math.sin(a) * 0.07, 0.022, h, 0.022, 0x4c6a35)
      at.box(Math.cos(a) * 0.19, 0.4 + h - 0.03, Math.sin(a) * 0.19, 0.27, 0.025, 0.19, 0x3f7a4a, { turn: -a, roll: -0.3, jitter: 0.3 })
    }
  }
}

export function coffeeBar(d: Draw, at: Kit, w = 1.8) {
  at.box(0, 0, 0, w, 0.86, 0.6, d.company.woodDark, { surface: 'satin' })
  at.box(0, 0.86, 0.02, w + 0.08, 0.055, 0.66, 0x8d8577, { surface: 'satin', jitter: 0.03 })
  const doors = Math.round(w / 0.6)
  for (let i = 0; i < doors; i++) {
    const x = -w / 2 + (i + 0.5) * (w / doors)
    at.box(x, 0.08, 0.304, w / doors - 0.04, 0.72, 0.014, d.company.wood, { surface: 'satin', jitter: 0.06 })
    at.box(x, 0.62, 0.32, 0.14, 0.022, 0.02, 0xa7a49a, { surface: 'metal' })
  }
  const m = -w / 2 + 0.35
  at.box(m, 0.915, -0.08, 0.38, 0.44, 0.32, 0x17191c, { surface: 'satin' })
  at.box(m, 1.13, 0.09, 0.32, 0.15, 0.05, 0x9aa0a4, { surface: 'metal' })
  at.box(m + 0.09, 1.19, 0.12, 0.028, 0.028, 0.008, 0xff5b3a, { surface: 'glow', power: 3 })
  mug(at, m, 0.93, 0.1, 0xc9c5b8)
  at.box(m, 0.915, 0.1, 0.24, 0.016, 0.14, 0x6d7378, { surface: 'metal' })
  for (let i = 0; i < 3; i++) mug(at, -w / 2 + 0.8 + i * 0.13, 0.915, -0.05 + d.rng() * 0.12, pick(d.rng, [0xc9c5b8, 0x3b6478, 0x9c3f2c, d.company.accent]))
  at.box(w / 2 - 0.3, 0.915, 0, 0.3, 0.055, 0.3, 0x6b4a33)
  for (const [u, v, c] of [[-0.05, -0.04, 0xc9791f], [0.06, 0.02, 0x9b2f23], [-0.01, 0.07, 0x8fa13a]]) at.box(w / 2 - 0.3 + u, 0.97, v, 0.085, 0.075, 0.085, c, { surface: 'satin', turn: d.rng() })
  light(d, at, m, 1.6, 0.35, 0xffb877, 1.8, 2.4)
}

export function fridge(d: Draw, at: Kit) {
  const color = pick(d.rng, [0xbfc1ba, 0x4b5158, d.company.accent])
  at.box(0, 0, -0.02, 0.68, 1.75, 0.62, color, { surface: 'satin' })
  at.box(0, 1.12, 0.296, 0.66, 0.63, 0.02, color, { surface: 'satin' })
  at.box(-0.26, 1.3, 0.33, 0.03, 0.26, 0.04, 0xaeb2b5, { surface: 'metal' })
  for (let i = 0; i < 6; i++) at.box(-0.1 + d.rng() * 0.35, 1.2 + d.rng() * 0.45, 0.31, 0.08, 0.09, 0.006, pick(d.rng, [0xd9b94a, 0xc9c7bc, 0x9cc47a]), { roll: (d.rng() - 0.5) * 0.3 })
  const door = (leaf: Kit) => {
    leaf.box(0, 0.06, 0.318, 0.66, 1.04, 0.05, color, { surface: 'satin' })
    leaf.box(-0.26, 0.75, 0.36, 0.03, 0.26, 0.04, 0xaeb2b5, { surface: 'metal' })
  }
  if (!at.uses) return door(at)
  // Lit inside: a few shelves of somebody else's food.
  at.box(0, 0.08, 0.292, 0.6, 1.0, 0.002, 0xdfeaf0, { surface: 'glow', power: 0.45 })
  for (const y of [0.35, 0.62, 0.89]) {
    at.box(0, y, 0.296, 0.6, 0.015, 0.006, 0x6b7378)
    for (let i = 0; i < 4; i++) at.box(-0.2 + i * 0.13, y + 0.015, 0.296, 0.07, 0.09 + (i % 2) * 0.06, 0.004, [0x9b2f23, 0x2f5c8a, 0x8fa13a, 0xc9791f][(i + Math.round(y * 10)) % 4])
  }
  at.uses.add(at, 'Fridge', 'Open it', [0, 0.6, 0.32, 0.66, 1.05, 0.1], { motion: { swing: [0.33, 0.33, 1.9] }, parts: door, sound: 'bin' })
}

export function vending(d: Draw, at: Kit) {
  at.uses?.add(at, 'Vending machine', 'Get a can', [0, 0.95, 0.36, 0.95, 1.8, 0.1], {
    motion: { show: true }, seconds: 6, sound: 'vending',
    parts: (can) => {
      can.box(-0.13, 0.22, 0.41, 0.13, 0.07, 0.07, 0xc9791f, { surface: 'metal' })
      can.box(-0.13, 0.19, 0.39, 0.5, 0.025, 0.09, 0x0b0d0f)
    },
  })
  const body = pick(d.rng, [0x23262a, 0x6b3430, 0x25405c])
  at.box(0, 0, 0, 0.95, 1.85, 0.72, body, { surface: 'satin' })
  at.box(-0.13, 0.5, 0.362, 0.6, 1.2, 0.008, 0x9fd0e0, { surface: 'glow', power: 0.16 })
  for (let row = 0; row < 5; row++) {
    at.box(-0.13, 0.54 + row * 0.23, 0.372, 0.58, 0.012, 0.01, 0xaeb2b5, { surface: 'metal' })
    for (let i = 0; i < 5; i++) if (d.rng() < 0.85) at.box(-0.36 + i * 0.115, 0.553 + row * 0.23, 0.374, 0.07, 0.11 + d.rng() * 0.05, 0.012, pick(d.rng, [0xc9791f, 0x9b2f23, 0x2f5c8a, 0x8fa13a, 0xd5d3c8]), { surface: 'satin' })
  }
  at.box(0.33, 1.05, 0.364, 0.2, 0.3, 0.008, 0x14181b, { surface: 'satin' })
  at.box(0.33, 1.27, 0.372, 0.12, 0.045, 0.004, 0x4fd185, { surface: 'glow', power: 1.6 })
  at.box(-0.13, 0.18, 0.366, 0.6, 0.2, 0.01, 0x0b0d0f)
  light(d, at, -0.1, 1.2, 0.8, 0x9fd0e0, 2.2, 3)
}

export function cooler(at: Kit) {
  at.uses?.add(at, 'Water cooler', 'Pour a cup', [0, 0.75, 0, 0.45, 1.45, 0.45], {
    motion: { show: true }, seconds: 8, sound: 'cooler',
    parts: (cup) => cup.box(0, 0.62, 0.24, 0.07, 0.1, 0.07, 0xe4e2d8),
  })
  at.box(0, 0, 0, 0.36, 0.95, 0.34, 0xbfc1ba, { surface: 'satin' })
  at.box(0, 0.95, 0, 0.26, 0.42, 0.26, 0x5f93b5, { surface: 'metal' })
  at.box(0, 1.37, 0, 0.14, 0.05, 0.14, 0x3d6f8f, { surface: 'satin' })
  at.box(-0.06, 0.75, 0.185, 0.04, 0.05, 0.035, 0x2f6fb0)
  at.box(0.06, 0.75, 0.185, 0.04, 0.05, 0.035, 0xb04a34)
}

export function printer(d: Draw, at: Kit) {
  at.box(0, 0, 0, 0.8, 0.6, 0.55, 0x2d3236, { surface: 'satin' })
  at.box(0, 0.6, 0, 0.66, 0.3, 0.5, 0xa9aba4, { surface: 'satin' })
  at.box(0, 0.9, -0.04, 0.62, 0.05, 0.42, 0x3a3f44, { surface: 'satin' })
  at.box(0, 0.72, 0.29, 0.42, 0.012, 0.18, 0xd5d3c8)
  led(d, at, 0.22, 0.87, 0.254, 'power', 0x6fbf8a, 0.11, 0.035)
  at.uses?.add(at, 'Printer', 'Print the open tickets', [0, 0.75, 0.1, 0.7, 0.4, 0.55], { motion: { slide: [0, 0, 0.17] }, seconds: 8, opens: 'printout', sound: 'printer', parts: (page) => page.box(0, 0.735, 0.17, 0.3, 0.006, 0.22, 0xe4e2d8) })
}

export function bin(d: Draw, at: Kit) {
  for (const [x, z, w, depth] of [[0, 0.13, 0.28, 0.02], [0, -0.13, 0.28, 0.02], [0.13, 0, 0.02, 0.28], [-0.13, 0, 0.02, 0.28]]) at.box(x, 0, z, w, 0.34, depth, 0x2d3236, { surface: 'metal' })
  for (let i = 0; i < 5; i++) at.box((d.rng() - 0.5) * 0.17, 0.12 + d.rng() * 0.15, (d.rng() - 0.5) * 0.17, 0.09, 0.08, 0.09, 0xb9b8ae, { turn: d.rng() * 3, tilt: d.rng() * 3 })
}

export function floorLamp(d: Draw, at: Kit) {
  at.uses?.add(at, 'Floor lamp', 'Switch it', [0, 1.5, 0, 0.45, 0.45, 0.45], { motion: { show: true }, sound: 'floor-lamp', parts: (dark) => {
    for (const side of [-1, 1]) {
      dark.box(0, 1.447, side * 0.172, 0.352, 0.286, 0.008, 0x6b5740, { surface: 'satin' })
      dark.box(side * 0.172, 1.447, 0, 0.008, 0.286, 0.336, 0x6b5740, { surface: 'satin' })
    }
  } })
  at.box(0, 0, 0, 0.38, 0.05, 0.38, 0x8a7448, { surface: 'metal' })
  at.box(0, 0.05, 0, 0.065, 1.5, 0.065, 0x8a7448, { surface: 'metal' })
  at.box(0, 1.5, 0, 0.32, 0.025, 0.035, 0x8a7448, { surface: 'metal' })
  at.box(0, 1.5, 0, 0.035, 0.025, 0.32, 0x8a7448, { surface: 'metal' })
  for (const [x, z, w, depth] of [[0, 0.16, 0.34, 0.018], [0, -0.16, 0.34, 0.018], [0.16, 0, 0.018, 0.3], [-0.16, 0, 0.018, 0.3]]) at.box(x, 1.45, z, w, 0.28, depth, 0xd9a566, { surface: 'glow', power: 0.85 })
  light(d, at, 0.05, 1.55, 0.05, 0xffa552, 6, 6)
}

/** A lamp hanging over a table. */
export function pendant(d: Draw, at: Kit, y = 2.05) {
  at.box(0, y + 0.16, 0, 0.012, 1.1, 0.012, 0x17191c)
  at.box(0, y + 0.1, 0, 0.16, 0.07, 0.16, d.company.accent, { surface: 'metal' })
  at.box(0, y + 0.02, 0, 0.4, 0.09, 0.4, d.company.accent, { surface: 'metal' })
  at.box(0, y + 0.008, 0, 0.3, 0.012, 0.3, 0xffd9a0, { surface: 'glow', power: 1.4 })
  light(d, at, 0, y - 0.1, 0, 0xffc58a, 6, 4.5)
}

export function rug(d: Draw, at: Kit, w: number, depth: number) {
  const nx = Math.max(5, Math.round(w / 0.16)), nz = Math.max(5, Math.round(depth / 0.16))
  const base = pick(d.rng, [d.company.fabric, d.company.fabric2, 0x2f4540, 0x4b3a46])
  const band = pick(d.rng, [0x78654a, 0x9b8b6a, d.company.accent])
  const pattern = Math.floor(d.rng() * 3)
  for (let ix = 0; ix < nx; ix++) for (let iz = 0; iz < nz; iz++) {
    const edge = Math.min(ix, iz, nx - 1 - ix, nz - 1 - iz)
    const marked = pattern === 0 ? edge === 2 : pattern === 1 ? (ix + iz) % 6 === 0 || (ix - iz + 60) % 6 === 0 : iz % 5 === 2
    at.box(-w / 2 + (ix + 0.5) * (w / nx), 0.001, -depth / 2 + (iz + 0.5) * (depth / nz), w / nx - 0.002, 0.01, depth / nz - 0.002, edge === 0 ? 0x4a3d30 : marked ? band : base, { jitter: 0.12 })
  }
}

// ---------------------------------------------------------------- on walls

export function plaque(d: Draw, at: Kit, text: string, x: number, y: number, z: number, w: number, h: number, fill = d.company.sign[0], ink = d.company.sign[1]) {
  const texture = once(`sign:${text}:${fill}:${w}x${h}`, () => sign(text, fill, ink, Math.round(w * 420), Math.round(h * 420), Math.round(h * 210)))
  picture(d, at, x, y, z, w, h, new THREE.MeshStandardMaterial({ map: texture, roughness: 0.7 }))
}

/** A framed picture: hills, blocks or rings, so no two walls show the same one. */
export function artwork(d: Draw, at: Kit, x: number, y: number, z: number, w = 0.7, h = 0.5) {
  const n = Math.floor(d.rng() * 9)
  const texture = once(`art:${n}`, () => painted(256, 192, (g, cw, ch) => {
    const sky = ['#2d3f55', '#54433f', '#31453c'][n % 3], mid = ['#8fa6b8', '#c7996a', '#9bb08a'][n % 3], ink = ['#d9d4c5', '#e7c9a0', '#dfe6cf'][n % 3]
    g.fillStyle = sky
    g.fillRect(0, 0, cw, ch)
    if (n < 3) {
      g.fillStyle = ink
      g.beginPath()
      g.arc(180, 58, 26, 0, Math.PI * 2)
      g.fill()
      for (let layer = 0; layer < 3; layer++) {
        g.fillStyle = [mid, '#4a5a55', '#1f2a28'][layer]
        g.beginPath()
        g.moveTo(0, ch)
        for (let u = 0; u <= cw; u += 16) g.lineTo(u, 100 + layer * 28 + Math.sin(u * 0.03 + layer * 2 + n) * 18)
        g.lineTo(cw, ch)
        g.fill()
      }
    } else if (n < 6) {
      for (let i = 0; i < 7; i++) {
        g.fillStyle = i % 2 ? mid : ink
        g.globalAlpha = 0.85
        g.fillRect(20 + ((i * 67) % 180), 16 + ((i * 41) % 110), 30 + ((i * 23) % 60), 24 + ((i * 31) % 50))
      }
    } else {
      g.lineWidth = 7
      for (let i = 1; i < 7; i++) {
        g.strokeStyle = i % 2 ? mid : ink
        g.beginPath()
        g.arc(70 + n * 8, 110, i * 22, 0, Math.PI * 2)
        g.stroke()
      }
    }
  }).texture)
  at.box(x, y - h / 2 - 0.025, z, w + 0.05, h + 0.05, 0.022, d.company.woodDark, { surface: 'satin' })
  picture(d, at, x, y, z + 0.013, w, h, new THREE.MeshStandardMaterial({ map: texture, roughness: 0.6 }))
}

export function whiteboard(d: Draw, at: Kit, x: number, y: number, z: number, w = 1.7, h = 1) {
  at.uses?.add(at, 'Whiteboard', 'Wipe it', [x, y, z + 0.05, w, h, 0.08], { motion: { roll: y + h / 2 }, sound: 'whiteboard', parts: (clean) => clean.box(x, y - h / 2 + 0.02, z + 0.035, w - 0.04, h - 0.04, 0.004, 0xc9ccc4, { surface: 'satin' }) })
  const n = Math.floor(d.rng() * 4)
  const texture = once(`board:${n}`, () => painted(512, 300, (g, cw, ch) => {
    g.fillStyle = '#c9ccc4'
    g.fillRect(0, 0, cw, ch)
    g.strokeStyle = g.fillStyle = '#2f4a5c'
    g.lineWidth = 3
    g.font = "600 24px 'Source Sans 3 Variable', sans-serif"
    g.fillText(['rollout plan', 'subnets', 'patch week', 'on-call rota'][n], 20, 36)
    if (n === 1) {
      for (let i = 0; i < 4; i++) {
        g.strokeRect(30 + (i % 2) * 240, 66 + Math.floor(i / 2) * 100, 190, 66)
        g.fillText(`10.0.${i * 10}.0/24`, 62 + (i % 2) * 240, 106 + Math.floor(i / 2) * 100)
      }
    } else if (n === 2) {
      for (let c = 0; c < 3; c++) {
        g.fillText(['to do', 'doing', 'done'][c], 40 + c * 165, 74)
        for (let i = 0; i < 4 - c; i++) {
          g.fillStyle = ['#d9b94a', '#9cc47a', '#d98f5a'][(i + c) % 3]
          g.fillRect(30 + c * 165, 90 + i * 48, 130, 38)
          g.fillStyle = '#2f4a5c'
        }
      }
    } else {
      for (let row = 0; row < 6; row++) {
        g.fillRect(24, 62 + row * 38, cw - 48, 2)
        g.fillText(['mon', 'tue', 'wed', 'thu', 'fri', 'sat'][row], 30, 92 + row * 38)
        for (let i = 0; i < 1 + ((row * 3 + n) % 4); i++) g.fillRect(110 + i * 95 + ((row * 17) % 30), 76 + row * 38, 70, 12)
      }
    }
  }).texture)
  at.box(x, y - h / 2 - 0.03, z, w + 0.06, h + 0.06, 0.025, 0x8b9094, { surface: 'metal' })
  at.box(x, y - h / 2 - 0.05, z + 0.05, w * 0.6, 0.03, 0.08, 0x8b9094, { surface: 'metal' })
  picture(d, at, x, y, z + 0.015, w, h, new THREE.MeshStandardMaterial({ map: texture, roughness: 0.45 }))
}

export function corkboard(d: Draw, at: Kit, x: number, y: number, z: number, w = 1.2, h = 0.75) {
  at.box(x, y - h / 2, z, w, h, 0.03, 0x9b7448, { jitter: 0.05 })
  for (let i = 0; i < 9; i++) at.box(x - w / 2 + 0.2 + (i % 3) * ((w - 0.4) / 2) + (d.rng() - 0.5) * 0.08, y - h / 2 + 0.07 + Math.floor(i / 3) * (h / 3.3), z + 0.02, 0.17, 0.15, 0.006, pick(d.rng, [0xd9b94a, 0xc9c7bc, 0xc9c7bc, 0x9cc47a, 0xd98f5a]), { roll: (d.rng() - 0.5) * 0.3 })
}

export function extinguisher(at: Kit) {
  at.box(0, 0, 0, 0.2, 0.52, 0.2, 0xa3261b, { surface: 'satin' })
  at.box(0, 0.52, 0, 0.12, 0.07, 0.12, 0xa3261b, { surface: 'satin' })
  at.box(0, 0.59, 0, 0.055, 0.075, 0.055, 0x17191c, { surface: 'metal' })
  at.box(0.055, 0.63, 0, 0.13, 0.022, 0.035, 0x17191c, { surface: 'metal' })
  at.box(0, 0.2, 0.102, 0.14, 0.17, 0.004, 0xc9c5b8)
}
