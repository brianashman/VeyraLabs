import type { Kit } from './kit'

/**
 * The computers, printers and telephones every place shares. Each is built of boxes around its own origin, standing on
 * what it is put on and facing +z, so a place turns and stands it with `kit.at(x, y, z, turn)`. Screens are left to the
 * caller: a place shows its own state there, at the height and depth given back.
 */
const metal = { surface: 'metal' as const }, satin = { surface: 'satin' as const }
const BLACK = 0x0b0d0f, DARK = 0x1a1d20, BEZEL = 0x121416, CASE = 0x23262a, KEY = 0x3c4147
const LIT = 0x6fbf8a

/** A screen on a stand. `lift` is how far the bottom of the screen is above the desk. */
export function monitorBody(k: Kit, w: number, h: number, lift = 0.11) {
  k.box(0, 0, 0, 0.24, 0.012, 0.17, DARK, metal)
  k.box(0, 0.012, -0.005, 0.17, 0.008, 0.12, CASE, metal)
  k.box(0, 0.018, -0.035, 0.05, lift + 0.08, 0.026, DARK, metal)
  k.box(0, lift + 0.04, -0.028, 0.09, 0.09, 0.02, CASE, metal)
  // The panel, its chin with a badge and a power light, and the housing behind with its vents.
  k.box(0, lift, 0, w + 0.03, h + 0.034, 0.028, BEZEL, satin)
  k.box(0, lift + 0.004, 0.0142, 0.05, 0.007, 0.001, 0x8a9096, metal)
  k.box(w / 2 - 0.02, lift + 0.005, 0.0142, 0.008, 0.005, 0.001, LIT, { surface: 'glow', power: 1.8 })
  k.box(0, lift + h * 0.18, -0.022, w * 0.56, h * 0.6, 0.022, CASE, satin)
  for (let i = 0; i < 5; i++) k.box(0, lift + h * 0.56 + i * 0.016, -0.0335, w * 0.36, 0.006, 0.002, BLACK)
  // Its lead, down the back of the neck to the desk.
  k.box(0.035, 0.008, -0.055, 0.009, lift + h * 0.2, 0.009, BLACK)
  k.box(0.035, 0.001, -0.055, 0.03, 0.005, 0.03, BLACK, { shape: 'round' })
  return { y: lift + 0.015 + h / 2, z: 0.019 }
}

/** A keyboard with its mouse beside it. The tops of the keys are 0.027 above what it lies on. */
export function keyboardBody(k: Kit, { w = 0.46, shell = CASE, keys = KEY, mouse = true } = {}) {
  k.box(0, 0, 0, w, 0.018, 0.16, shell, satin)
  const across = 13, step = (w - 0.03) / across
  for (let row = 0; row < 4; row++) {
    const z = -0.056 + row * 0.029
    // The end keys of the lower rows are the wide ones: Tab, Caps, Shift.
    const wide = row === 0 ? 1 : 1 + row * 0.35
    const rest = (across - wide * 2) / Math.round(across - wide * 2)
    let x = -w / 2 + 0.015
    for (let i = 0; i < Math.round(across - wide * 2) + 2; i++) {
      const units = i === 0 || x > w / 2 - 0.015 - step * (wide + 0.5) ? wide : rest
      k.box(x + (units * step) / 2, 0.018, z, units * step - 0.006, 0.009, 0.023, keys, { jitter: 0.16 })
      x += units * step
      if (x > w / 2 - 0.02) break
    }
  }
  for (const [u, n] of [[-0.36, 1.4], [-0.25, 1.2], [0, 5.6], [0.25, 1.2], [0.36, 1.4]]) k.box(u * w, 0.018, 0.06, n * step - 0.006, 0.009, 0.023, keys, { jitter: 0.1 })
  k.box(w / 2 - 0.03, 0.018, -0.073, 0.02, 0.002, 0.006, LIT, { surface: 'glow', power: 1.4 })
  if (!mouse) return
  const m = k.at(w / 2 + 0.09, 0, 0.012)
  m.box(0, 0, 0, 0.062, 0.02, 0.1, shell, { ...satin, shape: 'soft' })
  m.box(0, 0.016, 0.008, 0.054, 0.014, 0.066, shell, { ...satin, shape: 'soft' })
  m.box(0, 0.027, -0.022, 0.002, 0.003, 0.036, BLACK)
  m.box(0, 0.026, -0.024, 0.01, 0.008, 0.02, 0x8a9096, metal)
}

/** A laptop, open or shut. The lid leans back by `tilt` about its own middle, which is `lidZ` from the middle of the base. */
export function laptopBody(k: Kit, { open = true, w = 0.34, d = 0.23, lid = 0.22, tilt = -0.2, lidZ = -0.139, shell = 0x6d7378 } = {}) {
  k.box(0, 0.002, 0, w, 0.014, d, shell, metal)
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(x * (w / 2 - 0.03), 0, z * (d / 2 - 0.025), 0.03, 0.002, 0.012, BLACK)
  // Sockets down the sides.
  for (const [side, z, long] of [[-1, -0.05, 0.018], [-1, -0.02, 0.014], [-1, 0.008, 0.014], [1, -0.04, 0.026], [1, 0, 0.008]]) k.box(side * (w / 2 + 0.0005), 0.006, z, 0.002, 0.006, long, BLACK)
  if (!open) {
    k.box(0, 0.016, 0, w, 0.012, d, shell, metal)
    k.box(0, 0.028, 0, 0.04, 0.001, 0.03, 0xc3c8cc, metal)
    return
  }
  k.box(0, 0.016, -d * 0.11, w - 0.04, 0.001, d * 0.46, DARK, satin)
  const step = (w - 0.052) / 12
  for (let row = 0; row < 5; row++) {
    const z = -d * 0.3 + row * d * 0.092
    for (let key = 0; key < 12; key++) {
      if (row === 4 && key > 3 && key < 8) continue
      k.box(-w / 2 + 0.026 + (key + 0.5) * step, 0.0165, z, step - 0.005, 0.004, d * 0.074, KEY, { jitter: 0.14 })
    }
  }
  k.box(0, 0.0165, -d * 0.3 + 4 * d * 0.092, step * 4 - 0.005, 0.004, d * 0.074, KEY)
  k.box(0, 0.016, d * 0.31, w * 0.31, 0.0012, d * 0.27, 0x40474d, metal)
  k.box(0, 0.016, d * 0.31, w * 0.29, 0.002, d * 0.25, 0x8a9096, metal)
  for (const x of [-w * 0.3, w * 0.3]) k.box(x, 0.012, -d / 2 - 0.004, 0.05, 0.012, 0.016, DARK, metal)
  k.box(0, 0.016, lidZ, w, lid, 0.01, shell, { ...metal, tilt })
  // The screen's surround and camera, on the lid's near face.
  const face = (up: number, out: number): [number, number] => [0.016 + lid / 2 + up * Math.cos(tilt) - out * Math.sin(tilt), lidZ + up * Math.sin(tilt) + out * Math.cos(tilt)]
  const [by, bz] = face(0, 0.0052)
  k.box(0, by - (lid - 0.008) / 2, bz, w - 0.008, lid - 0.008, 0.001, BEZEL, { ...satin, tilt })
  const [cy, cz] = face(lid / 2 - 0.009, 0.0062)
  k.box(0, cy - 0.002, cz, 0.006, 0.004, 0.001, 0x2a3f55, { surface: 'glow', tilt })
}

/** A tower PC, its front facing +z: 0.22 wide, 0.46 high and 0.48 deep. */
export function towerBody(k: Kit, shell = 0x1c1f23) {
  for (const x of [-0.08, 0.08]) for (const z of [-0.19, 0.19]) k.box(x, 0, z, 0.03, 0.012, 0.03, BLACK)
  k.box(0, 0.012, 0, 0.22, 0.448, 0.48, shell, satin)
  k.box(0, 0.026, 0.243, 0.2, 0.42, 0.006, DARK, satin)
  // A drive slot, two sockets, the power button and its light, and the intake below.
  k.box(0, 0.4, 0.247, 0.16, 0.03, 0.002, CASE, metal)
  k.box(0, 0.414, 0.249, 0.12, 0.004, 0.001, BLACK)
  for (const x of [-0.05, -0.02]) k.box(x, 0.358, 0.247, 0.02, 0.008, 0.002, 0x2f6fb0, metal)
  k.box(0.055, 0.352, 0.247, 0.022, 0.022, 0.004, 0x8a9096, { ...metal, shape: 'soft' })
  k.box(0.022, 0.359, 0.247, 0.006, 0.006, 0.002, 0x57b7ff, { surface: 'glow', power: 2 })
  for (let i = 0; i < 9; i++) k.box(0, 0.06 + i * 0.026, 0.247, 0.15, 0.011, 0.002, BLACK)
  for (let i = 0; i < 6; i++) k.box(0.111, 0.1 + i * 0.022, -0.08, 0.002, 0.008, 0.19, BLACK)
}

/** A tower server with drives in the front behind their handles: `front` +z, any size. */
export function serverBody(k: Kit, w: number, h: number, d: number, shell = 0x6b747c) {
  k.box(0, 0, 0, w, h, d, shell, satin)
  const front = d / 2
  k.box(0, 0.015, front + 0.002, w - 0.02, h - 0.03, 0.004, CASE, satin)
  const bay = (w - 0.1) / 3
  for (let i = 0; i < 3; i++) {
    const x = -w / 2 + 0.025 + bay * (i + 0.5)
    k.box(x, 0.03, front + 0.006, bay - 0.014, h * 0.45, 0.006, 0x2b3137, metal)
    for (let j = 0; j < 4; j++) k.box(x, 0.075 + j * 0.022, front + 0.0095, bay - 0.04, 0.008, 0.002, BLACK)
    k.box(x, 0.04, front + 0.012, bay - 0.03, 0.014, 0.008, 0xc27a2c, satin)
    k.box(x + bay / 2 - 0.022, 0.03 + h * 0.45 - 0.022, front + 0.01, 0.006, 0.006, 0.002, LIT, { surface: 'glow', power: 0.8 })
  }
  k.box(w / 2 - 0.035, h * 0.58, front + 0.006, 0.02, 0.02, 0.006, 0x8a9096, { ...metal, shape: 'soft' })
  for (let i = 0; i < 6; i++) k.box(-0.04, h - 0.1 + i * 0.012, front + 0.005, w * 0.55, 0.005, 0.002, BLACK)
  for (const x of [-1, 1]) for (let i = 0; i < 7; i++) k.box(x * (w / 2 + 0.001), h * 0.25 + i * 0.022, -d * 0.1, 0.002, 0.008, d * 0.45, BLACK)
}

/** An office printer: the paper drawer, the tray its pages come out in, its panel and the scanner lid on top. */
export function printerBody(k: Kit, w: number, h: number, d: number, { shell = 0xa9aba4, trim = 0x3a3f44 } = {}) {
  const front = d / 2, mouth = h * 0.4
  k.box(0, 0.008, 0, w, h - 0.008, d, shell, satin)
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(x * (w / 2 - 0.035), 0, z * (d / 2 - 0.035), 0.04, 0.008, 0.04, BLACK)
  // Paper drawer, with its handle and the window that shows how much is left.
  k.box(0, 0.02, front + 0.004, w - 0.06, h * 0.22, 0.008, shell, satin)
  k.box(0, 0.02 + h * 0.13, front + 0.01, w * 0.3, h * 0.05, 0.006, trim, satin)
  k.box(w * 0.38, 0.03, front + 0.0095, 0.012, h * 0.16, 0.002, 0xe4e2d8)
  // The mouth the pages come out of, the tray under it and what is in the tray.
  k.box(0, mouth - 0.012, front + 0.002, w * 0.7, h * 0.17, 0.004, BLACK)
  k.box(0, mouth - 0.022, front + 0.085, w * 0.66, 0.01, 0.17, trim, satin)
  for (const x of [-1, 1]) k.box(x * w * 0.32, mouth - 0.016, front + 0.085, 0.012, 0.016, 0.17, trim, satin)
  k.box(0, mouth - 0.012, front + 0.085, w * 0.55, 0.012, 0.15, 0xe4e2d8)
  k.box(0.008, mouth, front + 0.09, w * 0.55, 0.002, 0.15, 0xf4f1e8, { turn: 0.035 })
  // Panel: a small screen, its keys and the green one.
  k.box(w * 0.33, h - 0.06, front + 0.003, w * 0.24, 0.055, 0.006, BEZEL, satin)
  for (let i = 0; i < 3; i++) k.box(w * 0.33 - 0.035 + i * 0.024, h - 0.083, front + 0.007, 0.014, 0.01, 0.003, 0x8a9096, metal)
  k.box(w * 0.33 + 0.045, h - 0.083, front + 0.007, 0.012, 0.012, 0.003, 0x3c945c, satin)
  // Scanner lid with its hinges, over a dark line of glass.
  k.box(0, h, -0.01, w - 0.03, 0.01, d - 0.05, 0x1b2026, metal)
  k.box(0, h + 0.01, -0.02, w - 0.02, 0.035, d - 0.05, trim, { ...satin, shape: 'soft' })
  k.box(0, h + 0.02, front - 0.045, w * 0.2, 0.012, 0.008, BLACK)
  for (const x of [-1, 1]) k.box(x * w * 0.3, h, -d / 2 + 0.02, 0.05, 0.05, 0.02, CASE, metal)
  // Side vents.
  for (const x of [-1, 1]) for (let i = 0; i < 6; i++) k.box(x * (w / 2 + 0.001), h * 0.5 + i * 0.018, -d * 0.12, 0.002, 0.007, d * 0.36, BLACK)
}

/** The cupboard a printer stands on: two doors with handles over a recessed foot. */
export function cupboardBody(k: Kit, w: number, h: number, d: number, color: number) {
  k.box(0, 0, -0.02, w - 0.04, 0.05, d - 0.06, BLACK)
  k.box(0, 0.05, 0, w, h - 0.08, d, color, satin)
  k.box(0, h - 0.03, 0.006, w + 0.02, 0.03, d + 0.02, color, satin)
  for (const x of [-1, 1]) {
    k.box(x * w * 0.25, 0.07, d / 2 + 0.004, w / 2 - 0.02, h - 0.12, 0.008, color, satin)
    k.box(x * 0.035, h * 0.55, d / 2 + 0.014, 0.012, h * 0.18, 0.012, 0xaeb2b5, metal)
  }
}

/** A desk telephone, 0.22 wide and 0.18 deep, its handset resting on the left. */
export function phoneBody(k: Kit, shell = 0x2a2e33) {
  k.box(0, 0, 0, 0.22, 0.042, 0.18, shell, { ...satin, shape: 'soft' })
  // The leaning head with its screen.
  k.box(0.042, 0.038, -0.045, 0.125, 0.018, 0.08, shell, { ...satin, tilt: 0.35 })
  k.box(0.042, 0.0485, -0.045, 0.095, 0.01, 0.048, 0x7fb8a0, { surface: 'glow', power: 0.9, tilt: 0.35 })
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) k.box(0.012 + c * 0.032, 0.042, 0.012 + r * 0.021, 0.022, 0.006, 0.014, 0xc9ccc8, satin)
  for (let i = 0; i < 3; i++) k.box(-0.022, 0.042, 0.015 + i * 0.026, 0.014, 0.004, 0.012, [0x3c945c, 0x8a9096, 0xb04a34][i], satin)
  k.box(-0.068, 0.058, -0.002, 0.036, 0.022, 0.15, BEZEL, { ...satin, shape: 'soft' })
  for (const z of [-0.075, 0.07]) {
    k.box(-0.068, 0.042, z, 0.05, 0.022, 0.044, BEZEL, { ...satin, shape: 'soft' })
    k.box(-0.068, 0.06, z, 0.05, 0.024, 0.044, BEZEL, { ...satin, shape: 'soft' })
  }
  // The curly lead, and the line out of the back.
  for (let i = 0; i < 11; i++) k.box(-0.11 - Math.sin((i / 10) * Math.PI) * 0.028 + (i % 2) * 0.006, 0.004, 0.075 - i * 0.012, 0.012, 0.008, 0.007, BLACK)
  k.box(0.05, 0.001, -0.087, 0.022, 0.012, 0.022, BLACK, { shape: 'round' })
}

/**
 * A small network switch screwed to a wall on two brackets, its sockets facing +z. `lit` says which of them have a
 * cable in and a link. Gives back where each socket's face is.
 */
export function switchBody(k: Kit, lit: boolean[]) {
  for (const x of [-0.228, 0.228]) {
    k.box(x, -0.008, -0.064, 0.036, 0.1, 0.006, 0x8a9096, metal)
    for (const y of [0.002, 0.074]) k.box(x, y, -0.058, 0.012, 0.012, 0.005, CASE, { ...metal, shape: 'soft' })
  }
  k.box(0, 0, 0, 0.42, 0.085, 0.128, 0xd4d7d2, { ...satin, shape: 'soft' })
  k.box(0, 0.006, 0.065, 0.4, 0.073, 0.003, CASE, satin)
  for (let i = 0; i < 7; i++) k.box(-0.11 + i * 0.037, 0.0848, -0.01, 0.014, 0.002, 0.08, 0x6b7378)
  return lit.map((on, i): [number, number, number] => {
    const x = -0.1575 + i * 0.045
    k.box(x, 0.016, 0.067, 0.03, 0.028, 0.003, 0x8a9096, metal)
    k.box(x, 0.019, 0.069, 0.022, 0.019, 0.002, BLACK)
    k.box(x, 0.055, 0.068, 0.009, 0.007, 0.002, on ? LIT : 0x39413c, on ? { surface: 'glow', power: 1.8 } : satin)
    return [x, 0.03, 0.07]
  })
}
