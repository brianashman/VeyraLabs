/**
 * A lead that hangs, drags and catches on things while somebody holds one end of it. It has a world of its own with
 * only the fixed boxes near it, made when the lead is taken and freed when it comes to rest, so a lead nobody is
 * touching costs nothing. It knows nothing of ports: whoever holds it decides what being plugged in means.
 */
import { boundsOf, type Part, type V3 } from './geom.ts'
import { rapier } from './physics.ts'

const STEP = 1 / 60
const LINK = 0.04
const RADIUS = 0.009
/** The held end stops a little short of the lead's length, so that the joints are never pulled apart. */
const TAUT = 0.97
/** Links meet the room and nothing else: not each other. */
const LINKS = (0x0002 << 16) | 0x0001

const gap = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const along = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/** `anchor` is the end that stays put; `end` is where the other starts. */
export async function createRope(statics: Part[], anchor: V3, end: V3, length: number) {
  const R = await rapier()
  const world = new R.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = STEP
  world.numSolverIterations = 12
  const reach = length + 0.3
  world.createCollider(R.ColliderDesc.cuboid(200, 1, 200).setTranslation(0, -1, 0))
  for (const p of statics) {
    const b = boundsOf(p)
    if ([0, 1, 2].some((i) => b.min[i] > anchor[i] + reach || b.max[i] < anchor[i] - reach)) continue
    // What an end is fixed into would throw the links beside it out of the way.
    if ([anchor, end].some((at) => [0, 1, 2].every((i) => at[i] > b.min[i] - RADIUS && at[i] < b.max[i] + RADIUS))) continue
    world.createCollider(R.ColliderDesc.cuboid(...p.h).setTranslation(...p.c).setRotation({ x: p.q[0], y: p.q[1], z: p.q[2], w: p.q[3] }))
  }

  const count = Math.max(2, Math.round(length / LINK))
  const spacing = length / count
  // The lead starts straight between its ends, never longer than it is, and gravity drapes it.
  const bodies = Array.from({ length: count + 1 }, (_, i) => {
    const t = i / count, at = along(anchor, end, t)
    const desc = i === 0 ? R.RigidBodyDesc.fixed() : i === count ? R.RigidBodyDesc.kinematicPositionBased()
      : R.RigidBodyDesc.dynamic().setLinearDamping(2).setCcdEnabled(true).lockRotations()
    return world.createRigidBody(desc.setTranslation(...at))
  })
  const colliders = bodies.slice(1, -1).map((body) => world.createCollider(R.ColliderDesc.ball(RADIUS).setMass(0.004).setFriction(0.4).setCollisionGroups(LINKS), body))
  for (let i = 1; i <= count; i++) {
    // Each link may come no further from the last than this: it bends and bunches freely, and cannot stretch.
    world.createImpulseJoint(R.JointData.rope(spacing, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }), bodies[i - 1], bodies[i], true)
  }

  const points = (): V3[] => bodies.map((body) => { const p = body.translation(); return [p.x, p.y, p.z] })
  const measured = () => points().reduce((sum, p, i, all) => sum + (i ? gap(all[i - 1], p) : 0), 0)

  let target: V3 = [...end], owed = 0, free = 0, still = 0, before = points()

  return {
    points,
    /** Where to draw it: between the last two steps, by the time not yet stepped, so it does not jitter on a fast screen. */
    drawn: (): V3[] => points().map((p, i) => along(before[i], p, Math.min(1, Math.max(0, owed / STEP)))),
    /** How long the lead is drawn out, as a part of its true length: 1 when nothing is stretching it. */
    stretch: () => measured() / length,
    /** Moves the held end. Returns where it could get to, which is no further than the lead reaches. */
    hold(at: V3): V3 {
      const far = gap(anchor, at)
      target = far > length * TAUT ? along(anchor, at, (length * TAUT) / far) : at
      still = 0
      return target
    },
    /** Lets go of the held end, which then falls. */
    drop() {
      bodies[count].setBodyType(R.RigidBodyType.Dynamic, true)
      bodies[count].setLinearDamping(2)
      if (!bodies[count].numColliders()) world.createCollider(R.ColliderDesc.ball(RADIUS * 1.6).setMass(0.02).setCollisionGroups(LINKS), bodies[count])
    },
    /** Advances in fixed steps. False once the lead has been at rest for a while and need not be stepped again. */
    step(seconds: number): boolean {
      owed = Math.min(owed + seconds, STEP * 8)
      while (owed >= STEP - 1e-9) {
        owed -= STEP
        const end = bodies[count]
        if (end.isKinematic()) {
          const p = end.translation()
          // No faster than a quick hand, so it cannot pass through a shelf between one step and the next.
          const far = gap([p.x, p.y, p.z], target), t = far > 0.08 ? 0.08 / far : 1
          const to = along([p.x, p.y, p.z], target, t)
          end.setNextKinematicTranslation({ x: to[0], y: to[1], z: to[2] })
        }
        // Caught on something and pulled long: the links pass through it until the lead is its own length again.
        if (free > 0) { if (--free === 0) for (const c of colliders) c.setSensor(false) }
        else if (measured() > length * 1.12) { free = 20; for (const c of colliders) c.setSensor(true) }
        before = points()
        world.step()
        const moving = bodies.some((body) => { const v = body.linvel(); return Math.hypot(v.x, v.y, v.z) > 0.03 })
        still = moving ? 0 : still + 1
      }
      return still < 45
    },
    dispose: () => world.free(),
  }
}

export type Rope = Awaited<ReturnType<typeof createRope>>
