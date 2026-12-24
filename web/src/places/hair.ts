/**
 * Hair: a close cap that comes out of the skin along the hairline, and locks combed over it from the parting or the
 * crown, each a tapering strip with a rounded back. In head heights, like the head.
 */
import * as THREE from 'three'
import type { Shape } from './head'

const { lerp, smoothstep } = THREE.MathUtils
const MID = new THREE.Vector3(0, 0.585, -0.023), SIZE = new THREE.Vector3(0.335, 0.415, 0.402), N = 2.25

export type Piece = { shape: THREE.BufferGeometry }
type Put = (shape: THREE.BufferGeometry) => void

/** A steady row of numbers from 0 to 1 for a head's own small differences. */
export function chance(seed: number) {
  let n = seed * 7919 + 13
  return () => { n = (n * 16807) % 2147483647; return n / 2147483647 }
}

function sheet(spots: number[], shades: number[], rows: number, cols: number) {
  const index: number[] = []
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
    const a = j * cols + i, b = a + cols
    index.push(a, a + 1, b, a + 1, b + 1, b)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** Where hair starts, by the angle from straight ahead: forehead, temple, before the ear, behind it, nape. */
export type Hairline = [forehead: number, temple: number, ear: number, behind: number, nape: number]
const spotsAt = [0, 0.85, 1.42, 1.85, Math.PI]
export function lineAt(line: Hairline, a: number) {
  const b = Math.abs(a), i = Math.max(1, spotsAt.findIndex((s) => s >= b))
  return lerp(line[i - 1], line[i], smoothstep(b, spotsAt[i - 1], spotsAt[i]))
}

/** The close cap under the locks, `puff` thick. */
export function cap(shape: Shape, line: Hairline, puff: number, color: THREE.Color, rough = 0) {
  const spots: number[] = [], shades: number[] = [], p = new THREE.Vector3(), out = new THREE.Vector3(), c = new THREE.Color()
  const ROWS = 34, COLS = 73
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    const a = ((i / (COLS - 1)) * 2 - 1) * Math.PI, k = j / (ROWS - 1)
    const t = k < 0.6 ? lerp(0.02, 0.66, k / 0.6) : 0.66 + 0.34 * Math.sin(((k - 0.6) / 0.4) * Math.PI / 2)
    shape.at(a, t, p)
    const above = p.y - lineAt(line, a)
    const grain = rough * (Math.sin(a * 23 + p.y * 40) * 0.5 + Math.sin(a * 41 - p.y * 31) * 0.5)
    const lift = lerp(-0.03, puff, smoothstep(above, -0.05, 0.07)) - 0.12 * smoothstep(-above, 0.06, 0.2) + grain * smoothstep(above, 0, 0.08)
    out.set(p.x / SIZE.x ** 2, Math.max(0, p.y - MID.y) / SIZE.y ** 2, (p.z - MID.z) / SIZE.z ** 2).normalize()
    p.addScaledVector(out, lift)
    spots.push(p.x, p.y, p.z)
    c.copy(color).multiplyScalar(0.72 + 0.28 * smoothstep(above, 0.01, 0.14) + grain * 6)
    shades.push(c.r, c.g, c.b)
  }
  return sheet(spots, shades, ROWS, COLS)
}

export type Lock = {
  /** Where on the crown it starts: across and forward, as parts of the head's own size. */
  from: [x: number, z: number]
  /** Where it ends: the angle round the head, and the height. */
  to: [a: number, y: number]
  wide: number; thick: number
  /** How far off the head it is carried in the middle and at its end. */
  lift: number; end: number
  /** Sideways bend, for waves. */
  wave?: number; tip?: number; shade?: number
}

export function lock(l: Lock, color: THREE.Color) {
  const STEPS = 15, ACROSS = 7
  const start = new THREE.Vector3(l.from[0], 0, l.from[1])
  start.y = Math.max(0, 1 - Math.abs(start.x) ** N - Math.abs(start.z) ** N) ** (1 / N)
  start.normalize()
  const down = Math.max(0, MID.y - l.to[1]), high = Math.max(0, (l.to[1] - MID.y) / SIZE.y)
  const goal = new THREE.Vector3(Math.sin(l.to[0]), 0, Math.cos(l.to[0])).multiplyScalar(Math.max(0.05, 1 - high ** N) ** (1 / N))
  goal.y = high
  goal.normalize()
  const angle = start.angleTo(goal), over = angle * 0.4, whole = over + down, path: THREE.Vector3[] = []
  const d = new THREE.Vector3(), side = new THREE.Vector3().crossVectors(start, goal).normalize()
  for (let i = 0; i < STEPS; i++) {
    const t = i / (STEPS - 1), gone = t * whole, k = Math.min(1, gone / Math.max(over, 1e-4)), drop = Math.max(0, gone - over)
    d.copy(start).multiplyScalar(Math.sin((1 - k) * angle)).addScaledVector(goal, Math.sin(k * angle)).normalize()
    const r = (Math.abs(d.x) ** N + Math.abs(d.y) ** N + Math.abs(d.z) ** N) ** (-1 / N)
    const lift = l.lift * Math.sin(Math.min(1, t * 1.7) * Math.PI / 2) + (l.end - l.lift) * smoothstep(t, 0.6, 1)
    const p = new THREE.Vector3(d.x * r * (SIZE.x + lift), d.y * r * (SIZE.y + lift) - drop, d.z * r * (SIZE.z + lift)).add(MID)
    path.push(p.addScaledVector(side, (l.wave ?? 0) * Math.sin(t * 9 + l.to[0] * 5) * t))
  }
  const spots: number[] = [], shades: number[] = [], along = new THREE.Vector3(), out = new THREE.Vector3(), across = new THREE.Vector3(), c = new THREE.Color()
  path.forEach((p, i) => {
    const t = i / (STEPS - 1)
    along.copy(path[Math.min(STEPS - 1, i + 1)]).sub(path[Math.max(0, i - 1)]).normalize()
    out.set((p.x - MID.x) / SIZE.x ** 2, Math.max(0, p.y - MID.y) / SIZE.y ** 2, (p.z - MID.z) / SIZE.z ** 2).normalize()
    across.crossVectors(along, out).normalize()
    out.crossVectors(across, along)
    // Full in the middle, narrow at the parting, drawn to a soft point at the end.
    const tip = l.tip ?? 0.25
    const w = l.wide * lerp(0.12, 1, smoothstep(t, 0, 0.35)) * lerp(1, tip, smoothstep(t, 0.7, 1) ** 1.5)
    for (let j = 0; j < ACROSS; j++) {
      const v = (j / (ACROSS - 1)) * 2 - 1, high = l.thick * (1 - v * v) * lerp(1, 0.5, smoothstep(t, 0.8, 1)) * smoothstep(t, 0, 0.18) - 0.006
      spots.push(p.x + across.x * v * w + out.x * high, p.y + across.y * v * w + out.y * high, p.z + across.z * v * w + out.z * high)
      c.copy(color).multiplyScalar((l.shade ?? 1) * (0.68 + 0.32 * (1 - v * v)) * lerp(0.86, 1.04, smoothstep(t, 0, 0.5)))
      shades.push(c.r, c.g, c.b)
    }
  })
  return sheet(spots, shades, STEPS, ACROSS)
}

export type Style = 'short' | 'cropped' | 'receding' | 'sidepart' | 'bun' | 'bob' | 'ponytail' | 'wavy' | 'curls' | 'bald'

const lines: Record<Style, Hairline> = {
  short: [0.83, 0.7, 0.5, 0.42, 0.2], cropped: [0.84, 0.7, 0.5, 0.44, 0.22], receding: [0.97, 0.78, 0.48, 0.42, 0.2], sidepart: [0.84, 0.7, 0.5, 0.42, 0.2],
  bun: [0.83, 0.69, 0.46, 0.4, 0.2], ponytail: [0.82, 0.68, 0.46, 0.4, 0.2], bob: [0.82, 0.68, 0.42, 0.3, 0.16], wavy: [0.82, 0.68, 0.42, 0.3, 0.16], curls: [0.82, 0.68, 0.46, 0.34, 0.16], bald: [0.82, 0.68, 0.46, 0.4, 0.2],
}

export function dressHair(shape: Shape, style: Style, hair: string, seed: number, covered: boolean, put: Put) {
  const color = new THREE.Color(hair), any = chance(seed), jitter = (by: number) => (any() - 0.5) * 2 * by
  if (style === 'bald') return
  const line = lines[style]
  put(cap(shape, line, covered ? 0.008 : style === 'cropped' ? 0.016 : 0.02, color, style === 'cropped' ? 0.003 : 0.001))
  if (covered && style !== 'bob' && style !== 'wavy' && style !== 'ponytail') return
  const comb = (l: Lock) => put(lock({ shade: 1 + jitter(0.09), ...l }, color))
  if (style === 'bob' || style === 'wavy') {
    const wavy = style === 'wavy', part = 0.24
    // Two layers from the parting down each side and round the back, then the front ones that frame the face.
    for (const [layer, n] of [[0, 11], [1, 9]] as const) for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
      const k = i / (n - 1), a = s * lerp(Math.PI, 1.14, k)
      comb({
        from: [part + s * 0.02, lerp(-0.72, 0.6, k)], to: [a + jitter(0.05), (wavy ? 0.0 : 0.1) + layer * 0.07 + jitter(0.018) + 0.03 * k],
        wide: 0.088 + jitter(0.01), thick: 0.034, lift: 0.045 + layer * 0.016 + jitter(0.004), end: wavy ? 0.06 : -0.03, wave: wavy ? 0.03 : 0.003, tip: 0.72,
      })
    }
    for (const [a, y, z, lift] of [[-1.02, 0.13, 0.7, 0.056], [-0.98, 0.3, 0.8, 0.066], [1.02, 0.14, 0.66, 0.054], [0.98, 0.32, 0.78, 0.062]])
      comb({ from: [part, z], to: [a, y], wide: 0.075, thick: 0.03, lift, end: 0.012, wave: wavy ? 0.02 : 0.004, tip: 0.2 })
    return
  }
  if (style === 'bun' || style === 'ponytail') {
    // Combed back from the face to the tie.
    for (let i = 0; i < 19; i++) {
      const k = i / 18, a = lerp(-1.75, 1.75, k), y = lineAt(line, a) + 0.03
      const x = Math.sin(a) * 0.93, z = Math.cos(a) * 0.93
      const goal: [number, number] = [Math.PI * (a < 0 ? -1 : 1) + a * -0.06, 0.72]
      const up = Math.max(0, (y - MID.y) / SIZE.y)
      const flat = Math.sqrt(Math.max(0.05, 1 - up * up))
      comb({ from: [x * flat, z * flat], to: goal, wide: 0.066, thick: 0.02, lift: 0.024, end: 0.02, tip: 0.6 })
    }
    if (style === 'bun') {
      for (let i = 0; i < 7; i++) {
        const twist = new THREE.TorusGeometry(0.062, 0.05, 8, 18)
        twist.rotateY(i * 0.45)
        twist.rotateX(0.5 + i * 0.35)
        put(tinted(twist.translate(0, 0.74, -0.5), color, 1 + jitter(0.12)))
      }
    } else if (!covered) {
      put(tinted(new THREE.TorusGeometry(0.045, 0.02, 8, 16).translate(0, 0.72, -0.47), new THREE.Color('#2a2a30'), 1))
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2, x = Math.cos(a) * 0.05, z = Math.sin(a) * 0.04
        put(strand([[x * 0.4, 0.72, -0.46], [x, 0.7, -0.56 + z], [x * 1.4, 0.52, -0.6 + z], [x * 1.3, 0.3, -0.57 + z], [x * 0.5, 0.12, -0.53 + z * 0.5]], 0.05, color, 1 + jitter(0.12)))
      }
    }
    return
  }
  if (style === 'cropped') return
  if (style === 'curls') {
    // A head of loose curls: soft lumps of different sizes all over, biggest at the sides.
    const p = new THREE.Vector3(), out = new THREE.Vector3()
    for (let i = 0; i < 170; i++) {
      const a = i * 2.39996, k = (i + 0.5) / 170, y = 1.02 - k * 0.95
      const edge = lineAt(line, Math.atan2(Math.sin(a), Math.cos(a)))
      if (y < edge + 0.045) continue
      shape.at(Math.atan2(Math.sin(a), Math.cos(a)), Math.min(0.995, y), p)
      out.set(p.x / SIZE.x ** 2, Math.max(0, p.y - MID.y) / SIZE.y ** 2, (p.z - MID.z) / SIZE.z ** 2).normalize()
      const r = 0.062 + jitter(0.012) + 0.016 * Math.abs(Math.sin(a))
      p.addScaledVector(out, 0.028 + 0.022 * Math.abs(Math.sin(a)) + jitter(0.01))
      put(tinted(new THREE.IcosahedronGeometry(r, 2).scale(1, 0.9 + jitter(0.12), 1).translate(p.x, p.y, p.z), color, 0.92 + jitter(0.16)))
    }
    return
  }
  if (style === 'receding') {
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) {
      const a = s * lerp(1.35, 2.9, i / 6)
      comb({ from: [Math.sin(a) * 0.86, Math.cos(a) * 0.8], to: [a, lineAt(line, a) + 0.05], wide: 0.075, thick: 0.02, lift: 0.024, end: 0.012 })
    }
    return
  }
  // Short: back and sides lie down, the top is combed over or forward.
  const part = style === 'sidepart' ? 0.5 : 0
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
    const a = s * lerp(1.22, Math.PI, i / 8)
    comb({ from: [part ? (s > 0 ? 0.56 : -0.2) : s * 0.25, lerp(0.35, -0.55, i / 8)], to: [a + jitter(0.05), lineAt(line, a) + 0.05 + jitter(0.02)], wide: 0.076, thick: 0.024, lift: 0.036, end: 0.012 })
  }
  for (let i = 0; i < 10; i++) {
    const k = i / 9
    if (part) comb({ from: [0.52, lerp(-0.35, 0.8, k)], to: [lerp(-1.9, -0.72, k) + jitter(0.05), lerp(0.74, 0.8, k)], wide: 0.08, thick: 0.034, lift: 0.075, end: 0.026 })
    else comb({ from: [lerp(-0.55, 0.55, k), -0.15 + jitter(0.12)], to: [lerp(-0.8, 0.8, k), 0.85 + jitter(0.02)], wide: 0.07, thick: 0.034, lift: 0.055 + jitter(0.012), end: 0.045 })
  }
}

export function tinted(shape: THREE.BufferGeometry, color: THREE.Color, by = 1) {
  const n = shape.attributes.position.count, colors = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) { colors[i * 3] = color.r * by; colors[i * 3 + 1] = color.g * by; colors[i * 3 + 2] = color.b * by }
  shape.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  shape.deleteAttribute('uv')
  return shape
}

/** A thick strand through points, narrowing to its end. */
function strand(points: [number, number, number][], thick: number, color: THREE.Color, by: number) {
  const path = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
  const tube = new THREE.TubeGeometry(path, 12, thick, 7), at = tube.attributes.position, p = new THREE.Vector3(), m = new THREE.Vector3()
  for (let i = 0; i < at.count; i++) {
    const t = Math.floor(i / 8) / 12
    path.getPointAt(t, m)
    p.fromBufferAttribute(at, i).sub(m).multiplyScalar(lerp(0.7, 1, smoothstep(t, 0, 0.3)) * lerp(1, 0.12, smoothstep(t, 0.55, 1))).add(m)
    at.setXYZ(i, p.x, p.y, p.z)
  }
  tube.computeVertexNormals()
  return tinted(tube, color, by)
}
