/**
 * The soft shapes a body is made of: a trunk lofted through rings, so shoulders round over and cloth has no hard
 * corners, and strips that lie on its front for shirts, lapels, lanyards and badges.
 */
import * as THREE from 'three'

/** A ring of the trunk: its height, half its width and half its depth. */
export type Ring = [y: number, w: number, d: number]
const SQUARE = 2.4

function ringAt(rings: Ring[], y: number): Ring {
  const i = Math.max(1, rings.findIndex((r) => r[0] >= y))
  const a = rings[i - 1] ?? rings[0], b = rings[i] ?? rings[rings.length - 1]
  const t = THREE.MathUtils.clamp((y - a[0]) / (b[0] - a[0] || 1), 0, 1)
  return [y, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

/** How far forward the trunk is at a place on its front. */
export function frontOf(rings: Ring[], x: number, y: number) {
  const [, w, d] = ringAt(rings, y)
  return d * Math.max(0, 1 - Math.min(1, Math.abs(x) / w) ** SQUARE) ** (1 / SQUARE)
}

/** The trunk through `rings`, between two heights, `grow` times as large all round, closed at both ends. */
export function loft(rings: Ring[], grow = 1, from = rings[0][0], to = rings[rings.length - 1][0], around = 24) {
  const heights = [from, ...rings.map((r) => r[0]).filter((y) => y > from && y < to), to]
  const spots: number[] = [], index: number[] = []
  for (const y of heights) {
    const [, w, d] = ringAt(rings, y)
    for (let i = 0; i < around; i++) {
      const a = (i / around) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a)
      const n = (Math.abs(x) ** SQUARE + Math.abs(z) ** SQUARE) ** (-1 / SQUARE)
      spots.push(x * n * w * grow, y, z * n * d * grow)
    }
  }
  for (let j = 0; j < heights.length - 1; j++) for (let i = 0; i < around; i++) {
    const a = j * around + i, b = j * around + ((i + 1) % around)
    index.push(a, b, a + around, b, b + around, a + around)
  }
  for (const [j, up] of [[0, false], [heights.length - 1, true]] as const) {
    const middle = spots.length / 3
    spots.push(0, heights[j], 0)
    for (let i = 0; i < around; i++) {
      const a = j * around + i, b = j * around + ((i + 1) % around)
      if (up) index.push(a, b, middle)
      else index.push(b, a, middle)
    }
  }
  const shape = new THREE.BufferGeometry()
  shape.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3))
  shape.setIndex(index)
  shape.computeVertexNormals()
  return shape
}

/**
 * A strip of cloth lying on the front of the trunk. It runs through `path`, each point being across, up and how wide
 * the strip is there, `off` out from the trunk grown by `grow`.
 */
export function ribbon(rings: Ring[], path: [x: number, y: number, wide: number][], off: number, grow = 1) {
  const spots: number[] = [], index: number[] = []
  const STEPS = 8, ACROSS = 5
  for (let s = 0; s < path.length - 1; s++) for (let k = s ? 1 : 0; k <= STEPS; k++) {
    const t = k / STEPS, a = path[s], b = path[s + 1]
    const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, wide = a[2] + (b[2] - a[2]) * t
    for (let i = 0; i < ACROSS; i++) {
      const at = x + (i / (ACROSS - 1) - 0.5) * wide
      spots.push(at, y, frontOf(rings, at / grow, y) * grow + off)
    }
  }
  const rows = spots.length / 3 / ACROSS
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < ACROSS - 1; i++) {
    const a = j * ACROSS + i, b = a + ACROSS
    // Wound to face out, whichever way the path runs.
    if (path[path.length - 1][1] > path[0][1]) index.push(a, a + 1, b, a + 1, b + 1, b)
    else index.push(a, b, a + 1, a + 1, b, b + 1)
  }
  const shape = new THREE.BufferGeometry()
  shape.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3))
  shape.setIndex(index)
  shape.computeVertexNormals()
  return shape
}

/** A limb: round, tapering from `top` to `bottom`, hanging `long` down from where it is put, with rounded ends. */
export function limb(top: number, bottom: number, long: number) {
  const points = []
  for (let i = 0; i <= 4; i++) points.push(new THREE.Vector2(Math.sin((i / 4) * Math.PI / 2) * bottom + 1e-5, -long - Math.cos((i / 4) * Math.PI / 2) * bottom * 0.6))
  points.push(new THREE.Vector2(bottom + (top - bottom) * 0.62, -long * 0.45))
  for (let i = 4; i >= 0; i--) points.push(new THREE.Vector2(Math.sin((i / 4) * Math.PI / 2) * top + 1e-5, Math.cos((i / 4) * Math.PI / 2) * top * 0.8))
  return new THREE.LatheGeometry(points, 16)
}
