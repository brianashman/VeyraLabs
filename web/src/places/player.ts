/**
 * How the player walks, the same in every place: the walk keys, the pace, running, and the step over the floor plan.
 * Looking about, aiming and drawing stay with each place, as does what may stop a step (a door, something loose).
 */
type At = { x: number; z: number }

/** Running is this many times walking, and never faster than this in metres a second, unless walking already is. */
const RUN = 1.65, FASTEST = 5.5
/** A step is taken in stretches no longer than this, so that nothing is jumped over at a run. */
const STRETCH = 0.1

export function createPlayer(plan: { step: (at: any, dx: number, dz: number) => void }, pace: number) {
  /** How far from walking to running, so that the change is soft. */
  let hurry = 0
  return {
    /**
     * Moves `at` by what is held down for a frame of `delta` seconds. `stopped` is asked after each stretch, and takes
     * it back by saying so.
     */
    walk(at: At, yaw: number, held: ReadonlySet<string>, delta: number, setting: number, stopped?: (from: At) => boolean) {
      const forward = Number(held.has('w') || held.has('arrowup')) - Number(held.has('s') || held.has('arrowdown'))
      const side = Number(held.has('d')) - Number(held.has('a'))
      if (!forward && !side) { hurry = 0; return }
      hurry += (Number(held.has('shift')) - hurry) * (1 - Math.exp(-delta * 7))
      const walking = pace * setting, running = Math.max(walking, Math.min(FASTEST, walking * RUN))
      const far = (walking + (running - walking) * hurry) * delta
      const scale = far / Math.hypot(forward, side)
      const dx = (-Math.sin(yaw) * forward + Math.cos(yaw) * side) * scale
      const dz = (-Math.cos(yaw) * forward - Math.sin(yaw) * side) * scale
      const stretches = Math.max(1, Math.ceil(far / STRETCH))
      for (let i = 0; i < stretches; i++) {
        const from = { x: at.x, z: at.z }
        plan.step(at, dx / stretches, dz / stretches)
        if (stopped?.(from)) { at.x = from.x; at.z = from.z; return }
      }
    },
  }
}
