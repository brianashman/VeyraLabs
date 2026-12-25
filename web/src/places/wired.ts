/**
 * What a desk's screens run from: a lead from the back of each to the PC under the desk, and the PC's own lead to a
 * power strip on the floor. All of it is given in the desk's frame, which has its user at +z.
 */
import * as THREE from 'three'
import { towerBody } from '../night/gear'
import type { Kit } from '../night/kit'
import { run } from './lead'

type V = [number, number, number]
const R = 0.0045, DARK = 0x1d2024

export function wire(into: THREE.Object3D, desk: Kit, { screens, top, back, tower: [tx, tz], pc = true }: {
  /** Where each monitor's stand is on the desk. */
  screens: [number, number][]
  /** The height of the desk top. */
  top: number
  /** How far back the leads drop off the desk: behind its edge and its panel. */
  back: number
  tower: [number, number]
  /** False when the tower is drawn already. */
  pc?: boolean
}) {
  const at = (x: number, y: number, z: number) => desk.point(x, y, z).toArray() as V
  const toward = (x: number, y: number, z: number) => desk.point(x, y, z).sub(desk.point(0, 0, 0)).toArray() as V
  const behind = toward(0, 0, -1), rear = tz - 0.243
  if (pc) towerBody(desk.at(tx, 0, tz))
  screens.forEach(([sx, sz], i) => {
    const px = tx - 0.04 + i * 0.04, b = back - i * 0.012
    run(into, { at: at(sx, top + 0.09, sz - 0.05), out: behind }, { at: at(px, 0.3, rear), out: behind }, DARK,
      [at(sx, top + R, sz - 0.115), at(sx, top + R, b), at(sx, R, b), at(px, R, b), at(px, 0.3, b)])
  })
  // The strip lies along the floor on the far side of the PC from the desk's end, with a light on it.
  const side = tx > 0 ? -1 : 1, sx = tx + side * 0.42, z = back - 0.05
  desk.box(sx, 0, z, 0.26, 0.036, 0.055, 0xd8dad6, { surface: 'satin' })
  desk.box(sx - side * 0.1, 0.036, z, 0.018, 0.004, 0.018, 0xff5b3a, { surface: 'glow', power: 1.6 })
  run(into, { at: at(tx + 0.06, 0.07, rear), out: behind }, { at: at(sx + side * -0.13, 0.02, z), out: toward(-side, 0, 0) }, 0x0e0f11,
    [at(tx + 0.06, R, rear - 0.07), at(sx - side * 0.19, R, z)], R)
}

/**
 * For a screen on a counter, where there is nowhere underneath: a small PC behind it, with its own lead down through
 * a hole in the top. `at` is the monitor's stand, its screen facing +z.
 */
export function behind(into: THREE.Object3D, at: Kit) {
  const p = (x: number, y: number, z: number) => at.point(x, y, z).toArray() as V
  const way = (x: number, y: number, z: number) => at.point(x, y, z).sub(at.point(0, 0, 0)).toArray() as V
  at.box(0.03, 0, -0.19, 0.17, 0.045, 0.14, 0x23262a, { surface: 'satin', shape: 'soft' })
  at.box(0.085, 0.02, -0.262, 0.008, 0.008, 0.002, 0x57b7ff, { surface: 'glow', power: 2 })
  run(into, { at: p(0, 0.09, -0.05), out: way(0, 0, -1) }, { at: p(0, 0.022, -0.12), out: way(0, 0, 1) }, DARK)
  at.box(0.24, 0, -0.19, 0.04, 0.004, 0.04, 0x0e0f11, { surface: 'satin' })
  run(into, { at: p(0.115, 0.022, -0.19), out: way(1, 0, 0) }, { at: p(0.24, 0.002, -0.19), out: way(0, 1, 0) }, DARK)
}
