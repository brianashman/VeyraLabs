/**
 * The small things on desks and floors that make a room look used. Each stands on its own origin facing +z, takes a
 * colour and words as arguments, and is joined into a few draws. Lids open; nothing else pretends to do anything.
 * The shapes were picked out of a set sketched with Gemini.
 */
import * as THREE from 'three'
import { softBox } from '../night/kit'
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
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r, thick, 4, 10, arc), paint(color))
  ring.position.set(x, y, z)
  ring.rotation.x = rx
  g.add(ring)
}

/** A part with its edges taken off: what a hand would touch. */
function soft(g: THREE.Object3D, [w, h, d]: [number, number, number], material: THREE.Material, x = 0, y = 0, z = 0, bevel = 0.006) {
  // Too thin to show a chamfer: a plain box, at a quarter of the triangles.
  if (Math.min(w, h, d) < 0.012) return box(g, [w, h, d], material, x, y, z)
  const mesh = new THREE.Mesh(softBox(w, h, d, bevel), material)
  mesh.position.set(x, y, z)
  g.add(mesh)
  return mesh
}
/** A turned shape: its outline as (radius, height) pairs from the bottom up. */
function turned(g: THREE.Object3D, outline: [number, number][], material: THREE.Material, sides = 12) {
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(r, y)), sides), material)
  g.add(mesh)
  return mesh
}
/** A round bar from one point to another, its ends the same or narrowing. */
function bar(g: THREE.Object3D, a: [number, number, number], b: [number, number, number], r: number, material: THREE.Material, end = r, sides = 6) {
  const from = new THREE.Vector3(...a), along = new THREE.Vector3(...b).sub(from)
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(end, r, along.length(), sides), material)
  mesh.position.copy(from).addScaledVector(along, 0.5)
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize())
  g.add(mesh)
  return mesh
}

export const mug = (color = 0x4d7c9c, drink = 0x4a382e) => make((g) => {
  const glaze = paint(color)
  // Foot, belly, rim and down the inside, in one piece.
  turned(g, [[0, 0.004], [0.028, 0.004], [0.031, 0], [0.037, 0.001], [0.041, 0.01], [0.043, 0.093], [0.041, 0.096], [0.0375, 0.094], [0.036, 0.015], [0, 0.015]], glaze)
  cyl(g, 0.0365, 0.004, paint(drink), 0, 0.078, 0, 0, 0, 12)
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0065, 5, 8, Math.PI), glaze)
  handle.position.set(0.042, 0.05, 0)
  handle.rotation.z = -Math.PI / 2
  g.add(handle)
})

/** A bottle, or with a low height a can. */
export const bottle = (color = 0x4d8a6f, height = 0.2, radius = 0.038) => make((g) => {
  const r = radius, h = height
  if (h < 0.15) {
    turned(g, [[0, 0.006], [r * 0.7, 0.002], [r * 0.82, 0], [r, 0.01], [r, h - 0.012], [r * 0.82, h], [r * 0.76, h - 0.001], [r * 0.72, h - 0.006], [0, h - 0.006]], paint(color), 14)
    cyl(g, r * 1.012, h * 0.34, m.white, 0, h * 0.47, 0, 0, 0, 14)
    cyl(g, r * 1.02, h * 0.07, paint(color), 0, h * 0.47, 0, 0, 0, 14)
    // The pull tab.
    soft(g, [r * 0.34, 0.003, r * 0.56], m.bright, 0, h - 0.0045, r * 0.12, 0.001)
    cyl(g, r * 0.1, 0.004, m.steel, 0, h - 0.0035, -r * 0.1, 0, 0, 6)
    return
  }
  turned(g, [[0, 0.008], [r * 0.75, 0], [r * 0.95, 0.006], [r, 0.018], [r, h * 0.62], [r * 0.93, h * 0.66], [r, h * 0.7], [r * 0.82, h * 0.83], [r * 0.4, h * 0.93], [r * 0.4, h]], paint(color), 10)
  cyl(g, r * 1.015, h * 0.24, m.white, 0, h * 0.4, 0, 0, 0, 10)
  cyl(g, r * 1.03, h * 0.05, paint(color), 0, h * 0.4, 0, 0, 0, 10)
  cyl(g, r * 0.48, 0.006, m.slate, 0, h - 0.001, 0, 0, 0, 10)
  cyl(g, r * 0.52, 0.02, m.white, 0, h + 0.012, 0, 0, 0, 10)
})

/** A box with a hinged lid and a hollow inside: a tool case, a tin, a parcel. */
export function liddedBox(color: number, label: string[], w = 0.34, h = 0.2, d = 0.26, contents = 0x9aa8b8, card = false): Openable {
  const g = new THREE.Group(), wall = paint(color), t = 0.008, tall = h * 0.82, bevel = card ? 0.003 : 0.007
  soft(g, [w, t, d], wall, 0, t / 2, 0, bevel)
  for (const s of [-1, 1]) {
    soft(g, [t, tall, d], wall, (s * (w - t)) / 2, tall / 2, 0, bevel)
    soft(g, [w - t * 2, tall, t], wall, 0, tall / 2, (s * (d - t)) / 2, bevel)
  }
  // Something in it to find when the lid is up.
  const stuff = paint(contents), high = tall * 0.82
  if (card) {
    // Coiled leads in bags, and a slip of paper.
    for (const [x, z, c] of [[-0.22, -0.08, 0x3a72b8], [0.2, 0.1, contents]]) hoop(g, Math.min(w, d) * 0.19, 0.012, c, x * w, high - 0.02, z * d, Math.PI / 2)
    soft(g, [w * 0.34, 0.004, d * 0.4], m.white, w * 0.18, high - 0.05, -d * 0.16, 0.001)
    soft(g, [w - t * 3, high - 0.06, d - t * 3], stuff, 0, (high - 0.06) / 2 + t, 0, 0.004)
  } else {
    // A tray with two screwdrivers, a roll of tape and a tin of ends.
    soft(g, [w - t * 2.5, 0.006, d - t * 2.5], m.slate, 0, high - 0.03, 0, 0.002)
    for (const [i, c] of [0xc48a3a, 0x3c6f9c].entries()) {
      const z = -d * 0.22 + i * d * 0.17, y = high - 0.016
      bar(g, [-w * 0.34, y, z], [-w * 0.08, y, z], 0.012, paint(c), 0.01)
      bar(g, [-w * 0.08, y, z], [w * 0.14, y, z], 0.004, m.bright)
    }
    hoop(g, 0.028, 0.011, contents, w * 0.24, high - 0.016, d * 0.14, Math.PI / 2)
    soft(g, [w * 0.24, 0.028, d * 0.22], stuff, -w * 0.2, high - 0.013, d * 0.24, 0.004)
  }
  if (label.length) face(g, w * 0.6, tall * 0.55, words(320, Math.max(64, Math.round((320 * tall * 0.55) / (w * 0.6))), label, '#e6e9ed', '#2a3038'), 0, tall * (card ? 0.5 : 0.42), d / 2 + 0.002)
  const lid = new THREE.Group()
  lid.position.set(0, tall, -d / 2)
  const rise = h - tall
  if (card) {
    soft(lid, [w + 0.012, rise, d + 0.012], wall, 0, rise / 2, d / 2, 0.004)
    soft(lid, [w * 0.14, 0.002, d + 0.014], paint(0xc3a67c), 0, rise, d / 2, 0.0005)
    soft(lid, [w * 0.14, rise * 0.8, 0.002], paint(0xc3a67c), 0, rise * 0.55, d + 0.006, 0.0005)
  } else {
    soft(lid, [w + 0.01, rise, d + 0.01], wall, 0, rise / 2, d / 2, 0.012)
    // Handle on two feet, and the halves of the two catches.
    for (const x of [-w * 0.14, w * 0.14]) {
      soft(lid, [0.018, 0.022, 0.022], m.steel, x, rise + 0.009, d / 2, 0.003)
      soft(lid, [0.036, 0.03, 0.008], m.bright, x * 2.3, rise * 0.3, d + 0.008, 0.002)
      soft(g, [0.028, 0.022, 0.008], m.steel, x * 2.3, tall - 0.012, d / 2 + 0.003, 0.002)
      cyl(g, 0.007, w * 0.16, m.steel, x * 2.1, tall, -d / 2 - 0.004, 0, Math.PI / 2)
    }
    bar(lid, [-w * 0.16, rise + 0.022, d / 2], [w * 0.16, rise + 0.022, d / 2], 0.01, m.dark, 0.01, 8)
  }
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
export const parcel = (label: string[], w = 0.34, h = 0.24, d = 0.28) => liddedBox(0xa88962, label, w, h, d, 0x7a624a, true)

export const clipboard = (lines: string[], board = 0x6e5742) => make((g) => {
  soft(g, [0.23, 0.01, 0.32], paint(board), 0, 0.005, 0, 0.004)
  // A few sheets, not quite squared up.
  for (const [i, turn] of [0.035, -0.02].entries()) soft(g, [0.195, 0.0012, 0.27], m.white, 0.002, 0.0103 + i * 0.0004, 0.015, 0.0003).rotation.y = turn
  sheet(g, 0.195, 0.27, 0.0118, 0.015, lines)
  // The clip: plate, sprung roller and lever.
  soft(g, [0.1, 0.008, 0.034], m.steel, 0, 0.016, -0.125, 0.003)
  cyl(g, 0.008, 0.084, m.bright, 0, 0.022, -0.137, 0, Math.PI / 2)
  soft(g, [0.05, 0.005, 0.028], m.bright, 0, 0.028, -0.15, 0.002).rotation.x = 0.3
  // A pen lying beside the writing.
  bar(g, [0.1, 0.017, -0.06], [0.108, 0.017, 0.085], 0.0055, paint(0x3c6f9c))
  bar(g, [0.108, 0.017, 0.085], [0.109, 0.017, 0.104], 0.0055, m.bright, 0.001)
})

/** A ring binder stood on a shelf, its name on the spine. */
export const binder = (name: string, color = 0x5e7a99) => make((g) => {
  for (const s of [-1, 1]) soft(g, [0.008, 0.31, 0.238], paint(color), s * 0.026, 0.155, -0.001, 0.003)
  soft(g, [0.062, 0.31, 0.012], paint(color), 0, 0.155, 0.118, 0.005)
  for (const [i, x] of [-0.014, 0, 0.014].entries()) soft(g, [0.012, 0.29 - (i % 2) * 0.006, 0.215], m.white, x, 0.15, -0.006 - i * 0.002, 0.001)
  for (const y of [0.006, 0.304]) soft(g, [0.064, 0.012, 0.016], m.steel, 0, y, 0.117, 0.002)
  // The finger hole.
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.003, 4, 10), m.bright)
  ring.position.set(0, 0.04, 0.125)
  g.add(ring)
  cyl(g, 0.01, 0.002, m.dark, 0, 0.04, 0.1242, Math.PI / 2, 0, 10)
  const spine = face(g, 0.2, 0.04, words(360, 72, [name], '#e6e9ed', '#2a3038'), 0, 0.18, 0.1245)
  spine.rotation.z = Math.PI / 2
})

export const hardHat = (color = 0xd9b82e) => make((g) => {
  const shell = paint(color)
  turned(g, [[0.118, 0.012], [0.122, 0.04], [0.11, 0.08], [0.085, 0.11], [0.048, 0.129], [0, 0.136]], shell, 12)
  turned(g, [[0.118, 0.014], [0.14, 0.004], [0.142, 0.01], [0.122, 0.022]], shell, 12)
  // The peak at the front, a ridge over the crown, and the dark band inside.
  soft(g, [0.14, 0.008, 0.07], shell, 0, 0.012, 0.145, 0.004).rotation.x = 0.14
  for (const [y, z, tip, long] of [[0.135, 0, 0, 0.09], [0.123, 0.062, 0.42, 0.06], [0.123, -0.062, -0.42, 0.06]]) soft(g, [0.032, 0.012, long], shell, 0, y, z, 0.004).rotation.x = tip
  cyl(g, 0.108, 0.01, m.dark, 0, 0.012, 0, 0, 0, 12)
})

export const cableReel = (color = 0xc9b432, cable = 0x3c6f9c) => make((g) => {
  for (const y of [0.012, 0.148]) {
    turned(g, [[0, -0.01], [0.152, -0.01], [0.162, -0.004], [0.162, 0.004], [0.152, 0.01], [0, 0.01]], paint(color), 14).position.y = y
  }
  // The wound cable: one turned outline with a ridge for each turn.
  turned(g, [[0.086, 0.022], [0.108, 0.036], [0.092, 0.05], [0.11, 0.065], [0.094, 0.08], [0.108, 0.096], [0.092, 0.11], [0.106, 0.124], [0.086, 0.138]], paint(cable), 14)
  // Hub and the holes through the top flange.
  cyl(g, 0.038, 0.012, m.steel, 0, 0.162, 0, 0, 0, 10)
  cyl(g, 0.02, 0.014, m.dark, 0, 0.163, 0, 0, 0, 8)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.5
    cyl(g, 0.022, 0.003, m.dark, Math.sin(a) * 0.1, 0.1575, Math.cos(a) * 0.1, 0, 0, 8)
  }
  // The loose end.
  bar(g, [0.1, 0.1, 0.02], [0.175, 0.012, 0.07], 0.008, paint(cable))
  soft(g, [0.018, 0.014, 0.032], m.white, 0.188, 0.009, 0.082, 0.003).rotation.y = 0.8
})

export const coiledLead = (color = 0x3a72b8) => make((g) => {
  // Loops that do not lie quite on one another.
  for (const [i, [x, z, r, tip]] of [[0, 0, 0.1, 0.02], [0.012, -0.008, 0.094, -0.05], [-0.006, 0.006, 0.098, 0.045]].entries()) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.008, 4, 14), paint(color))
    ring.position.set(x, 0.01 + i * 0.01, z)
    ring.rotation.set(Math.PI / 2 + tip, 0, 0)
    g.add(ring)
  }
  soft(g, [0.03, 0.04, 0.032], m.dark, -0.098, 0.022, 0, 0.006)
  bar(g, [0.095, 0.01, -0.03], [0.128, 0.008, 0.012], 0.008, paint(color))
  // The plug: boot, clear end and its clip.
  const turn = Math.atan2(0.01, 0.04)
  soft(g, [0.018, 0.015, 0.022], paint(0x2f5f9c), 0.13, 0.008, 0.02, 0.004).rotation.y = turn
  soft(g, [0.014, 0.012, 0.024], m.white, 0.136, 0.007, 0.042, 0.002).rotation.y = turn
  soft(g, [0.007, 0.003, 0.018], m.bright, 0.135, 0.015, 0.038, 0.001).rotation.y = turn
})

export const deskLamp = (color = 0x3f6e8c, lit = true) => make((g) => {
  const metal = paint(color)
  turned(g, [[0, 0], [0.084, 0], [0.086, 0.012], [0.072, 0.024], [0.02, 0.03], [0, 0.03]], metal, 12)
  soft(g, [0.022, 0.008, 0.016], m.dark, 0.042, 0.028, 0.032, 0.002)
  // Two arms with a knuckle between, then the shade.
  bar(g, [0, 0.026, -0.025], [0, 0.19, -0.085], 0.009, m.steel)
  bar(g, [0, 0.19, -0.085], [0, 0.33, 0.005], 0.009, m.steel)
  for (const [y, z] of [[0.028, -0.025], [0.19, -0.085], [0.33, 0.005]]) cyl(g, 0.017, 0.034, m.dark, 0, y, z, 0, Math.PI / 2, 8)
  const head = new THREE.Group()
  head.position.set(0, 0.325, 0.038)
  head.rotation.x = -0.3
  turned(head, [[0.082, -0.04], [0.086, -0.034], [0.05, 0.022], [0.03, 0.04], [0, 0.046]], metal, 12)
  turned(head, [[0, 0.03], [0.04, 0.016], [0.078, -0.038], [0.082, -0.04]], m.slate, 12)
  cyl(head, 0.032, 0.03, lit ? m.lampWarn : m.lampOff, 0, -0.012, 0, 0, 0, 10)
  g.add(fuse(head))
})

export const stool = (color = 0x46505e, height = 0.46) => make((g) => {
  const frame = m.steel
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4, x = Math.sin(a), z = Math.cos(a)
    bar(g, [x * 0.158, 0.012, z * 0.158], [x * 0.1, height, z * 0.1], 0.013, frame, 0.016, 8)
    cyl(g, 0.018, 0.024, m.dark, x * 0.158, 0.012, z * 0.158, 0, 0, 8)
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.138, 0.008, 4, 12), frame)
  ring.position.y = height * 0.32
  ring.rotation.x = Math.PI / 2
  g.add(ring)
  // A steel pan and a stuffed seat with a piped edge.
  cyl(g, 0.135, 0.022, m.slate, 0, height, 0, 0, 0, 14)
  turned(g, [[0.14, 0], [0.172, 0.012], [0.172, 0.028], [0.155, 0.045], [0.09, 0.054], [0, 0.056]], paint(color), 14).position.y = height + 0.006
})

export const radio = (channel = 'CH 2', color = 0x4a5564) => make((g) => {
  soft(g, [0.066, 0.15, 0.04], paint(color), 0, 0.075, 0, 0.01)
  // Rubber foot, antenna with its collar, and the knob.
  soft(g, [0.069, 0.026, 0.043], m.dark, 0, 0.013, 0, 0.008)
  cyl(g, 0.011, 0.018, m.dark, 0.018, 0.158, 0)
  bar(g, [0.018, 0.16, 0], [0.018, 0.272, 0], 0.0075, m.dark, 0.0045, 8)
  cyl(g, 0.011, 0.022, m.slate, -0.017, 0.161, 0, 0, 0, 10)
  soft(g, [0.003, 0.012, 0.004], m.white, -0.017, 0.174, 0.006, 0.001)
  soft(g, [0.008, 0.052, 0.022], m.amber, -0.0355, 0.096, 0, 0.003)
  soft(g, [0.03, 0.08, 0.008], m.slate, 0, 0.09, -0.023, 0.003)
  soft(g, [0.053, 0.034, 0.004], m.slate, -0.002, 0.11, 0.0205, 0.0015)
  face(g, 0.045, 0.026, words(160, 92, [channel], '#2a3038', '#9ad1ad'), -0.002, 0.11, 0.0228)
  for (let i = 0; i < 4; i++) soft(g, [0.042 - Math.abs(i - 1.5) * 0.006, 0.005, 0.003], m.dark, 0, 0.038 + i * 0.012, 0.0205, 0.001)
  box(g, [0.009, 0.009, 0.005], m.lampOk, -0.02, 0.138, 0.0205)
})

export const stickyNotes = (lines: string[], color = '#e6d860') => make((g) => {
  // The pad, its top sheets slipping round.
  soft(g, [0.085, 0.016, 0.085], paint(0xd8ca52), 0, 0.008, 0, 0.002)
  for (const [i, turn] of [0.09, -0.05].entries()) soft(g, [0.085, 0.0016, 0.085], paint(0xe0d25a), 0, 0.0168 + i * 0.0016, 0, 0.0004).rotation.y = turn
  sheet(g, 0.085, 0.085, 0.0203, 0, lines, color)
  bar(g, [-0.06, 0.005, -0.04], [-0.075, 0.005, 0.07], 0.005, paint(0x3c6f9c))
  bar(g, [-0.075, 0.005, 0.07], [-0.077, 0.005, 0.085], 0.005, m.dark, 0.001)
})

export const leafletRack = (title: string, color = 0x4a5566, accent = '#d9e6f2') => make((g) => {
  const metal = paint(color)
  soft(g, [0.32, 0.024, 0.24], metal, 0, 0.012, 0, 0.008)
  for (const x of [-0.13, 0.13]) bar(g, [x, 0.02, -0.07], [x, 0.99, -0.07], 0.013, m.steel, 0.013, 8)
  soft(g, [0.3, 0.05, 0.02], metal, 0, 0.99, -0.07)
  for (const [i, y] of [0.55, 0.8].entries()) {
    // A pocket: floor, lip and cheeks, holding a few leaflets.
    soft(g, [0.28, 0.014, 0.085], metal, 0, y, -0.02, 0.004)
    soft(g, [0.28, 0.055, 0.01], metal, 0, y + 0.024, 0.022, 0.004)
    for (const x of [-0.135, 0.135]) soft(g, [0.01, 0.09, 0.085], metal, x, y + 0.04, -0.02, 0.003)
    soft(g, [0.27, 0.2, 0.008], metal, 0, y + 0.1, -0.058, 0.003)
    for (let n = 0; n < 2; n++) soft(g, [0.22, 0.2, 0.007], m.white, (n - 0.5) * 0.014, y + 0.108 + n * 0.006, -0.038 + n * 0.012, 0.001)
    face(g, 0.22, 0.2, words(256, 232, i ? [title] : [title, 'TAKE ONE'], accent, '#2a3038'), 0.007, y + 0.114, -0.022)
  }
})

export const bin = (color = 0x566478) => make((g) => {
  const tin = paint(color)
  // Outside, over the rim and back down the inside.
  turned(g, [[0, 0], [0.112, 0], [0.12, 0.008], [0.148, 0.345], [0.158, 0.352], [0.158, 0.364], [0.142, 0.362], [0.114, 0.014], [0, 0.014]], tin, 14)
  hoop(g, 0.134, 0.004, color, 0, 0.18, 0, Math.PI / 2)
  // Screwed-up paper.
  for (const [x, y, z, r] of [[-0.045, 0.27, 0.025, 0.055], [0.05, 0.25, -0.035, 0.06], [0.015, 0.31, 0.045, 0.045]]) {
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), m.white)
    ball.position.set(x, y, z)
    ball.rotation.set(x * 30, z * 40, y * 9)
    g.add(ball)
  }
})

export const coffeeMachine = (color = 0x5a6674) => make((g) => {
  const shell = paint(color)
  soft(g, [0.24, 0.05, 0.26], shell, 0, 0.025, 0, 0.012)
  soft(g, [0.24, 0.24, 0.09], shell, 0, 0.165, -0.085, 0.012)
  soft(g, [0.25, 0.085, 0.27], shell, 0, 0.3, 0, 0.018)
  // Water window up the side, warming plate, and the filter cone over the jug.
  soft(g, [0.004, 0.18, 0.035], m.warmGlass, 0.122, 0.165, -0.085, 0.001)
  cyl(g, 0.07, 0.008, m.dark, 0.025, 0.054, 0.035, 0, 0, 14)
  turned(g, [[0.03, 0.212], [0.062, 0.258]], m.dark, 12).position.set(0.025, 0, 0.035)
  turned(g, [[0.04, 0.058], [0.06, 0.075], [0.056, 0.14], [0.042, 0.182], [0.046, 0.19]], m.warmGlass, 12).position.set(0.025, 0, 0.035)
  cyl(g, 0.05, 0.055, paint(0x4f3b30), 0.025, 0.09, 0.035, 0, 0, 12)
  cyl(g, 0.048, 0.012, m.dark, 0.025, 0.194, 0.035, 0, 0, 12)
  bar(g, [0.075, 0.175, 0.045], [0.115, 0.165, 0.06], 0.008, m.dark)
  bar(g, [0.115, 0.165, 0.06], [0.11, 0.09, 0.058], 0.009, m.dark)
  bar(g, [0.11, 0.09, 0.058], [0.078, 0.085, 0.048], 0.007, m.dark)
  // Buttons and a light on the front.
  for (const x of [-0.045, -0.005]) cyl(g, 0.012, 0.01, m.bright, x, 0.3, 0.138, Math.PI / 2, 0, 10)
  box(g, [0.014, 0.014, 0.006], m.lampOk, -0.085, 0.3, 0.136)
})

export const kettle = (color = 0x9aa4b2) => make((g) => {
  const shell = paint(color)
  cyl(g, 0.087, 0.022, m.dark, 0, 0.011, 0, 0, 0, 14)
  turned(g, [[0.072, 0.022], [0.082, 0.038], [0.078, 0.11], [0.062, 0.185], [0.05, 0.196], [0.02, 0.206], [0, 0.207]], shell, 14)
  cyl(g, 0.052, 0.005, m.slate, 0, 0.195, 0, 0, 0, 14)
  turned(g, [[0.012, 0.205], [0.01, 0.215], [0.019, 0.222], [0.014, 0.232], [0, 0.233]], m.dark, 8)
  bar(g, [0.058, 0.13, 0], [0.118, 0.19, 0], 0.022, shell, 0.009, 8)
  // A handle standing off the back, and the switch under it.
  const dark = paint(0x2a3038)
  bar(g, [-0.05, 0.19, 0], [-0.112, 0.19, 0], 0.011, dark, 0.011, 8)
  bar(g, [-0.112, 0.19, 0], [-0.122, 0.085, 0], 0.012, dark, 0.012, 8)
  bar(g, [-0.122, 0.085, 0], [-0.074, 0.06, 0], 0.011, dark, 0.011, 8)
  soft(g, [0.022, 0.012, 0.022], m.amber, -0.082, 0.045, 0, 0.003)
  box(g, [0.004, 0.07, 0.014], m.warmGlass, 0.0, 0.095, 0.08).rotation.x = -0.05
})
