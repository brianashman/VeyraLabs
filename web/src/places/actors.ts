/** People who do things on their own: stand somewhere, walk to the next place, and stop to talk to whoever asks. */
import type * as THREE from 'three'
import type { Person, Pose } from './people'

/** Where to go, what to do there and for how long. The first is where they start. */
export type Stop = [x: number, z: number, turn: number, pose: Pose, seconds: number]
export type Actor = { id: string; name: string; person: Person; route: Stop[] }

export function mover(actor: Actor) {
  const { group } = actor.person
  let at = 0, waited = 0, walking = false
  const place = ([x, z, turn, pose]: Stop) => {
    group.position.set(x, 0, z)
    group.rotation.y = turn
    actor.person.setPose(pose)
  }
  place(actor.route[0])
  return (seconds: number, held: THREE.Vector3 | undefined) => {
    if (actor.route.length < 2) return
    const stop = actor.route[at]
    if (held) {
      // Spoken to: they stop, turn and listen.
      if (walking) actor.person.setPose('stand')
      if (stop[3] !== 'sit' && stop[3] !== 'type') group.rotation.y = Math.atan2(held.x - group.position.x, held.z - group.position.z)
      return
    }
    if (!walking) {
      if ((waited += seconds) < stop[4]) return
      at = (at + 1) % actor.route.length
      walking = true
      actor.person.setPose('walk')
    }
    const [x, z] = actor.route[at]
    const dx = x - group.position.x, dz = z - group.position.z, far = Math.hypot(dx, dz)
    const step = actor.person.walkSpeed * seconds
    if (far <= step) {
      walking = false
      waited = 0
      place(actor.route[at])
      return
    }
    group.position.x += (dx / far) * step
    group.position.z += (dz / far) * step
    group.rotation.y = Math.atan2(dx, dz)
  }
}
