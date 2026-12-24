import * as THREE from 'three'
import { FLOOR } from './floor'

/**
 * Walking the building in first person. What blocks the way is read from the boxes that were drawn, so a new room or
 * piece of furniture is solid without saying so: anything between shin and head height stops a person.
 */
const CELL = 0.1, RADIUS = 0.24, FROM = 0.3, TO = 1.7
export const EYE = 1.62

/** `bounds` is for a place larger than the night office. */
export function floorPlan(scene: THREE.Scene, bounds: { x: number; east: number; back: number; front: number } = FLOOR) {
  const nx = Math.ceil((bounds.east + bounds.x) / CELL), nz = Math.ceil((bounds.front - bounds.back) / CELL)
  const solid = new Uint8Array(nx * nz)
  const box = new THREE.Box3(), matrix = new THREE.Matrix4(), unit = new THREE.Box3(new THREE.Vector3(-0.5, -0.5, -0.5), new THREE.Vector3(0.5, 0.5, 0.5))
  scene.updateMatrixWorld(true)
  scene.traverse((o) => {
    if (!(o instanceof THREE.InstancedMesh) || o.geometry.type !== 'BoxGeometry' || o.userData.gate) return
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, matrix)
      box.copy(unit).applyMatrix4(matrix.premultiply(o.matrixWorld))
      if (box.max.y < FROM || box.min.y > TO) continue
      // A cable or a thin rod stops nobody, and a slanted one would wall off everything its corners span.
      const e = matrix.elements
      const sizes = [Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10])]
      if (sizes.sort((a, b) => a - b)[1] < 0.04) continue
      // A box turned about the upright is tested against its own outline, not the square around it.
      const sx = Math.hypot(e[0], e[2]), sz = Math.hypot(e[8], e[10])
      const turned = Math.abs(e[1]) < 1e-4 && Math.abs(e[9]) < 1e-4 && sx > 0 && sz > 0
      // Grown by a person's width, so the walker itself can be a point.
      const i0 = Math.max(0, Math.floor((box.min.x - RADIUS + bounds.x) / CELL)), i1 = Math.min(nx - 1, Math.floor((box.max.x + RADIUS + bounds.x) / CELL))
      const j0 = Math.max(0, Math.floor((box.min.z - RADIUS - bounds.back) / CELL)), j1 = Math.min(nz - 1, Math.floor((box.max.z + RADIUS - bounds.back) / CELL))
      for (let a = i0; a <= i1; a++) for (let b = j0; b <= j1; b++) {
        if (turned) {
          const x = -bounds.x + (a + 0.5) * CELL - e[12], z = bounds.back + (b + 0.5) * CELL - e[14]
          if (Math.abs(x * e[0] + z * e[2]) / sx > sx / 2 + RADIUS || Math.abs(x * e[8] + z * e[10]) / sz > sz / 2 + RADIUS) continue
        }
        solid[a + b * nx] = 1
      }
    }
  })
  const cell = (x: number, z: number) => {
    const a = Math.floor((x + bounds.x) / CELL), b = Math.floor((z - bounds.back) / CELL)
    return a < 0 || b < 0 || a >= nx || b >= nz ? -1 : a + b * nx
  }
  const free = (x: number, z: number) => {
    const at = cell(x, z)
    return at >= 0 && !solid[at]
  }
  const middle = (at: number): [number, number] => [-bounds.x + ((at % nx) + 0.5) * CELL, bounds.back + (Math.floor(at / nx) + 0.5) * CELL]

  /** Every cell that can be walked to from a place. */
  const reach = (x: number, z: number) => {
    const seen = new Uint8Array(nx * nz)
    const queue = [cell(x, z)]
    seen[queue[0]] = 1
    for (let head = 0; head < queue.length; head++) {
      const at = queue[head]
      for (const next of [at - 1, at + 1, at - nx, at + nx]) {
        if (next < 0 || next >= nx * nz || seen[next] || solid[next]) continue
        seen[next] = 1
        queue.push(next)
      }
    }
    return queue
  }
  let walkable: number[] | undefined
  /** The nearest place to this one that a person at the start could have walked to. */
  const nearest = (x: number, z: number, start: [number, number]): [number, number] => {
    // The start itself may have had furniture put on it: walk from the nearest clear floor.
    for (let r = 0.1; !free(...start) && r < 3; r += 0.1) {
      const clear = [[r, 0], [-r, 0], [0, r], [0, -r]].find(([a, b]) => free(start[0] + a, start[1] + b))
      if (clear) start = [start[0] + clear[0], start[1] + clear[1]]
    }
    walkable ??= reach(...start)
    let best = start, far = Infinity
    for (const at of walkable) {
      const [a, b] = middle(at)
      const d = (a - x) ** 2 + (b - z) ** 2
      if (d < far) { far = d; best = [a, b] }
    }
    return best
  }
  /** Moves a place by a step, sliding along whatever is in the way. */
  const step = (at: THREE.Vector3, dx: number, dz: number) => {
    // In short stretches, so a long frame cannot jump a wall.
    const parts = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (CELL / 2)))
    for (let i = 0; i < parts; i++) {
      // Whoever is standing inside something, after a new night was drawn, may walk out of it.
      const stuck = !free(at.x, at.z)
      if (stuck || free(at.x + dx / parts, at.z)) at.x += dx / parts
      if (stuck || free(at.x, at.z + dz / parts)) at.z += dz / parts
    }
    at.x = THREE.MathUtils.clamp(at.x, -bounds.x + 0.2, bounds.east - 0.2)
    at.z = THREE.MathUtils.clamp(at.z, bounds.back + 0.2, bounds.front - 0.2)
  }
  return { free, nearest, step }
}
