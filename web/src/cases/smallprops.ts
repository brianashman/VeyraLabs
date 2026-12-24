/**
 * The small things on desks and floors that make a room look used. Each stands on its own origin facing +z, takes a
 * colour and words as arguments, and is joined into a few draws. Lids open; nothing else pretends to do anything.
 * The shapes were picked out of a set sketched with Gemini.
 */
import * as THREE from 'three'
import { box, cyl, face, fuse, m, type Openable, words } from './dataprops'

const paints = new Map<number, THREE.MeshStandardMaterial>()
function paint(color: number) {
  let found = paints.get(color)
  if (!found) paints.set(color, (found = new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.08, flatShading: true })))
  return found
}
const make = (build: (g: THREE.Group) => void) => {
  const group = new THREE.Group()
  build(group)
  return { group: fuse(group) }
}
/** A sheet of paper with words on it, lying flat. */
function sheet(g: THREE.Group, w: number, d: number, y: number, z: number, lines: string[], back = '#e8ecf0') {
  const page = face(g, w, d, words(256, Math.round((256 * d) / w), lines, back, '#2a3038'), 0, y, z)
  page.rotation.x = -Math.PI / 2
  page.userData.keep = true
}
const hoop = (g: THREE.Object3D, r: number, thick: number, color: number, x: number, y: number, z: number, rx = 0, arc = Math.PI * 2) => {
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r, thick, 5, 12, arc), paint(color))
  ring.position.set(x, y, z)
  ring.rotation.x = rx
  g.add(ring)
}

export const mug = (color = 0x4d7c9c, drink = 0x4a382e) => make((g) => {
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.095, 8, 1, true), new THREE.MeshStandardMaterial({ color, roughness: 0.6, side: THREE.DoubleSide, flatShading: true }))
  wall.position.y = 0.0475
  g.add(wall)
  cyl(g, 0.038, 0.008, paint(color), 0, 0.004, 0)
  cyl(g, 0.039, 0.004, paint(drink), 0, 0.072, 0)
  hoop(g, 0.026, 0.007, color, 0.044, 0.048, 0)
})

/** A bottle, or with a low height a can. */
export const bottle = (color = 0x4d8a6f, height = 0.2, radius = 0.038) => make((g) => {
  cyl(g, radius, height * 0.78, paint(color), 0, height * 0.39, 0)
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.48, radius, height * 0.22, 8), paint(color))
  neck.position.y = height * 0.89
  g.add(neck)
  cyl(g, radius * 0.52, 0.02, m.white, 0, height + 0.01, 0)
})

/** A box with a hinged lid and a hollow inside: a tool case, a tin, a parcel. */
export function liddedBox(color: number, label: string[], w = 0.34, h = 0.2, d = 0.26, contents = 0x9aa8b8): Openable {
  const g = new THREE.Group(), wall = paint(color), t = 0.008, tall = h * 0.82
  box(g, [w, t, d], wall, 0, t / 2)
  for (const s of [-1, 1]) {
    box(g, [t, tall, d], wall, (s * (w - t)) / 2, tall / 2)
    box(g, [w - t * 2, tall, t], wall, 0, tall / 2, (s * (d - t)) / 2)
  }
  // Something in it to find when the lid is up.
  for (const [i, x] of [-0.25, 0.05, 0.28].entries()) box(g, [w * 0.2, tall * (0.25 + i * 0.12), d * 0.55], paint(contents), x * w, t + tall * (0.125 + i * 0.06))
  if (label.length) face(g, w * 0.6, tall * 0.55, words(320, Math.max(64, Math.round((320 * tall * 0.55) / (w * 0.6))), label, '#e6e9ed', '#2a3038'), 0, tall * 0.5, d / 2 + 0.002)
  const lid = new THREE.Group()
  lid.position.set(0, tall, -d / 2)
  box(lid, [w + 0.01, h - tall, d + 0.01], wall, 0, (h - tall) / 2, d / 2)
  g.add(lid)
  fuse(lid)
  fuse(g)
  let now = 0, want = 0
  return {
    group: g,
    setOpen: (v) => { want = THREE.MathUtils.clamp(v, 0, 1) },
    tick(dt) {
      now += Math.sign(want - now) * Math.min(Math.abs(want - now), dt / 0.4)
      lid.rotation.x = -now * 1.9
    },
  }
}
export const parcel = (label: string[], w = 0.34, h = 0.24, d = 0.28) => liddedBox(0xa88962, label, w, h, d, 0x7a624a)

export const clipboard = (lines: string[], board = 0x6e5742) => make((g) => {
  box(g, [0.23, 0.01, 0.32], paint(board), 0, 0.005)
  sheet(g, 0.195, 0.27, 0.012, 0.015, lines)
  box(g, [0.09, 0.016, 0.03], m.steel, 0, 0.018, -0.13)
})

/** A ring binder stood on a shelf, its name on the spine. */
export const binder = (name: string, color = 0x5e7a99) => make((g) => {
  for (const s of [-1, 1]) box(g, [0.008, 0.31, 0.24], paint(color), s * 0.026, 0.155)
  box(g, [0.06, 0.31, 0.008], paint(color), 0, 0.155, 0.12)
  box(g, [0.042, 0.29, 0.22], m.white, 0, 0.152, -0.004)
  const spine = face(g, 0.24, 0.045, words(384, 72, [name], '#e6e9ed', '#2a3038'), 0, 0.17, 0.1245)
  spine.rotation.z = Math.PI / 2
})

export const hardHat = (color = 0xd9b82e) => make((g) => {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.12, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2), paint(color))
  dome.position.y = 0.014
  g.add(dome)
  cyl(g, 0.142, 0.016, paint(color), 0, 0.008, 0.008, 0, 0, 10)
  box(g, [0.035, 0.012, 0.2], paint(color), 0, 0.132, 0)
})

export const cableReel = (color = 0xc9b432, cable = 0x3c6f9c) => make((g) => {
  for (const y of [0.01, 0.15]) cyl(g, 0.16, 0.02, paint(color), 0, y, 0, 0, 0, 12)
  cyl(g, 0.1, 0.12, paint(cable), 0, 0.08, 0, 0, 0, 12)
  cyl(g, 0.03, 0.006, m.dark, 0, 0.163, 0)
})

export const coiledLead = (color = 0x3a72b8) => make((g) => {
  for (let i = 0; i < 3; i++) hoop(g, 0.1 - i * 0.004, 0.009, color, i * 0.008, 0.01 + i * 0.012, i * -0.006, Math.PI / 2)
  box(g, [0.02, 0.014, 0.035], m.white, 0.11, 0.008, 0.02)
})

export const deskLamp = (color = 0x3f6e8c, lit = true) => make((g) => {
  cyl(g, 0.085, 0.022, m.slate, 0, 0.011, 0)
  cyl(g, 0.012, 0.32, m.steel, 0, 0.18, -0.02, 0.22)
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.09, 0.08, 8), paint(color))
  shade.position.set(0, 0.33, 0.045)
  shade.rotation.x = -0.25
  g.add(shade)
  cyl(g, 0.03, 0.02, lit ? m.lampWarn : m.lampOff, 0, 0.29, 0.056, -0.25)
})

export const stool = (color = 0x46505e, height = 0.46) => make((g) => {
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    cyl(g, 0.016, height, m.slate, Math.sin(a) * 0.12, height / 2, Math.cos(a) * 0.12, -Math.cos(a) * 0.12, Math.sin(a) * 0.12, 6)
  }
  hoop(g, 0.13, 0.008, 0x3f4a57, 0, height * 0.35, 0, Math.PI / 2)
  cyl(g, 0.17, 0.04, paint(color), 0, height + 0.02, 0)
})

export const radio = (channel = 'CH 2', color = 0x343c47) => make((g) => {
  box(g, [0.065, 0.15, 0.042], paint(color), 0, 0.075)
  cyl(g, 0.006, 0.12, m.dark, 0.02, 0.21, 0)
  face(g, 0.045, 0.026, words(160, 92, [channel], '#2a3038', '#9ad1ad'), -0.003, 0.11, 0.022)
  for (let i = 0; i < 3; i++) box(g, [0.045, 0.005, 0.003], m.dark, 0, 0.035 + i * 0.014, 0.022)
  box(g, [0.01, 0.01, 0.006], m.lampOk, -0.018, 0.138, 0.021)
})

export const stickyNotes = (lines: string[], color = '#e6d860') => make((g) => {
  box(g, [0.085, 0.02, 0.085], paint(0xd8ca52), 0, 0.01)
  sheet(g, 0.085, 0.085, 0.021, 0, lines, color)
})

export const leafletRack = (title: string, color = 0x4a5566, accent = '#d9e6f2') => make((g) => {
  box(g, [0.3, 0.02, 0.22], paint(color), 0, 0.01)
  box(g, [0.035, 0.9, 0.035], paint(color), 0, 0.45, -0.06)
  for (const [i, y] of [0.55, 0.8].entries()) {
    box(g, [0.28, 0.035, 0.07], paint(color), 0, y, -0.02)
    face(g, 0.22, 0.2, words(256, 232, i ? [title] : [title, 'TAKE ONE'], accent, '#2a3038'), 0, y + 0.115, 0.001)
  }
})

export const bin = (color = 0x465260) => make((g) => {
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.36, 8, 1, true), new THREE.MeshStandardMaterial({ color, roughness: 0.7, side: THREE.DoubleSide, flatShading: true }))
  wall.position.y = 0.18
  g.add(wall)
  cyl(g, 0.12, 0.01, paint(color), 0, 0.005, 0)
  for (const [x, z] of [[-0.04, 0.02], [0.05, -0.03], [0.01, 0.05]]) box(g, [0.07, 0.05, 0.06], m.white, x, 0.26 + x, z).rotation.set(x * 7, z * 9, 0.4)
})

export const coffeeMachine = (color = 0x3a424d) => make((g) => {
  box(g, [0.24, 0.06, 0.26], paint(color), 0, 0.03)
  box(g, [0.24, 0.34, 0.09], paint(color), 0, 0.17, -0.085)
  box(g, [0.24, 0.09, 0.26], paint(color), 0, 0.295, 0)
  cyl(g, 0.055, 0.12, m.warmGlass, 0.025, 0.125, 0.04)
  cyl(g, 0.048, 0.06, paint(0x4f3b30), 0.025, 0.095, 0.04)
  cyl(g, 0.058, 0.014, m.dark, 0.025, 0.192, 0.04)
  box(g, [0.014, 0.014, 0.006], m.lampOk, -0.08, 0.3, 0.132)
})

export const kettle = (color = 0x8c96a4) => make((g) => {
  cyl(g, 0.085, 0.022, m.dark, 0, 0.011, 0)
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.17, 8), paint(color))
  body.position.y = 0.107
  g.add(body)
  cyl(g, 0.02, 0.02, m.dark, 0, 0.202, 0)
  cyl(g, 0.012, 0.07, paint(color), 0.085, 0.15, 0, 0, -0.7)
  hoop(g, 0.055, 0.009, 0x2a3038, -0.068, 0.12, 0, 0, Math.PI * 2)
})
