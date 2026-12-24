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
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

export function mulQ([ax, ay, az, aw]: Q, [bx, by, bz, bw]: Q): Q {
  return [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz]
}

export function rotate([x, y, z]: V3, [qx, qy, qz, qw]: Q): V3 {
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x)
  return [x + qw * tx + qy * tz - qz * ty, y + qw * ty + qz * tx - qx * tz, z + qw * tz + qx * ty - qy * tx]
}

/** A part given in a thing's own space, moved to where the thing stands. */
export const move = (part: Part, at: V3, q: Q): Part => ({ c: add(rotate(part.c, q), at), h: part.h, q: mulQ(q, part.q) })

const axesOf = (q: Q): [V3, V3, V3] => [rotate([1, 0, 0], q), rotate([0, 1, 0], q), rotate([0, 0, 1], q)]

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
 * are apart, or only touching.
 */
export function depth(a: Part, b: Part): number {
  const A = axesOf(a.q), B = axesOf(b.q), d = sub(b.c, a.c)
  let least = Infinity
  const axes: V3[] = [...A, ...B]
  for (const u of A) for (const v of B) axes.push(cross(u, v))
  for (const axis of axes) {
    const length = Math.hypot(...axis)
    // Two edges that run the same way make no axis of their own.
    if (length < 1e-6) continue
    let reach = 0
    for (let i = 0; i < 3; i++) reach += Math.abs(dot(A[i], axis)) * a.h[i] + Math.abs(dot(B[i], axis)) * b.h[i]
    const over = (reach - Math.abs(dot(d, axis))) / length
    if (over <= 0) return over
    least = Math.min(least, over)
  }
  return least
}
