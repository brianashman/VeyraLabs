/** People who do things on their own: stand somewhere, walk to the next place, and stop to talk to whoever asks. */
import type * as THREE from 'three'
import type { Person, Pose } from './people'

/** Where to go, what to do there and for how long. The first is where they start. */
export type Stop = [x: number, z: number, turn: number, pose: Pose, seconds: number]
export type Actor = { id: string; name: string; person: Person; route: Stop[] }

export function mover(actor: Actor) {
  const { group } = actor.person
  let at = 0, waited = 0, walking = false, speed = 0, facing = actor.route[0][2]
  /** Nobody spins on the spot: they come round to where they are heading. How far there is still to turn. */
  const turn = (seconds: number) => {
    const left = Math.atan2(Math.sin(facing - group.rotation.y), Math.cos(facing - group.rotation.y))
    // On the spot no faster than feet can follow.
    const most = (walking ? 5 : 2.3) * seconds
    group.rotation.y += Math.max(-most, Math.min(most, left * (1 - Math.exp(-seconds * 6))))
    return Math.abs(left)
  }
  // An errand: there along a path, a moment at the end of it, and back.
  let errand: { path: Stop[]; step: number; done: () => void } | undefined
  const place = ([x, z, turn, pose]: Stop) => {
    group.position.set(x, 0, z)
    facing = turn
    actor.person.setPose(pose)
  }
  place(actor.route[0])
  group.rotation.y = facing
  /** One frame towards a stop; true once there. */
  const towards = ([x, z]: Stop, seconds: number, pace: number) => {
    const dx = x - group.position.x, dz = z - group.position.z, far = Math.hypot(dx, dz)
    facing = far > 0.001 ? Math.atan2(dx, dz) : facing
    // Slow while still turning, so that nobody slides sideways.
    // They set off and slow down over a step, and the feet go as fast as the body does.
    speed += ((errand ? 1 : Math.min(1, 0.35 + far * 2.2)) - speed) * (1 - Math.exp(-seconds * 6))
    const now = pace * speed * Math.max(0.1, Math.cos(Math.min(1.5, turn(seconds)))), step = actor.person.walkSpeed * now * seconds
    if (far <= step) return true
    actor.person.pace(now)
    group.position.x += (dx / far) * step
    group.position.z += (dz / far) * step
    return false
  }
  const run = (seconds: number, held: THREE.Vector3 | undefined) => {
    const goal = errand ? errand.path[errand.step] : actor.route[at]
    if (held) {
      // Spoken to or startled: they stop, turn and listen.
      if (walking) actor.person.setPose('stand')
      if (goal[3] !== 'sit' && goal[3] !== 'type') facing = Math.atan2(held.x - group.position.x, held.z - group.position.z)
      else if (walking) facing = Math.atan2(held.x - group.position.x, held.z - group.position.z)
      turn(seconds)
      return
    }
    if (!walking) {
      turn(seconds)
      if (!errand && actor.route.length < 2) return
      if ((waited += seconds) < goal[4]) return
      if (errand) {
        errand.step++
        if (errand.step === errand.path.length) { errand = undefined; at = 0; waited = 0; return }
      } else at = (at + 1) % actor.route.length
      walking = true
    }
    const next = errand ? errand.path[errand.step] : actor.route[at]
    // First round to face the way, and then off.
    if (speed === 0 && Math.hypot(next[0] - group.position.x, next[1] - group.position.z) > 0.05) {
      facing = Math.atan2(next[0] - group.position.x, next[1] - group.position.z)
      if (Math.abs(Math.atan2(Math.sin(facing - group.rotation.y), Math.cos(facing - group.rotation.y))) > 0.7) {
        walking = false
        turn(seconds)
        walking = true
        actor.person.setPose('stand')
        return
      }
    }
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
    speed = 0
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
