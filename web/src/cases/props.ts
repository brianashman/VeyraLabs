import * as THREE from 'three'
import type { BoxOptions, Kit } from '../night/kit'

/**
 * Props shared by the 3D cases. Each draws into a Kit, so any number of copies cost one instanced mesh per surface.
 * Place one with `kit.at(x, y, z, turn)`: its origin is the middle of its foot and its front faces +z. Words are not
 * drawn here. A prop with a face for them returns where it is, in the scene, for the case to put its own sheet on.
 * The shapes were first sketched with Gemini and redrawn here.
 */
export type Face = { at: THREE.Vector3; w: number; h: number }

// Lighter than real office kit on purpose: near-black shapes disappear in a room lit for night.
const c = {
  blue: 0x44597c, blueDark: 0x35466a, steel: 0x8794a4, steelDark: 0x566274, steelLight: 0xb4c0ce,
  wood: 0x8d6e52, woodDark: 0x69503a, woodLight: 0xab8d6c, card: 0x9c7c55, fabric: 0x46618a, coat: 0x6a7c92,
  paper: 0xdfdacd, white: 0xcdd2d7, black: 0x343c47, rubber: 0x30363e, cork: 0x9a7856, red: 0xa8524a,
  amber: 0xd99b38, green: 0x3fb574, off: 0x4a525c, cableBlue: 0x4a7fba, cableAmber: 0xc8903d,
}
const satin = { surface: 'satin' } as const, metal = { surface: 'satin' } as const, glow = { surface: 'glow', power: 1.4 } as const
const soft = { surface: 'satin', shape: 'soft' } as const, round = { surface: 'satin', shape: 'round' } as const

type P = [number, number, number]

/** A straight bar from one point to another: cords, strings and slanted legs. */
export function rod(k: Kit, a: P, b: P, thick: number, color: number) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), length = d.length()
  d.normalize()
  k.box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - length / 2, (a[2] + b[2]) / 2, thick, length, thick, color,
    { ...satin, turn: Math.atan2(d.x, d.z), tilt: Math.acos(THREE.MathUtils.clamp(d.y, -1, 1)) })
}

/** A twelve-sided disc standing upright, facing +z, its middle at (x, y, z). */
function disc(k: Kit, x: number, y: number, z: number, r: number, depth: number, color: number, options: BoxOptions = round) {
  k.box(x, y - depth / 2, z, r * 2, depth, r * 2, color, { ...options, shape: 'round', tilt: Math.PI / 2 })
}

const face = (k: Kit, x: number, y: number, z: number, w: number, h: number): Face => ({ at: k.point(x, y, z), w, h })

/** A rack-mounted switch with two rows of twelve ports; `plugged` hangs a lead from that port (0 to 23). */
export function networkSwitch(k: Kit, plugged?: number) {
  k.box(0, 0, 0, 0.44, 0.044, 0.24, c.blue, satin)
  k.box(0, 0.044, 0.115, 0.44, 0.003, 0.012, c.steelLight, metal)
  for (const x of [-0.232, 0.232]) k.box(x, 0, 0.11, 0.022, 0.044, 0.008, c.steelLight, metal)
  for (let n = 0; n < 24; n++) {
    const x = -0.075 + Math.floor(n / 2) * 0.024, y = n % 2 ? 0.006 : 0.022
    k.box(x, y, 0.122, 0.016, 0.011, 0.004, c.black)
    k.box(x, y + 0.012, 0.123, 0.006, 0.004, 0.003, n === plugged || n % 5 === 0 ? c.green : c.off, n === plugged || n % 5 === 0 ? glow : {})
  }
  if (plugged === undefined) return
  const x = -0.075 + Math.floor(plugged / 2) * 0.024, y = (plugged % 2 ? 0.006 : 0.022) + 0.0055
  // Plug, boot and cord end to end, so the lead reads as one piece.
  k.box(x, y - 0.0045, 0.134, 0.013, 0.009, 0.022, c.cableAmber, satin)
  k.box(x, y - 0.004, 0.156, 0.009, 0.008, 0.024, c.black, satin)
  rod(k, [x, y, 0.166], [x, y - 0.03, 0.188], 0.007, c.cableAmber)
  rod(k, [x, y - 0.03, 0.188], [x, y - 0.14, 0.196], 0.007, c.cableAmber)
}

/** A twelve-socket patch panel. The label strip is returned for the case to write on. */
export function patchPanel(k: Kit): Face {
  k.box(0, 0, 0, 0.48, 0.065, 0.09, c.steelDark, metal)
  for (let i = 0; i < 12; i++) k.box(-0.192 + i * 0.035, 0.012, 0.047, 0.022, 0.016, 0.006, c.black)
  k.box(0, 0.036, 0.047, 0.42, 0.022, 0.004, c.paper)
  k.box(0, 0.026, -0.065, 0.44, 0.014, 0.03, c.steelLight, metal)
  return face(k, 0, 0.047, 0.051, 0.42, 0.022)
}

/** An open four-post rack with three shelves, a little equipment and a cable tray down one side. */
export function openRack(k: Kit) {
  k.box(0, 0, 0, 0.6, 0.04, 0.52, c.blueDark, satin)
  for (const x of [-0.28, 0.28]) for (const z of [-0.24, 0.24]) k.box(x, 0.04, z, 0.04, 1.61, 0.04, c.steel, metal)
  k.box(0, 1.65, 0, 0.6, 0.035, 0.52, c.blueDark, satin)
  for (const y of [0.42, 0.88, 1.3]) {
    k.box(0, y, 0, 0.51, 0.022, 0.46, c.steelLight, metal)
    k.box(-0.03, y + 0.022, 0.02, 0.44, 0.09, 0.36, c.blue, satin)
    for (let i = 0; i < 6; i++) k.box(-0.19 + i * 0.05, y + 0.07, 0.202, 0.012, 0.012, 0.004, i === 4 ? c.amber : c.green, glow)
  }
  for (const z of [-0.06, 0.06]) k.box(0.338, 0.12, z, 0.055, 1.4, 0.015, c.steelLight, metal)
  k.box(0.343, 0.14, -0.02, 0.022, 1.35, 0.022, c.cableBlue, satin)
  k.box(0.343, 0.14, 0.02, 0.018, 1.35, 0.018, c.cableAmber, satin)
}

/** A hand-held cable tester on its stand. */
export function cableTester(k: Kit): Face {
  k.box(0, 0, -0.01, 0.11, 0.018, 0.08, c.steelDark, soft)
  k.box(0, 0.016, 0, 0.09, 0.17, 0.038, c.amber, soft)
  for (const x of [-0.047, 0.047]) for (const y of [0.018, 0.136]) k.box(x, y, 0, 0.018, 0.05, 0.048, c.rubber, soft)
  for (const x of [-0.048, 0.048]) k.box(x, 0.06, 0, 0.01, 0.085, 0.042, c.rubber, soft)
  k.box(0, 0.102, 0.016, 0.078, 0.068, 0.008, c.rubber, soft)
  k.box(0, 0.108, 0.0195, 0.07, 0.056, 0.002, c.black)
  for (let i = 0; i < 3; i++) disc(k, -0.022 + i * 0.022, 0.078, 0.021, 0.0075, 0.007, c.blue)
  k.box(0, 0.04, 0.021, 0.038, 0.022, 0.007, c.steelLight, soft)
  // Two sockets in its top, one with a short lead stowed beside it.
  for (const x of [-0.018, 0.018]) {
    k.box(x, 0.184, 0, 0.022, 0.009, 0.022, c.black, soft)
    k.box(x, 0.1935, 0, 0.012, 0.001, 0.01, c.steelDark)
  }
  return face(k, 0, 0.136, 0.022, 0.068, 0.052)
}

/** A desktop label printer with a label coming out of the front. */
export function labelPrinter(k: Kit) {
  for (const x of [-0.07, 0.07]) for (const z of [-0.09, 0.09]) disc(k, x, 0.003, z, 0.001, 0.001, c.rubber)
  k.box(0, 0.004, 0, 0.18, 0.076, 0.22, c.white, soft)
  k.box(0, 0.076, -0.02, 0.17, 0.006, 0.172, c.steelDark, satin)
  k.box(0, 0.08, -0.025, 0.175, 0.066, 0.165, c.blue, soft)
  // A window in the lid with the roll inside it, and the lid's hinge along the back.
  k.box(0, 0.143, -0.025, 0.11, 0.006, 0.09, c.black, soft)
  k.box(0, 0.092, -0.025, 0.044, 0.08, 0.044, c.paper, { ...round, roll: Math.PI / 2 })
  k.box(0, 0.075, -0.108, 0.012, 0.13, 0.012, c.steelLight, { ...round, roll: Math.PI / 2 })
  disc(k, 0.058, 0.082, 0.083, 0.009, 0.008, c.green, glow)
  disc(k, -0.05, 0.085, 0.082, 0.012, 0.012, c.steelDark)
  k.box(0, 0.042, 0.108, 0.13, 0.012, 0.008, c.black)
  k.box(0, 0.035, 0.133, 0.085, 0.002, 0.052, c.paper, { tilt: 0.3 })
  for (let i = 0; i < 3; i++) k.box(-0.012, 0.0385 - i * 0.004, 0.124 + i * 0.013, 0.048 - i * 0.008, 0.001, 0.004, c.steelDark, { tilt: 0.3 })
}

/** Two levels of pallet racking over a loaded pallet, 1.6 wide. */
export function palletShelving(k: Kit) {
  for (const x of [-0.772, 0.772]) {
    for (const z of [-0.332, 0.332]) {
      k.box(x, 0, z, 0.09, 0.012, 0.09, c.steelDark, metal)
      k.box(x, 0.012, z, 0.055, 1.888, 0.055, c.blue, satin)
      // Slots up the front of each upright, where beams hook in.
      if (z > 0) for (let i = 0; i < 3; i++) k.box(x, 0.42 + i * 0.5, z + 0.028, 0.012, 0.035, 0.002, c.blueDark)
    }
    // Ties and a brace make each end a frame.
    for (const y of [0.2, 1.1, 1.82]) k.box(x, y, 0, 0.022, 0.03, 0.61, c.blue, satin)
    rod(k, [x, 0.23, -0.31], [x, 1.1, 0.31], 0.018, c.blue)
    rod(k, [x, 1.13, 0.31], [x, 1.82, -0.31], 0.018, c.blue)
  }
  for (const y of [0.66, 1.3]) {
    for (const z of [-0.34, 0.34]) {
      k.box(0, y, z, 1.49, 0.055, 0.04, c.amber, satin)
      for (const x of [-0.744, 0.744]) k.box(x, y - 0.02, z, 0.008, 0.09, 0.05, c.amber, metal)
    }
    for (let i = 0; i < 4; i++) k.box(-0.5625 + i * 0.375, y + 0.035, 0, 0.35, 0.02, 0.66, c.steel, metal)
  }
  // The pallet: boards, nine blocks, boards.
  for (const z of [-0.23, 0, 0.23]) {
    k.box(-0.22, 0, z, 0.82, 0.018, 0.09, c.woodLight, { jitter: 0.16 })
    for (const x of [-0.58, -0.22, 0.14]) k.box(x, 0.018, z, 0.09, 0.077, 0.09, c.wood, { jitter: 0.12 })
  }
  for (let i = 0; i < 5; i++) k.box(-0.55 + i * 0.165, 0.095, 0, 0.14, 0.022, 0.56, c.woodLight, { jitter: 0.16 })
  const boxes: [number, number, number, number, number, number][] = [
    [-0.4, 0.119, 0.36, 0.3, 0.36, 0.05], [-0.02, 0.119, 0.32, 0.24, 0.34, -0.04], [0.46, 0, 0.42, 0.32, 0.4, 0.09],
    [-0.45, 0.715, 0.38, 0.28, 0.36, -0.06], [0.05, 0.715, 0.34, 0.24, 0.36, 0.11], [0.48, 0.715, 0.36, 0.34, 0.38, -0.03],
    [-0.32, 1.355, 0.44, 0.26, 0.36, 0.04], [0.28, 1.355, 0.4, 0.3, 0.38, -0.08]]
  for (const [x, y, w, h, d, turn] of boxes) {
    const b = k.at(x, y, 0, turn)
    b.box(0, 0, 0, w, h, d, c.card, { shape: 'soft', jitter: 0.18 })
    // Tape over the top and down the front, and a label.
    b.box(0, h, 0, w * 0.17, 0.002, d * 0.97, c.woodLight, satin)
    b.box(0, h * 0.78, d / 2, w * 0.17, h * 0.2, 0.002, c.woodLight, satin)
    b.box(w * 0.16, h * 0.24, d / 2 + 0.001, w * 0.36, h * 0.34, 0.002, c.paper)
    for (let i = 0; i < 2; i++) b.box(w * 0.16, h * (0.32 + i * 0.1), d / 2 + 0.002, w * (0.28 - i * 0.08), 0.008, 0.002, c.steelDark)
  }
}

/** A hand-held barcode scanner standing in its charging dock. */
export function barcodeScanner(k: Kit) {
  k.box(0, 0, 0, 0.11, 0.03, 0.13, c.steelDark, soft)
  // The cradle it sits in: a back rest and two cheeks.
  k.box(0, 0.026, -0.038, 0.062, 0.072, 0.026, c.blue, soft)
  for (const x of [-0.033, 0.033]) k.box(x, 0.026, -0.004, 0.016, 0.034, 0.066, c.blue, soft)
  disc(k, 0, 0.014, 0.066, 0.006, 0.004, c.green, glow)
  k.box(0, 0.03, -0.008, 0.038, 0.13, 0.046, c.black, { ...soft, tilt: -0.34 })
  k.box(0, 0.082, 0.014, 0.014, 0.036, 0.014, c.amber, { ...soft, tilt: -0.34 })
  k.box(0, 0.14, -0.01, 0.066, 0.054, 0.102, c.amber, { ...soft, tilt: -0.3 })
  k.box(0, 0.153, 0.043, 0.056, 0.038, 0.012, c.rubber, { ...soft, tilt: -0.3 })
  k.box(0, 0.161, 0.049, 0.036, 0.018, 0.003, c.red, { ...satin, tilt: -0.3 })
  k.box(0, 0.194, -0.008, 0.02, 0.003, 0.05, c.rubber, { tilt: -0.3 })
  // Its lead, out of the back of the dock.
  rod(k, [0, 0.012, -0.065], [0.035, 0.005, -0.1], 0.008, c.rubber)
  rod(k, [0.035, 0.005, -0.1], [0.085, 0.005, -0.105], 0.008, c.rubber)
}

/** A wall access point; the light is amber when it is not well, and out when it has no power. */
export function accessPoint(k: Kit, light: 'on' | 'trouble' | 'off' = 'on') {
  k.box(0, 0, -0.018, 0.24, 0.24, 0.022, c.steelDark, soft)
  for (const x of [-0.095, 0.095]) for (const y of [0.025, 0.215]) disc(k, x, y, -0.006, 0.008, 0.004, c.steelLight)
  disc(k, 0, 0.12, 0.006, 0.102, 0.022, c.steelLight)
  disc(k, 0, 0.12, 0.026, 0.095, 0.022, c.white)
  disc(k, 0, 0.12, 0.04, 0.066, 0.008, c.white)
  // Vent slots round the rim.
  for (let i = -2; i <= 2; i++) k.box(i * 0.012, 0.044, 0.037, 0.005, 0.014, 0.002, c.steelDark)
  k.box(0, 0.076, 0.044, 0.022, 0.007, 0.003, light === 'on' ? c.green : light === 'off' ? c.off : c.amber, light === 'off' ? {} : glow)
  // The network lead comes out of the bottom.
  k.box(0, -0.008, -0.004, 0.016, 0.02, 0.012, c.black, soft)
}

/** A desk with three monitors turned towards the chair. Returns the screens, left to right. */
export function analystDesk(k: Kit): (Face & { turn: number })[] {
  for (const x of [-0.765, 0.765]) k.box(x, 0, 0, 0.055, 0.702, 0.68, c.steel, metal)
  k.box(0, 0.702, 0, 1.65, 0.038, 0.76, c.wood, satin)
  const screens = ([[-0.5, -0.13, 0.36], [0, -0.22, 0], [0.5, -0.13, -0.36]] as const).map(([x, z, turn]) => {
    const m = k.at(x, 0.74, z, turn)
    m.box(0, 0, 0, 0.18, 0.014, 0.12, c.steelDark, metal)
    m.box(0, 0.014, -0.02, 0.035, 0.18, 0.028, c.steelDark, metal)
    m.box(0, 0.13, 0, 0.46, 0.28, 0.022, c.blueDark, satin)
    m.box(0, 0.408, 0, 0.46, 0.004, 0.026, c.steelLight, metal)
    return { ...face(m, 0, 0.27, 0.014, 0.425, 0.245), turn }
  })
  k.box(-0.06, 0.74, 0.19, 0.42, 0.018, 0.14, c.black, satin)
  k.box(0.26, 0.74, 0.19, 0.06, 0.024, 0.095, c.black, satin)
  return screens
}

/** A standing cork board with photos, notes and red string. */
export function evidenceBoard(k: Kit) {
  for (const x of [-0.545, 0.545]) {
    k.box(x, 0, 0, 0.045, 1.07, 0.045, c.woodDark, satin)
    k.box(x, 0, 0, 0.045, 0.04, 0.42, c.woodDark, satin)
  }
  k.box(0, 0.65, 0, 1.25, 0.85, 0.036, c.wood, satin)
  k.box(0, 0.69, 0.022, 1.17, 0.77, 0.008, c.cork)
  const pins: [number, number][] = [[-0.36, 1.255], [0.02, 1.275], [0.36, 1.175], [-0.22, 0.915], [0.24, 0.895]]
  pins.forEach(([x, y], i) => {
    k.box(x, y - 0.08, 0.03, 0.2, 0.16, 0.003, i % 2 ? 0xe4cc92 : c.paper)
    if (i === 0) k.box(x, y - 0.045, 0.033, 0.16, 0.1, 0.002, c.fabric)
    else for (let line = 0; line < 3; line++) k.box(x, y - 0.045 + line * 0.028, 0.033, 0.15 - line * 0.02, 0.008, 0.002, c.steelDark)
    k.box(x, y + 0.052, 0.036, 0.016, 0.016, 0.012, c.amber, satin)
  })
  for (const [a, b] of [[0, 1], [1, 2], [0, 3], [3, 4], [1, 4]]) rod(k, [pins[a][0], pins[a][1] + 0.06, 0.044], [pins[b][0], pins[b][1] + 0.06, 0.044], 0.005, c.red)
}

/** A large screen on a post, 1.4 by 0.72. */
export function wallScreen(k: Kit): Face {
  k.box(0, 0, -0.02, 0.36, 0.025, 0.24, c.steelDark, metal)
  k.box(0, 0.025, -0.04, 0.08, 0.3, 0.04, c.steelDark, metal)
  k.box(0, 0.29, 0, 1.4, 0.72, 0.045, c.blueDark, satin)
  k.box(0, 1.01, 0, 1.4, 0.006, 0.05, c.steelLight, metal)
  k.box(0, 0.33, 0.023, 1.32, 0.64, 0.002, 0x1b2740, { surface: 'glow' })
  return face(k, 0, 0.65, 0.027, 1.32, 0.64)
}

/** A steel cabinet with bagged USB sticks on a shelf and a sealed laptop below. */
export function evidenceCabinet(k: Kit, open = false) {
  for (const y of [0, 1.122]) k.box(0, y, 0, 0.72, 0.028, 0.44, c.blue, satin)
  for (const x of [-0.346, 0.346]) k.box(x, 0.028, 0, 0.028, 1.094, 0.44, c.blue, satin)
  k.box(0, 0.028, -0.206, 0.664, 1.094, 0.028, c.blueDark, satin)
  k.box(0, 0.55, -0.01, 0.66, 0.02, 0.38, c.steelLight, metal)
  for (let i = 0; i < 3; i++) {
    k.box(-0.18 + i * 0.16, 0.57, 0.02, 0.085, 0.008, 0.12, c.white, satin)
    k.box(-0.18 + i * 0.16, 0.578, 0.02, 0.022, 0.01, 0.055, c.black, satin)
  }
  k.box(0, 0.028, 0.01, 0.34, 0.026, 0.24, c.steelDark, metal)
  k.box(0.06, 0.054, 0.01, 0.04, 0.002, 0.245, c.red, satin)
  // The door swings on its left edge.
  const door = k.at(-0.332, 0, 0.226, open ? -1.65 : 0)
  door.box(0.332, 0.028, 0.012, 0.664, 1.094, 0.024, c.steel, metal)
  door.box(0.604, 0.62, 0.028, 0.032, 0.032, 0.012, c.amber, satin)
  door.box(0.604, 0.46, 0.032, 0.018, 0.11, 0.022, c.black, satin)
}

/** A laptop, open or shut. Returns its screen when open. */
export function laptop(k: Kit, open = true): Face | undefined {
  k.box(0, 0, 0, 0.34, 0.016, 0.23, c.steel, metal)
  if (!open) return void k.box(0, 0.018, 0, 0.34, 0.012, 0.23, c.blue, satin)
  for (let r = 0; r < 4; r++) for (let n = 0; n < 10; n++) k.box(-0.125 + n * 0.028, 0.016, -0.065 + r * 0.024, 0.023, 0.004, 0.018, c.black)
  k.box(0, 0.016, 0.072, 0.095, 0.002, 0.062, c.steelLight, metal)
  k.box(0, 0.016, -0.139, 0.34, 0.22, 0.012, c.steelDark, { ...metal, tilt: -0.2 })
  k.box(0, 0.032, -0.135, 0.304, 0.185, 0.008, 0x22385c, { surface: 'glow', tilt: -0.2 })
  return face(k, 0, 0.127, -0.129, 0.304, 0.185)
}

/** A monitor, keyboard, mouse and a tower beside them, for a desk top. */
export function desktopPC(k: Kit): Face {
  k.box(0.34, 0, -0.02, 0.19, 0.42, 0.42, c.blue, satin)
  k.box(0.34, 0.352, 0.192, 0.016, 0.016, 0.004, c.green, glow)
  for (const y of [0.22, 0.28]) k.box(0.34, y, 0.192, 0.14, 0.035, 0.004, c.steelLight, metal)
  k.box(-0.08, 0, -0.08, 0.18, 0.014, 0.14, c.steelDark, metal)
  k.box(-0.08, 0.014, -0.1, 0.036, 0.16, 0.028, c.steelDark, metal)
  k.box(-0.08, 0.135, -0.08, 0.5, 0.31, 0.026, c.blueDark, satin)
  k.box(-0.08, 0.155, -0.066, 0.46, 0.27, 0.003, 0x243a5e, { surface: 'glow' })
  k.box(-0.1, 0, 0.16, 0.4, 0.018, 0.13, c.black, satin)
  k.box(0.16, 0, 0.16, 0.06, 0.024, 0.095, c.black, satin)
  return face(k, -0.08, 0.29, -0.063, 0.46, 0.27)
}

/** A reception counter: desk, raised lip at the front, drawers behind. Its top is at 1.09. */
export function receptionDesk(k: Kit, w = 1.5) {
  k.box(0, 0, 0, w - 0.08, 0.08, 0.6, c.black, satin)
  // Two ends and a front, with room for knees between them.
  for (const x of [-w / 2 + 0.025, w / 2 - 0.025]) k.box(x, 0.02, 0, 0.05, 0.72, 0.7, c.wood, soft)
  k.box(0, 0.08, 0.3, w - 0.1, 0.66, 0.05, c.woodDark, satin)
  const panels = Math.max(2, Math.round(w / 0.4)), step = (w - 0.12) / panels
  for (let i = 0; i < panels; i++) k.box(-(w - 0.12) / 2 + step * (i + 0.5), 0.12, 0.33, step - 0.025, 0.56, 0.024, c.wood, { ...soft, jitter: 0.1 })
  k.box(0, 0.71, -0.06, w - 0.1, 0.035, 0.62, c.woodLight, soft)
  k.box(0, 0.74, 0.23, w - 0.04, 0.32, 0.18, c.blue, soft)
  for (const x of [-w / 2 + 0.01, w / 2 - 0.01]) k.box(x, 0.74, 0.23, 0.04, 0.32, 0.22, c.wood, soft)
  k.box(0, 0.775, 0.322, w - 0.1, 0.012, 0.006, c.steelLight, metal)
  k.box(0, 1.058, 0.23, w + 0.04, 0.034, 0.28, c.woodLight, soft)
  // A set of three drawers on one side.
  k.box(w / 2 - 0.29, 0.08, -0.09, 0.44, 0.63, 0.5, c.wood, satin)
  for (let i = 0; i < 3; i++) {
    k.box(w / 2 - 0.29, 0.105 + i * 0.2, -0.348, 0.4, 0.18, 0.018, c.woodDark, soft)
    k.box(w / 2 - 0.29, 0.212 + i * 0.2, -0.372, 0.13, 0.014, 0.012, c.steelLight, soft)
    for (const x of [-0.055, 0.055]) k.box(w / 2 - 0.29 + x, 0.214 + i * 0.2, -0.362, 0.01, 0.01, 0.012, c.steelLight, metal)
  }
}

/** A five-legged office chair facing +z. */
export function officeChair(k: Kit) {
  for (let i = 0; i < 5; i++) {
    const leg = k.at(0, 0, 0, (i / 5) * Math.PI * 2)
    leg.box(0, 0.055, 0.14, 0.04, 0.026, 0.27, c.steel, { ...soft, tilt: 0.07 })
    leg.box(0, 0.022, 0.27, 0.02, 0.03, 0.02, c.steelDark, metal)
    // A castor: a wheel on its side under the end of the leg.
    leg.box(0, 0.007, 0.275, 0.048, 0.034, 0.048, c.rubber, { ...round, roll: Math.PI / 2 })
  }
  k.box(0, 0.06, 0, 0.08, 0.05, 0.08, c.steel, round)
  k.box(0, 0.1, 0, 0.062, 0.19, 0.062, c.black, round)
  k.box(0, 0.29, 0, 0.038, 0.12, 0.038, c.steelLight, round)
  k.box(0, 0.4, -0.02, 0.2, 0.035, 0.24, c.black, soft)
  rod(k, [0.08, 0.412, 0.02], [0.24, 0.39, 0.06], 0.014, c.black)
  k.box(0, 0.43, 0.005, 0.46, 0.07, 0.44, c.fabric, soft)
  // The back: a bent steel stem and a cushion in two panels that leans a little.
  k.box(0, 0.405, -0.19, 0.06, 0.02, 0.14, c.steelDark, metal)
  rod(k, [0, 0.415, -0.255], [0, 0.66, -0.27], 0.04, c.steelDark)
  k.box(0, 0.565, -0.232, 0.4, 0.17, 0.055, c.fabric, { ...soft, tilt: -0.02 })
  k.box(0, 0.738, -0.244, 0.42, 0.25, 0.05, c.fabric, { ...soft, tilt: -0.1 })
  for (const x of [-0.248, 0.248]) {
    k.box(x * 0.92, 0.41, -0.04, 0.07, 0.022, 0.05, c.black, satin)
    k.box(x, 0.41, -0.04, 0.026, 0.23, 0.04, c.black, soft)
    k.box(x, 0.635, -0.01, 0.055, 0.032, 0.25, c.black, soft)
  }
}

/** A floor lamp; off, the shade is plain cloth. The case adds the light it gives. */
export function floorLamp(k: Kit, on = true) {
  k.box(0, 0, 0, 0.3, 0.022, 0.3, c.steelDark, round)
  k.box(0, 0.022, 0, 0.2, 0.018, 0.2, c.steelDark, { ...satin, shape: 'taper' })
  k.box(0, 0.035, 0, 0.026, 1.45, 0.026, c.steelLight, round)
  for (const y of [0.55, 1.05]) k.box(0, y, 0, 0.038, 0.022, 0.038, c.steelDark, round)
  // A switch on a short cord, and the shade with a band at each edge.
  rod(k, [0, 1.44, 0], [0.09, 1.3, 0.05], 0.005, c.black)
  disc(k, 0.09, 1.29, 0.05, 0.012, 0.014, c.amber)
  const shade = (y: number, w: number, h: number, color: number, power: number) =>
    k.box(0, y, 0, w, h, w, color, on ? { surface: 'glow', shape: 'taper', power } : { ...satin, shape: 'taper' })
  shade(1.4, 0.44, 0.26, on ? 0xe8b260 : 0x8a7c66, 1.05)
  k.box(0, 1.392, 0, 0.45, 0.016, 0.45, on ? 0xb9834a : 0x75684f, on ? { surface: 'glow', shape: 'round' } : round)
  k.box(0, 1.656, 0, 0.3, 0.014, 0.3, on ? 0xb9834a : 0x75684f, on ? { surface: 'glow', shape: 'round' } : round)
  k.box(0, 1.67, 0, 0.03, 0.03, 0.03, c.steelLight, round)
}

/** A coat stand with a coat on one hook and an umbrella leaning on it. */
export function coatStand(k: Kit) {
  k.box(0, 0, 0, 0.38, 0.024, 0.38, c.woodDark, round)
  k.box(0, 0.024, 0, 0.2, 0.05, 0.2, c.woodDark, { ...satin, shape: 'taper' })
  k.box(0, 0.06, 0, 0.048, 1.68, 0.048, c.wood, round)
  k.box(0, 1.74, 0, 0.07, 0.035, 0.07, c.woodDark, { ...satin, shape: 'taper' })
  for (let i = 0; i < 4; i++) {
    const hook = k.at(0, 0, 0, (i / 4) * Math.PI * 2)
    rod(hook, [0, 1.6, 0], [0, 1.66, 0.11], 0.022, c.steelLight)
    hook.box(0, 1.65, 0.113, 0.032, 0.028, 0.032, c.steelLight, round)
  }
  // The coat hangs from the front hook: collar, sloping shoulders, a body that widens towards the hem, arms and buttons.
  k.box(0, 1.555, 0.112, 0.13, 0.07, 0.11, c.blueDark, soft)
  for (const s of [-1, 1]) k.box(s * 0.076, 1.47, 0.122, 0.18, 0.08, 0.14, c.coat, { shape: 'soft', roll: -s * 0.42 })
  k.box(0, 1.02, 0.128, 0.31, 0.5, 0.17, c.coat, { shape: 'taper' })
  k.box(0, 0.79, 0.13, 0.33, 0.25, 0.19, c.coat, { shape: 'soft' })
  for (const s of [-1, 1]) {
    rod(k, [s * 0.14, 1.48, 0.12], [s * 0.2, 1.2, 0.13], 0.085, c.coat)
    rod(k, [s * 0.2, 1.22, 0.13], [s * 0.215, 0.92, 0.16], 0.072, c.coat)
    k.box(s * 0.215, 0.9, 0.16, 0.078, 0.03, 0.078, c.blueDark, soft)
    rod(k, [0, 1.56, 0.19], [s * 0.065, 1.36, 0.214], 0.03, c.blueDark)
    k.box(s * 0.09, 0.98, 0.222, 0.09, 0.016, 0.008, c.blueDark, soft)
  }
  k.box(0, 0.8, 0.224, 0.012, 0.55, 0.008, c.blueDark, satin)
  for (let i = 0; i < 4; i++) disc(k, 0.028, 0.88 + i * 0.13, 0.23 - i * 0.006, 0.012, 0.01, c.steelLight)
  // The umbrella: tip, furled cloth with its strap, and a crook handle.
  rod(k, [-0.215, 0.022, -0.02], [-0.2, 0.1, -0.02], 0.012, c.steelLight)
  rod(k, [-0.2, 0.09, -0.02], [-0.155, 0.36, -0.02], 0.045, c.blue)
  rod(k, [-0.16, 0.33, -0.02], [-0.11, 0.66, -0.02], 0.07, c.blue)
  rod(k, [-0.137, 0.48, -0.02], [-0.132, 0.52, -0.02], 0.08, c.blueDark)
  rod(k, [-0.11, 0.65, -0.02], [-0.07, 0.86, -0.02], 0.018, c.woodLight)
  rod(k, [-0.07, 0.855, -0.02], [-0.035, 0.89, -0.02], 0.024, c.wood)
  rod(k, [-0.038, 0.89, -0.02], [-0.012, 0.852, -0.02], 0.024, c.wood)
}

/** An old beige tower with drive bays, vents and a warning label. */
export function dustyServer(k: Kit): Face {
  k.box(0, 0, 0, 0.24, 0.48, 0.52, 0x9a9184, satin)
  for (let i = 0; i < 4; i++) k.box(0, 0.12 + i * 0.058, 0.262, 0.18, 0.042, 0.006, c.steelDark, metal)
  for (let i = 0; i < 5; i++) k.box(0, 0.36 + i * 0.018, 0.262, 0.16, 0.009, 0.004, c.black)
  k.box(0, 0.02, 0.262, 0.14, 0.07, 0.003, c.amber, satin)
  return face(k, 0, 0.055, 0.266, 0.14, 0.07)
}

/** An examination couch with a paper sheet and roll, and a step in front. */
export function examBed(k: Kit) {
  for (const x of [-0.78, 0.78]) for (const z of [-0.28, 0.28]) k.box(x, 0, z, 0.05, 0.56, 0.05, c.steelLight, metal)
  k.box(0, 0.55, 0, 1.85, 0.09, 0.72, c.blue, satin)
  k.box(0.12, 0.64, 0, 1.2, 0.008, 0.66, c.paper)
  k.box(-0.86, 0.648, 0, 0.08, 0.08, 0.64, c.paper, satin)
  k.box(0, 0.184, 0.56, 0.42, 0.032, 0.26, c.steel, metal)
  for (const x of [-0.17, 0.17]) for (const z of [0.46, 0.66]) k.box(x, 0, z, 0.03, 0.184, 0.03, c.steelLight, metal)
}

/** A wall cabinet of medicine boxes behind a framed door. The glass is left out, so what is inside can be seen. */
export function medicineCabinet(k: Kit, open = false) {
  for (const y of [0, 0.838]) k.box(0, y, 0, 0.68, 0.022, 0.28, c.white, satin)
  for (const x of [-0.329, 0.329]) k.box(x, 0.022, 0, 0.022, 0.816, 0.28, c.white, satin)
  k.box(0, 0.022, -0.129, 0.636, 0.816, 0.022, c.steelLight, satin)
  k.box(0, 0.42, -0.01, 0.636, 0.018, 0.24, c.steel, metal)
  for (const [x, y, w, h, color] of [[-0.18, 0.438, 0.11, 0.14, c.blue], [0, 0.438, 0.09, 0.1, c.amber], [0.17, 0.438, 0.12, 0.12, c.card], [-0.14, 0.022, 0.14, 0.15, c.paper], [0.12, 0.022, 0.12, 0.11, c.blue]]) {
    k.box(x, y, 0, w, h, 0.09, color)
    k.box(x, y + h * 0.3, 0.047, w * 0.7, h * 0.3, 0.002, c.paper)
  }
  const door = k.at(-0.318, 0, 0.146, open ? -1.55 : 0)
  for (const x of [0.014, 0.622]) door.box(x, 0.022, 0.009, 0.028, 0.816, 0.018, c.steel, metal)
  for (const y of [0.022, 0.81]) door.box(0.318, y, 0.009, 0.58, 0.028, 0.018, c.steel, metal)
  door.box(0.62, 0.38, 0.026, 0.014, 0.08, 0.014, c.black, satin)
}

/** A cork notice board 1.05 wide with three sheets. Its foot is its bottom edge, to hang on a wall. */
export function noticeBoard(k: Kit): Face[] {
  k.box(0, 0.02, -0.006, 1.02, 0.68, 0.02, c.woodDark)
  k.box(0, 0.04, 0.014, 0.97, 0.64, 0.012, c.cork)
  for (const y of [0, 0.672]) k.box(0, y, 0.008, 1.05, 0.048, 0.036, c.wood, soft)
  for (const x of [-0.501, 0.501]) k.box(x, 0.046, 0.008, 0.048, 0.628, 0.036, c.wood, soft)
  for (const x of [-0.5, 0.5]) for (const y of [0.018, 0.69]) k.box(x, y, 0.027, 0.012, 0.012, 0.003, c.steelLight, metal)
  // Small cards tucked round the three sheets.
  for (const [x, y, roll, color] of [[-0.39, 0.085, 0.12, 0xe6d29a], [-0.15, 0.545, -0.08, c.paper], [0.16, 0.08, -0.1, 0x9fb6cc], [0.4, 0.55, 0.14, 0xe6d29a]]) {
    k.box(x, y, 0.0215, 0.11, 0.075, 0.002, color, { roll })
    k.box(x, y + 0.056, 0.026, 0.012, 0.012, 0.01, c.red, satin)
  }
  return [-0.3, 0, 0.3].map((x, i) => {
    k.box(x + 0.006, 0.234, 0.022, 0.24, 0.24, 0.002, c.woodDark)
    k.box(x, 0.24, 0.026, 0.24, 0.24, 0.003, i === 1 ? 0xe6d29a : c.paper)
    disc(k, x, 0.458, 0.033, 0.011, 0.014, [c.amber, c.red, c.blue][i])
    return face(k, x, 0.36, 0.03, 0.24, 0.24)
  })
}

/** A three-drawer filing cabinet; `open` pulls the top drawer out. */
export function filingCabinet(k: Kit, open = false) {
  k.box(0, 0, -0.025, 0.43, 0.045, 0.48, c.black, satin)
  k.box(0, 0.035, -0.015, 0.46, 1.0, 0.53, c.steel, soft)
  k.box(0, 1.025, -0.012, 0.47, 0.028, 0.545, c.steelLight, soft)
  for (let i = 0; i < 3; i++) {
    const out = open && i === 2 ? 0.26 : 0, y = 0.055 + i * 0.32, z = 0.262 + out
    // The dark gap a drawer sits in, then its front, handle and card holder.
    k.box(0, y - 0.008, 0.2505, 0.436, 0.306, 0.002, c.black)
    k.box(0, y, z, 0.42, 0.29, 0.022, c.blue, soft)
    k.box(0, y + 0.18, z + 0.028, 0.14, 0.022, 0.014, c.steelLight, soft)
    for (const x of [-0.06, 0.06]) k.box(x, y + 0.183, z + 0.016, 0.014, 0.016, 0.014, c.steelLight, metal)
    k.box(0, y + 0.085, z + 0.012, 0.086, 0.056, 0.004, c.steelLight, metal)
    k.box(0, y + 0.092, z + 0.0145, 0.068, 0.04, 0.001, c.paper)
    if (!out) continue
    const mid = 0.262 + out / 2 - 0.012
    k.box(0, y + 0.035, mid, 0.37, 0.012, out, c.steelDark, metal)
    for (const x of [-0.185, 0.185]) {
      k.box(x, y + 0.04, mid, 0.01, 0.17, out, c.steel, metal)
      k.box(x * 1.06, y + 0.12, mid - 0.04, 0.008, 0.02, out, c.steelLight, metal)
    }
    // Hanging folders, each a little out of true, with tabs.
    for (let f = 0; f < 6; f++) {
      const at = 0.28 + f * 0.033, high = 0.19 + ((f * 7) % 3) * 0.008
      k.box(0, y + 0.047, at, 0.34, high, 0.008, f % 2 ? c.card : c.woodLight, { tilt: ((f % 3) - 1) * 0.07, jitter: 0.12 })
      k.box(-0.12 + (f % 4) * 0.075, y + 0.047 + high, at, 0.05, 0.022, 0.004, f === 3 ? c.amber : c.paper)
    }
  }
  disc(k, 0.17, 0.99, 0.266, 0.016, 0.012, c.steelLight)
}

/** A round clock showing a set time. Its foot is its lowest point. */
export function wallClock(k: Kit, hour = 9, minute = 42) {
  disc(k, 0, 0.22, -0.006, 0.19, 0.03, c.blueDark)
  disc(k, 0, 0.22, 0.012, 0.2, 0.012, c.paper)
  // A raised rim, twelve short lengths round the face.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + Math.PI / 12
    k.box(Math.sin(a) * 0.207, 0.22 + Math.cos(a) * 0.207 - 0.014, 0.012, 0.116, 0.028, 0.044, c.blue, { ...satin, roll: -a })
  }
  const hand = (turn: number, length: number, thick: number, color: number, z: number) =>
    rod(k, [-Math.sin(turn * Math.PI * 2) * 0.025, 0.22 - Math.cos(turn * Math.PI * 2) * 0.025, z],
      [Math.sin(turn * Math.PI * 2) * length, 0.22 + Math.cos(turn * Math.PI * 2) * length, z], thick, color)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, main = i % 3 === 0, from = main ? 0.14 : 0.156
    rod(k, [Math.sin(a) * from, 0.22 + Math.cos(a) * from, 0.02], [Math.sin(a) * 0.176, 0.22 + Math.cos(a) * 0.176, 0.02], main ? 0.012 : 0.006, c.blueDark)
  }
  hand(((hour % 12) + minute / 60) / 12, 0.1, 0.016, c.black, 0.028)
  hand(minute / 60, 0.158, 0.01, 0xb68136, 0.036)
  disc(k, 0, 0.22, 0.042, 0.016, 0.012, c.black)
}
