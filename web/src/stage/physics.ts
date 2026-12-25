/**
 * What happens after things are placed. Rapier owns every moving thing from then on: nothing here or in the layout
 * writes a moving thing's place again, except `reset`, which puts the whole room back.
 */
import type RAPIER_NS from '@dimforge/rapier3d-compat'
import { boundsOf, union, type Part, type Q, type V3 } from './geom.ts'

/** A thing that can move: its boxes around its own origin, and where the layout stood it. */
export type Body = { id: string; parts: Part[]; pos: V3; q: Q; mass?: number; friction?: number }
export type Pose = { pos: V3; q: Q }

const STEP = 1 / 60
/** A thing in the hand moves no faster than this, so it cannot launch whatever it meets. */
const CARRY = 2.5
/** The most a shove adds to a thing's speed in one step: firm, but it gives up against whatever will not move. */
const SHOVE = 0.25
/** Rapier is happier with nothing thinner than this; thinner parts are thickened (see `raised`). */
const THIN = 0.004

/** How far a thickened part's middle moves. One at the foot of its thing grows upwards, so the foot stays put; one higher up, such as the tape on a lid, grows downwards, so whatever rests on it is not lifted. */
export const raised = (p: Part, h: number, foot: number) => (boundsOf(p).min[1] > foot + 0.003 ? p.h[1] - h : h - p.h[1])

/** The boxes worth colliding with: not those buried inside another, nor the tiny ones that touch nothing first. */
export function shapes(parts: Part[]): Part[] {
  const bounds = parts.map(boundsOf), foot = union(parts).min[1]
  const inside = (a: number, b: number) => [0, 1, 2].every((i) => bounds[a].min[i] >= bounds[b].min[i] - 0.001 && bounds[a].max[i] <= bounds[b].max[i] + 0.001)
  const upright = (p: Part) => Math.abs(p.q[0]) < 1e-3 && Math.abs(p.q[2]) < 1e-3 && Math.abs(p.q[1]) < 1e-3
  return parts.filter((p, i) => {
    if (parts.length > 12 && Math.max(...p.h) < 0.012 && bounds[i].min[1] > foot + 0.003) return false
    return !parts.some((other, j) => j !== i && upright(other) && inside(i, j) && !(inside(j, i) && j > i))
  })
}

let library: Promise<typeof RAPIER_NS> | undefined
/** Loaded once, and only when a place has something to move: starting it twice would pull it from under the first. */
export const rapier = () => library ??= import('@dimforge/rapier3d-compat').then(async (module) => {
  const R = module.default as typeof RAPIER_NS
  await R.init()
  return R
})

/** The walker steps over whatever is no higher than this. */
const ANKLE = 0.16

/** Whether a loose thing holds the walker up until shoved clear. Small things never do, so none of them can trap anybody. */
export function holdsUp(mass: number, { min, max }: { min: V3; max: V3 }) {
  const little = mass <= 1.5 && max[0] - min[0] <= 0.45 && max[2] - min[2] <= 0.45 && max[1] - min[1] <= 0.45
  return !little && max[1] > ANKLE
}

export async function createPhysics(statics: Part[], bodies: Body[]) {
  const R = await rapier()
  const world = new R.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = STEP
  const quat = ([x, y, z, w]: Q) => ({ x, y, z, w })
  const shaped = (p: Part, foot: number) => {
    const h: V3 = [Math.max(p.h[0], THIN), Math.max(p.h[1], THIN), Math.max(p.h[2], THIN)]
    return R.ColliderDesc.cuboid(...h).setTranslation(p.c[0], p.c[1] + raised(p, h[1], foot), p.c[2]).setRotation(quat(p.q))
  }
  // The floor, deep enough that nothing falls through it.
  world.createCollider(R.ColliderDesc.cuboid(200, 1, 200).setTranslation(0, -1, 0).setFriction(0.4))
  for (const p of statics) if (boundsOf(p).max[1] > 0.03) world.createCollider(shaped(p, 0).setFriction(0.7))

  const moving = new Map(bodies.map((body) => {
    const desc = R.RigidBodyDesc.dynamic().setTranslation(...body.pos).setRotation(quat(body.q)).setCanSleep(true).setSleeping(true).setLinearDamping(0.1).setAngularDamping(0.15)
    const rigid = world.createRigidBody(desc)
    const parts = shapes(body.parts)
    const volume = parts.reduce((sum, p) => sum + p.h[0] * p.h[1] * p.h[2], 0)
    for (const p of parts) world.createCollider(shaped(p, union(parts).min[1]).setMass(((body.mass ?? 1) * p.h[0] * p.h[1] * p.h[2]) / volume).setFriction(body.friction ?? 0.7).setRestitution(0.05), rigid)
    return [body.id, { rigid, body }]
  }))

  let owed = 0, held: { id: string; at: V3 } | undefined
  /** Where each moving thing was before the latest step, and which were drawn part of the way from there. */
  const before = new Map<string, Pose>()
  let between = new Set<string>()
  /** The speed each thing walked into is being brought up to, until the next step has been taken. */
  const shoves = new Map<string, [number, number, boolean]>()
  /** Things being stood up again, and how far through it each is. */
  const rising = new Map<string, { from: Pose; done: number }>()
  const pose = (id: string): Pose => {
    const r = moving.get(id)!.rigid, p = r.translation(), q = r.rotation()
    return { pos: [p.x, p.y, p.z], q: [q.x, q.y, q.z, q.w] }
  }
  /**
   * Where to draw a thing now. Steps and frames do not keep time with each other, so it is drawn as far between the
   * last two steps as the time since has got; drawn at the steps themselves it would move in jerks on a fast screen.
   */
  const drawn = (id: string): Pose => {
    const now = pose(id), from = before.get(id)
    if (!from) return now
    const t = Math.min(1, owed / STEP), sign = from.q.reduce((sum, v, i) => sum + v * now.q[i], 0) < 0 ? -1 : 1
    const q = from.q.map((v, i) => v * (1 - t) + sign * now.q[i] * t) as Q, long = Math.hypot(...q)
    return { pos: from.pos.map((v, i) => v + (now.pos[i] - v) * t) as V3, q: q.map((v) => v / long) as Q }
  }
  const put = (id: string) => {
    before.delete(id)
    const { rigid, body } = moving.get(id)!
    rigid.setTranslation({ x: body.pos[0], y: body.pos[1], z: body.pos[2] }, false)
    rigid.setRotation(quat(body.q), false)
    rigid.setLinvel({ x: 0, y: 0, z: 0 }, false)
    rigid.setAngvel({ x: 0, y: 0, z: 0 }, false)
    rigid.sleep()
  }

  return {
    pose,
    drawn,
    /** Advances in fixed steps. Returns what has to be drawn again, which may be so between two steps as well. */
    step(seconds: number): string[] {
      // Up to a quarter of a second is caught up, so a slow computer drops things as fast as a quick one.
      owed = Math.min(owed + seconds, STEP * 15)
      while (owed >= STEP - 1e-9) {
        owed -= STEP
        if (held) {
          // Drawn to the hand by its speed, so it still bumps into things on the way.
          const r = moving.get(held.id)!.rigid, p = r.translation()
          const to = [held.at[0] - p.x, held.at[1] - p.y, held.at[2] - p.z], fast = Math.min(14, CARRY / Math.max(1e-6, Math.hypot(...to)))
          r.setLinvel({ x: to[0] * fast, y: to[1] * fast, z: to[2] * fast }, true)
          r.setAngvel({ x: 0, y: 0, z: 0 }, true)
        } else if (!rising.size && !shoves.size && [...moving.values()].every((m) => m.rigid.isSleeping())) {
          before.clear()
          continue
        }
        for (const [id, [vx, vz, topple]] of shoves) {
          const r = moving.get(id)!.rigid, v = r.linvel()
          const dx = vx - v.x, dz = vz - v.z, part = Math.min(1, SHOVE / Math.max(1e-6, Math.hypot(dx, dz)))
          // Never upwards: a shove into a desk would otherwise climb it a little more every step, and fly off.
          r.setLinvel({ x: v.x + dx * part, y: Math.min(v.y, 0), z: v.z + dz * part }, true)
          // A chair rolls or slides along and does not go over. Taking its tip away, rather than locking it, means
          // that once let go it still settles on its feet as anything would.
          if (!topple) r.setAngvel({ x: 0, y: r.angvel().y, z: 0 }, true)
        }
        for (const [id, up] of rising) {
          const { rigid, body } = moving.get(id)!
          up.done = Math.min(1, up.done + STEP / 0.45)
          const t = up.done * up.done * (3 - 2 * up.done), from = up.from
          // The shorter way round, lifted a little so that nothing drags on the floor.
          const sign = from.q.reduce((sum, v, i) => sum + v * body.q[i], 0) < 0 ? -1 : 1
          const q = from.q.map((v, i) => v * (1 - t) + sign * body.q[i] * t) as Q
          const long = Math.hypot(...q)
          rigid.setRotation(quat(q.map((v) => v / long) as Q), true)
          rigid.setTranslation({ x: from.pos[0], y: from.pos[1] + (body.pos[1] - from.pos[1]) * t + Math.sin(Math.PI * t) * 0.15, z: from.pos[2] }, true)
          rigid.setLinvel({ x: 0, y: 0, z: 0 }, true)
          rigid.setAngvel({ x: 0, y: 0, z: 0 }, true)
          if (up.done === 1) rising.delete(id)
        }
        before.clear()
        for (const [id, { rigid }] of moving) if (!rigid.isSleeping()) before.set(id, pose(id))
        world.step()
        shoves.clear()
      }
      // Those drawn part way last time are drawn once more, so that each ends where it came to rest.
      const out = new Set(between)
      for (const [id, { rigid }] of moving) {
        if (rigid.translation().y < -0.5) put(id)
        else if (rigid.isSleeping() && !before.has(id)) continue
        out.add(id)
      }
      between = new Set(before.keys())
      return [...out]
    },
    /** True while anything is still moving. */
    busy: () => !!held || [...moving.values()].some((m) => !m.rigid.isSleeping()),
    /** True when a thing lies well over from how it was stood. */
    tipped(id: string) {
      const { rigid, body } = moving.get(id)!, q = rigid.rotation()
      const up = ([x, y, z, w]: Q): V3 => [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)]
      const a = up([q.x, q.y, q.z, q.w]), b = up(body.q)
      return !rising.has(id) && a[0] * b[0] + a[1] * b[1] + a[2] * b[2] < 0.82
    },
    /** Stands a fallen thing up where it lies, facing as it first did. */
    right(id: string) {
      rising.set(id, { from: pose(id), done: 0 })
      moving.get(id)!.rigid.wakeUp()
    },
    wake: () => { for (const { rigid } of moving.values()) rigid.wakeUp() },
    grab(id: string, at: V3) {
      held = { id, at }
      const r = moving.get(id)!.rigid
      r.enableCcd(true)
      r.wakeUp()
    },
    drag(at: V3) { if (held) held.at = at },
    release() {
      if (!held) return
      const r = moving.get(held.id)!.rigid, v = r.linvel()
      // A quick flick of the view must not throw it across the room.
      const scale = Math.min(1, 2.5 / Math.max(1e-6, Math.hypot(v.x, v.y, v.z)))
      r.setLinvel({ x: v.x * scale, y: v.y * scale, z: v.z * scale }, true)
      held = undefined
    },
    holding: () => held?.id,
    /** A shove along the floor, from walking into something. */
    push(id: string, vx: number, vz: number, topple = false) {
      const r = moving.get(id)!.rigid
      r.wakeUp()
      shoves.set(id, [vx, vz, topple])
    },
    /** Puts everything back where the layout stood it. */
    reset() {
      held = undefined
      rising.clear()
      shoves.clear()
      before.clear()
      owed = 0
      for (const id of moving.keys()) put(id)
    },
    /** For the debug view: the collision shapes as line ends, and where things touch. */
    lines: () => world.debugRender().vertices,
    contacts(): V3[] {
      const points: V3[] = []
      for (const { rigid } of moving.values()) {
        for (let i = 0; i < rigid.numColliders(); i++) {
          const own = rigid.collider(i)
          world.contactPairsWith(own, (other) => world.contactPair(own, other, (manifold) => {
            for (let k = 0; k < manifold.numSolverContacts(); k++) {
              const p = manifold.solverContactPoint(k)
              if (p) points.push([p.x, p.y, p.z])
            }
          }))
        }
      }
      return points
    },
    dispose: () => world.free(),
  }
}

export type Physics = Awaited<ReturnType<typeof createPhysics>>
