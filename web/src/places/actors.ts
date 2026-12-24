/** People who do things on their own: stand somewhere, walk to the next place, and stop to talk to whoever asks. */
import type * as THREE from 'three'
import type { Person, Pose } from './people'

/** Where to go, what to do there and for how long. The first is where they start. */
export type Stop = [x: number, z: number, turn: number, pose: Pose, seconds: number]
export type Actor = { id: string; name: string; person: Person; route: Stop[] }

export function mover(actor: Actor) {
  const { group } = actor.person
  let at = 0, waited = 0, walking = false
  // An errand: there along a path, a moment at the end of it, and back.
  let errand: { path: Stop[]; step: number; done: () => void } | undefined
  const place = ([x, z, turn, pose]: Stop) => {
    group.position.set(x, 0, z)
    group.rotation.y = turn
    actor.person.setPose(pose)
  }
  place(actor.route[0])
  /** One frame towards a stop; true once there. */
  const towards = ([x, z]: Stop, seconds: number, pace: number) => {
    const dx = x - group.position.x, dz = z - group.position.z, far = Math.hypot(dx, dz)
    const step = actor.person.walkSpeed * pace * seconds
    if (far <= step) return true
    actor.person.pace(pace)
    group.position.x += (dx / far) * step
    group.position.z += (dz / far) * step
    group.rotation.y = Math.atan2(dx, dz)
    return false
  }
  const run = (seconds: number, held: THREE.Vector3 | undefined) => {
    const goal = errand ? errand.path[errand.step] : actor.route[at]
    if (held) {
      // Spoken to or startled: they stop, turn and listen.
      if (walking) actor.person.setPose('stand')
      if (goal[3] !== 'sit' && goal[3] !== 'type') group.rotation.y = Math.atan2(held.x - group.position.x, held.z - group.position.z)
      else if (walking) group.rotation.y = Math.atan2(held.x - group.position.x, held.z - group.position.z)
      return
    }
    if (!walking) {
      if (!errand && actor.route.length < 2) return
      if ((waited += seconds) < goal[4]) return
      if (errand) {
        errand.step++
        if (errand.step === errand.path.length) { errand = undefined; at = 0; waited = 0; return }
      } else at = (at + 1) % actor.route.length
      walking = true
    }
    const next = errand ? errand.path[errand.step] : actor.route[at]
    actor.person.setPose('walk')
    if (!towards(next, seconds, errand ? 2 : 1)) return
    place(next)
    waited = 0
    // Corners are walked through without stopping.
    if (errand && next[3] === 'walk') {
      errand.step++
      return
    }
    walking = false
    if (errand && next[4] > 0 && errand.step < errand.path.length - 1) errand.done()
  }
  return Object.assign(run, {
    /** Sends them along a path whose last stop is home. `done` is called where they pause on the way. False if already out. */
    send(path: Stop[], done: () => void) {
      if (errand) return false
      errand = { path, step: 0, done }
      walking = true
      return true
    },
  })
}
