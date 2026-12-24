/**
 * The geometry that placement and physics share: boxes that can be turned any way. No Three.js here, so the layout
 * can be worked out and tested without a picture.
 */
export type V3 = [number, number, number]
/** A rotation as x, y, z, w. */
export type Q = [number, number, number, number]
/** A box: its middle, half its sizes, and how it is turned. */
export type Part = { c: V3; h: V3; q: Q }
export type Bounds = { min: V3; max: V3 }

export const IDENTITY: Q = [0, 0, 0, 1]
export const yawQ = (yaw: number): Q => [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]

export function mulQ([ax, ay, az, aw]: Q, [bx, by, bz, bw]: Q): Q {
  return [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz]
}

export function rotate([x, y, z]: V3, [qx, qy, qz, qw]: Q): V3 {
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x)
  return [x + qw * tx + qy * tz - qz * ty, y + qw * ty + qz * tx - qx * tz, z + qw * tz + qx * ty - qy * tx]
}

/** A part given in a thing's own space, moved to where the thing stands. */
export const move = (part: Part, at: V3, q: Q): Part => ({ c: add(rotate(part.c, q), at), h: part.h, q: mulQ(q, part.q) })

// Placing a room compares the same boxes many thousands of times, and turning the axes again each time was most of the
// wait to get into the hosting hall. A rotation is never changed once made, so its axes are worked out once.
const turned = new WeakMap<Q, [V3, V3, V3]>()
function axesOf(q: Q): [V3, V3, V3] {
  let axes = turned.get(q)
  if (!axes) turned.set(q, axes = [rotate([1, 0, 0], q), rotate([0, 1, 0], q), rotate([0, 0, 1], q)])
  return axes
}

export function boundsOf(part: Part): Bounds {
  const axes = axesOf(part.q)
  const e: V3 = [0, 1, 2].map((i) => Math.abs(axes[0][i]) * part.h[0] + Math.abs(axes[1][i]) * part.h[1] + Math.abs(axes[2][i]) * part.h[2]) as V3
  return { min: sub(part.c, e), max: add(part.c, e) }
}

export function union(parts: Part[]): Bounds {
  const min: V3 = [Infinity, Infinity, Infinity], max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const part of parts) {
    const b = boundsOf(part)
    for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], b.min[i]); max[i] = Math.max(max[i], b.max[i]) }
  }
  return { min, max }
}

/** Whether two bounds come within `slack` of each other. A negative slack asks for that much overlap. */
export const near = (a: Bounds, b: Bounds, slack = 0) => [0, 1, 2].every((i) => a.min[i] <= b.max[i] + slack && b.min[i] <= a.max[i] + slack)

/**
 * How deep two boxes are in each other: the shortest way out, by the separating axis test. Zero or less means they
 * are apart, or only touching; how far below zero means nothing.
 */
export function depth(a: Part, b: Part): number {
  // Most pairs are nowhere near each other: further apart than their corners could reach, however they are turned.
  const dx = b.c[0] - a.c[0], dy = b.c[1] - a.c[1], dz = b.c[2] - a.c[2]
  const reachable = Math.sqrt(a.h[0] * a.h[0] + a.h[1] * a.h[1] + a.h[2] * a.h[2]) + Math.sqrt(b.h[0] * b.h[0] + b.h[1] * b.h[1] + b.h[2] * b.h[2])
  if (dx * dx + dy * dy + dz * dz > reachable * reachable) return 0
  const A = axesOf(a.q), B = axesOf(b.q)
  let least = Infinity
  // The three faces of each, then the nine crossed edges. Written out in numbers, since making a list of axes for
  // every pair was a good part of the wait to get into a room.
  for (let n = 0; n < 15; n++) {
    let x: number, y: number, z: number
    if (n < 6) [x, y, z] = n < 3 ? A[n] : B[n - 3]
    else {
      const u = A[((n - 6) / 3) | 0], v = B[(n - 6) % 3]
      x = u[1] * v[2] - u[2] * v[1]
      y = u[2] * v[0] - u[0] * v[2]
      z = u[0] * v[1] - u[1] * v[0]
    }
    // Two edges that run the same way make no axis of their own.
    if (x * x + y * y + z * z < 1e-12) continue
    let reach = 0
    for (let i = 0; i < 3; i++) {
      const u = A[i], v = B[i]
      reach += Math.abs(u[0] * x + u[1] * y + u[2] * z) * a.h[i] + Math.abs(v[0] * x + v[1] * y + v[2] * z) * b.h[i]
    }
    const spare = reach - Math.abs(dx * x + dy * y + dz * z)
    if (spare <= 0) return spare
    const over = spare / Math.hypot(x, y, z)
    least = Math.min(least, over)
  }
  return least
}
