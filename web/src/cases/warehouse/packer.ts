/**
 * Dana at the packing bench: waits by the heap while labels are not printing, and walks over to you before the lorry
 * goes. Only where Dana stands and what Dana does; how they look is places/people.
 */
import type { Person } from '../../places/people'

export type Errand = 'bench' | 'heap' | 'you'
type Point = [number, number]
const BENCH: Point = [6.75, 4.45], HEAP: Point = [3.95, 3.95]
/** The clear way across the floor, between the rooms' doors and the racking. */
const LANE = 1.1

export function createPacker(person: Person) {
  const { group } = person
  let errand: Errand = 'bench', path: Point[] = []
  return (dt: number, want: Errand, you: { x: number; z: number }) => {
    if (want !== errand) {
      errand = want
      // In one of the back rooms, you are called from its door.
      const inRoom = you.z < -0.3
      let x = inRoom ? [-4.5, 0.75, 6].reduce((a, b) => Math.abs(b - you.x) < Math.abs(a - you.x) ? b : a) : Math.max(-1.4, you.x)
      let z = inRoom ? 0.3 : you.z
      if (Math.abs(x) < 0.6 && z > 3) x = 0.7
      if (!inRoom) {
        // Stop an arm's length short, on the side Dana comes from.
        const dx = group.position.x - x, dz = group.position.z - z, far = Math.hypot(dx, dz)
        if (far > 1.2) { x += (dx / far) * 1.2; z += (dz / far) * 1.2 }
      }
      const to: Point = want === 'you' ? [x, z] : want === 'heap' ? HEAP : BENCH
      path = [[group.position.x, LANE], [to[0], LANE], to]
      person.setPose('walk')
      person.pace(1.6)
    }
    const next = path[0]
    if (!next) {
      if (errand === 'you') group.rotation.y = Math.atan2(you.x - group.position.x, you.z - group.position.z)
      return
    }
    const dx = next[0] - group.position.x, dz = next[1] - group.position.z, far = Math.hypot(dx, dz), step = person.walkSpeed * 1.6 * dt
    if (far > step) {
      group.position.x += (dx / far) * step
      group.position.z += (dz / far) * step
      group.rotation.y = Math.atan2(dx, dz)
      return
    }
    group.position.x = next[0]
    group.position.z = next[1]
    path.shift()
    if (path.length) return
    person.setPose(errand === 'heap' ? 'armsCrossed' : 'stand')
    // Facing the heap, or the bench.
    group.rotation.y = errand === 'heap' ? 2.66 : Math.PI
  }
}
