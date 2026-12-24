/**
 * The scene described by what stands on what, and the engine that turns it into places. A room says "the phone is on
 * the desk, towards its left"; this works out the height from the desk's top and the phone's own shape, keeps it
 * inside the edges and off its neighbours, and says so when it cannot. See docs/placement.md.
 */
import { add, boundsOf, depth, mulQ, near, rotate, sub, union, yawQ, IDENTITY, type Bounds, type Part, type V3 } from './geom.ts'

/** A top that things can stand on: the middle of its face, how it is turned, and how far it reaches. */
export type Support = { id: string; at: V3; yaw: number; w: number; d: number }

export type Relation =
  /** Standing on a named top, or on another thing. `at` is across and towards the front of it, from its middle. */
  | { on: string; at?: [number, number]; yaw?: number; margin?: number }
  /** Standing on whatever top is under this place, at about this height, or on the floor when it is low. */
  | { rest: [number, number, number]; yaw?: number }
  /** Its back to whatever is behind it, from about this place: a chart on a wall, a box screwed to it. */
  | { against: [number, number, number]; yaw?: number }
  /** Standing on the floor. */
  | { floor: [number, number]; yaw?: number; y?: number }
  /** On the floor before a top or a thing: along its front, this far from it, and turned to face it unless said. */
  | { front: string; gap?: number; across?: number; yaw?: number }
  /** Fixed to a wall or hung: kept where said, and it has to touch something. */
  | { fixed: V3; yaw?: number }

/** `static` never moves, `dynamic` answers to physics, `fixed` is held where it was put but is still in the way. */
export type Kind = 'static' | 'dynamic' | 'fixed'

/** A thing to be placed: its boxes around an origin of its own, and how it stands to the rest. */
export type Item = { id: string; parts: Part[]; rel: Relation; kind: Kind; mass?: number; friction?: number }
export type Placed = { id: string; pos: V3; yaw: number; parts: Part[]; on?: string; shifted: number }
export type Problem = { id: string; code: 'unknown-support' | 'no-room' | 'overlaps' | 'off-edge' | 'unsupported' | 'unstable' | 'scale' | 'invalid'; detail: string }
export type Layout = { placed: Map<string, Placed>; supports: Map<string, Support>; problems: Problem[] }

/** Boxes closer in than this count as touching. */
export const TOUCH = 0.003
/** What is this low is a rug, a floor tile or a painted line, and things stand on the floor through it. */
const FLOORING = 0.03
/** Kept between a thing and the edge of what it stands on. */
const MARGIN = 0.015

type Obstacle = { part: Part; bounds: Bounds; id?: string }
const obstacle = (part: Part, id?: string): Obstacle => ({ part, bounds: boundsOf(part), id })

/** The order to place in: whatever something stands on or before comes first. */
function inOrder(items: Item[]): Item[] {
  const byId = new Map(items.map((i) => [i.id, i])), out: Item[] = [], seen = new Set<Item>()
  const visit = (item: Item) => {
    if (seen.has(item)) return
    seen.add(item)
    const ref = 'on' in item.rel ? item.rel.on : 'front' in item.rel ? item.rel.front : undefined
    const before = ref === undefined ? undefined : byId.get(ref)
    if (before) visit(before)
    out.push(item)
  }
  items.forEach(visit)
  return out
}

/** The top of a placed thing, as something to stand on. */
function topOf(placed: Placed): Support {
  const all = union(placed.parts)
  const tops = placed.parts.filter((p) => boundsOf(p).max[1] > all.max[1] - 0.01)
  const turn = yawQ(-placed.yaw)
  const local = union(tops.map((p) => ({ c: rotate(sub(p.c, placed.pos), turn), h: p.h, q: mulQ(turn, p.q) })))
  const middle = add(rotate([(local.min[0] + local.max[0]) / 2, 0, (local.min[2] + local.max[2]) / 2], yawQ(placed.yaw)), placed.pos)
  return { id: placed.id, at: [middle[0], all.max[1], middle[2]], yaw: placed.yaw, w: local.max[0] - local.min[0], d: local.max[2] - local.min[2] }
}

/** Where to try next, in rings outward from what was asked. */
function* rings(reach: number, step = 0.02): Generator<[number, number]> {
  yield [0, 0]
  for (let r = step; r <= reach; r += step) {
    const n = Math.max(8, Math.min(32, Math.round((2 * Math.PI * r) / step)))
    for (let k = 0; k < n; k++) yield [Math.cos((k / n) * Math.PI * 2) * r, Math.sin((k / n) * Math.PI * 2) * r]
  }
}

function hits(parts: Part[], obstacles: Obstacle[]): Obstacle | undefined {
  const bounds = union(parts)
  const close = obstacles.filter((o) => near(bounds, o.bounds, -TOUCH))
  if (!close.length) return
  for (const part of parts) {
    const own = boundsOf(part)
    for (const o of close) if (near(own, o.bounds, -TOUCH) && depth(part, o.part) > TOUCH) return o
  }
}

/** A thing turned by `yaw` and set so that its footprint's middle is at (x, z) and its foot at y. */
function stand(item: Item, x: number, y: number, z: number, yaw: number) {
  const turned = item.parts.map((p) => ({ c: rotate(p.c, yawQ(yaw)), h: p.h, q: mulQ(yawQ(yaw), p.q) }))
  const b = union(turned)
  const pos: V3 = [x - (b.min[0] + b.max[0]) / 2, y - b.min[1], z - (b.min[2] + b.max[2]) / 2]
  return { pos, parts: turned.map((p) => ({ ...p, c: add(p.c, pos) })) }
}

/** The footprint of a thing in the frame of a top turned by `yaw`: half its width and half its depth. */
function footprint(item: Item, relative: number): [number, number] {
  const b = union(item.parts.map((p) => ({ c: rotate(p.c, yawQ(relative)), h: p.h, q: mulQ(yawQ(relative), p.q) })))
  return [(b.max[0] - b.min[0]) / 2, (b.max[2] - b.min[2]) / 2]
}

export function layout(items: Item[], supports: Support[], statics: Part[]): Layout {
  const tops = new Map(supports.map((s) => [s.id, s]))
  const placed = new Map<string, Placed>(), problems: Problem[] = []
  const world: Obstacle[] = statics.map((p) => obstacle(p)).filter((o) => o.bounds.max[1] > FLOORING)
  const taken: Obstacle[] = []
  const fault = (id: string, code: Problem['code'], detail: string) => problems.push({ id, code, detail })

  for (const item of inOrder(items)) {
    const { rel } = item
    if (!item.parts.length || item.parts.some((p) => ![...p.c, ...p.h, ...p.q].every(Number.isFinite))) {
      fault(item.id, 'invalid', 'has no shape, or a number that is not one')
      continue
    }
    const local = union(item.parts)
    const size = sub(local.max, local.min)
    if (Math.max(...size) > 4 || Math.max(...size) < 0.005) fault(item.id, 'scale', `is ${size.map((n) => n.toFixed(2)).join(' x ')} m`)

    /** Candidates: where the footprint's middle goes, its foot's height and its turn. */
    let tries: () => Generator<{ x: number; y: number; z: number; yaw: number; off: number }>
    let on: string | undefined
    if ('fixed' in rel) {
      const yaw = rel.yaw ?? 0
      const set = { id: item.id, pos: rel.fixed, yaw, parts: item.parts.map((p) => ({ c: add(rotate(p.c, yawQ(yaw)), rel.fixed), h: p.h, q: mulQ(yawQ(yaw), p.q) })), shifted: 0 }
      placed.set(item.id, set)
      taken.push(...set.parts.map((p) => obstacle(p, item.id)))
      continue
    } else if ('against' in rel) {
      const [x, y, z] = rel.against, yaw = rel.yaw ?? 0
      const back = rotate([0, 0, -1], yawQ(yaw))
      const inside = (d: number) => hits(stand(item, x + back[0] * d, y, z + back[2] * d, yaw).parts, world)
      // Out of the wall first if it starts in it, then back until the next step would be in it.
      let d = 0
      while (d > -0.3 && inside(d)) d -= 0.002
      while (d < 0.3 && !inside(d + 0.002)) d += 0.002
      if (d >= 0.3) fault(item.id, 'no-room', 'has nothing behind it to be fixed to')
      tries = function* () { yield { x: x + back[0] * d, y, z: z + back[2] * d, yaw, off: Math.abs(d) } }
    } else if ('rest' in rel) {
      const [x, y, z] = rel.rest, yaw = rel.yaw ?? 0
      const [hw, hd] = footprint(item, yaw)
      const tops = [...world, ...taken].map((o) => o.bounds).filter((b) => b.max[1] > y - 0.25 && b.max[1] < y + 0.12)
      const under = (px: number, pz: number) => tops.filter((b) => px >= b.min[0] - 1e-6 && px <= b.max[0] + 1e-6 && pz >= b.min[2] - 1e-6 && pz <= b.max[2] + 1e-6).map((b) => b.max[1])
      tries = function* () {
        for (const [dx, dz] of rings(0.6)) {
          const cx = x + dx, cz = z + dz
          const heights = under(cx, cz)
          if (y < 0.25) heights.push(0)
          if (!heights.length) continue
          const h = Math.max(...heights)
          // Every corner of its foot has to be over that top, not past an edge.
          const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
          if (h > 0.03 && !corners.every(([u, v]) => under(cx + u * hw * 0.98, cz + v * hd * 0.98).some((t) => Math.abs(t - h) < TOUCH))) continue
          yield { x: cx, y: h, z: cz, yaw, off: Math.hypot(dx, dz) }
        }
      }
    } else if ('on' in rel) {
      const below = placed.get(rel.on), top = tops.get(rel.on) ?? (below && topOf(below))
      if (!top) { fault(item.id, 'unknown-support', `there is nothing called ${rel.on}`); continue }
      on = rel.on
      const margin = rel.margin ?? MARGIN, [u, v] = rel.at ?? [0, 0]
      tries = function* () {
        for (const extra of [0, Math.PI / 2, Math.PI]) {
          const relative = (rel.yaw ?? 0) + extra
          const [hw, hd] = footprint(item, relative)
          const maxU = top.w / 2 - hw - margin, maxV = top.d / 2 - hd - margin
          if (maxU < 0 || maxV < 0) continue
          const seen = new Set<string>()
          for (const [du, dv] of rings(Math.hypot(top.w, top.d))) {
            const a = Math.min(maxU, Math.max(-maxU, u + du)), b = Math.min(maxV, Math.max(-maxV, v + dv))
            const key = `${a.toFixed(3)} ${b.toFixed(3)}`
            if (seen.has(key)) continue
            seen.add(key)
            const offset = rotate([a, 0, b], yawQ(top.yaw))
            yield { x: top.at[0] + offset[0], y: top.at[1], z: top.at[2] + offset[2], yaw: top.yaw + relative, off: Math.hypot(a - u, b - v) }
          }
        }
      }
    } else {
      let x: number, z: number, y = 0, yaw: number
      if ('floor' in rel) {
        ;[x, z] = rel.floor
        y = rel.y ?? 0
        yaw = rel.yaw ?? 0
      } else {
        const before = placed.get(rel.front), top = tops.get(rel.front) ?? (before && topOf(before))
        if (!top) { fault(item.id, 'unknown-support', `there is nothing called ${rel.front}`); continue }
        yaw = top.yaw + (rel.yaw ?? Math.PI)
        const [, hd] = footprint(item, rel.yaw ?? Math.PI)
        const offset = rotate([rel.across ?? 0, 0, top.d / 2 + (rel.gap ?? 0.05) + hd], yawQ(top.yaw))
        x = top.at[0] + offset[0]
        z = top.at[2] + offset[2]
      }
      tries = function* () {
        for (const [dx, dz] of rings(0.8, 0.04)) yield { x: x + dx, y, z: z + dz, yaw, off: Math.hypot(dx, dz) }
      }
    }

    let found: (ReturnType<typeof stand> & { yaw: number; off: number }) | undefined
    let first: (ReturnType<typeof stand> & { yaw: number; off: number }) | undefined, blocker: Obstacle | undefined
    // Only what is near where this can end up is worth testing.
    let around: Obstacle[] | undefined
    for (const t of tries()) {
      const stood = stand(item, t.x, t.y, t.z, t.yaw)
      if (!around) {
        const b = union(stood.parts), reach = 4
        around = [...world, ...taken].filter((o) => near({ min: [b.min[0] - reach, b.min[1] - 0.1, b.min[2] - reach], max: [b.max[0] + reach, b.max[1] + 0.1, b.max[2] + reach] }, o.bounds))
      }
      const hit = hits(stood.parts, around)
      first ??= { ...stood, yaw: t.yaw, off: t.off }
      blocker ??= hit
      if (!hit) { found = { ...stood, yaw: t.yaw, off: t.off }; break }
    }
    if (!found) {
      fault(item.id, 'no-room', first ? `no clear place on ${on ?? 'the floor'}${blocker?.id ? `: ${blocker.id} is in the way` : ''}` : `is larger than ${on ?? 'what is under it'}`)
      found = first
    }
    if (!found) continue
    const set: Placed = { id: item.id, pos: found.pos, yaw: found.yaw, parts: found.parts, on, shifted: found.off }
    placed.set(item.id, set)
    taken.push(...set.parts.map((p) => obstacle(p, item.id)))
  }
  problems.push(...check(items, placed, tops, statics))
  return { placed, supports: tops, problems }
}

/** Looks over a finished layout again, without trusting how it was made. */
export function check(items: Item[], placed: Map<string, Placed>, supports: Map<string, Support>, statics: Part[]): Problem[] {
  const problems: Problem[] = []
  const world = statics.map((p) => obstacle(p)).filter((o) => o.bounds.max[1] > FLOORING)
  const others = [...placed.values()].flatMap((t) => t.parts.map((p) => obstacle(p, t.id)))
  for (const item of items) {
    const thing = placed.get(item.id)
    if (!thing) continue
    const all = union(thing.parts)
    // What is fixed to a wall may sit into it; it only has to touch.
    if ('fixed' in item.rel || 'against' in item.rel) {
      const touches = [...world, ...others.filter((o) => o.id !== item.id)].some((o) => near(all, o.bounds, 0.01) && thing.parts.some((p) => depth({ ...p, h: [p.h[0] + 0.01, p.h[1] + 0.01, p.h[2] + 0.01] }, o.part) > 0))
      if (!touches && all.min[1] > 0.01) problems.push({ id: item.id, code: 'unsupported', detail: 'is fixed to nothing' })
      continue
    }
    const hit = hits(thing.parts, [...world, ...others.filter((o) => o.id !== item.id)])
    if (hit) problems.push({ id: item.id, code: 'overlaps', detail: hit.id ? `is inside ${hit.id}` : `is inside something at ${hit.part.c.map((n) => n.toFixed(2)).join(', ')}, ${hit.part.h.map((n) => (n * 2).toFixed(2)).join(' x ')}` })
    const foot = all.min[1]
    const rests = foot < 0.01 || [...world, ...others.filter((o) => o.id !== item.id)].some((o) => Math.abs(o.bounds.max[1] - foot) < TOUCH && near(all, o.bounds, TOUCH))
    if (!rests) problems.push({ id: item.id, code: 'unsupported', detail: `has nothing under it at ${foot.toFixed(3)} m` })
    if (item.kind === 'dynamic' && !balanced(thing.parts)) problems.push({ id: item.id, code: 'unstable', detail: 'would tip over: its weight is not above its foot' })
    const top = thing.on ? supports.get(thing.on) : undefined
    if (top) {
      const turn = yawQ(-top.yaw)
      const b = union(thing.parts.map((p) => ({ c: rotate(sub(p.c, top.at), turn), h: p.h, q: mulQ(turn, p.q) })))
      const over = Math.max(-top.w / 2 - b.min[0], b.max[0] - top.w / 2, -top.d / 2 - b.min[2], b.max[2] - top.d / 2)
      if (over > TOUCH) problems.push({ id: item.id, code: 'off-edge', detail: `hangs ${(over * 100).toFixed(1)} cm over ${top.id}` })
    }
  }
  return problems
}

/** Whether the middle of a thing's weight is above what it stands on. */
function balanced(parts: Part[]) {
  const foot = union(parts).min[1]
  const under = union(parts.filter((p) => boundsOf(p).min[1] < foot + 0.006))
  let x = 0, z = 0, all = 0
  for (const p of parts) {
    const v = p.h[0] * p.h[1] * p.h[2]
    x += p.c[0] * v; z += p.c[2] * v; all += v
  }
  return x / all >= under.min[0] && x / all <= under.max[0] && z / all >= under.min[2] && z / all <= under.max[2]
}

/** A point on a top for something `w` by `d` that the room places itself, brought inside the edges. */
export function within(top: Support, [x, z]: [number, number], [w, d]: [number, number], margin = MARGIN): [number, number] {
  const local = rotate([x - top.at[0], 0, z - top.at[2]], yawQ(-top.yaw))
  const clamp = (v: number, most: number) => Math.min(Math.max(0, most), Math.max(-Math.max(0, most), v))
  const inside = rotate([clamp(local[0], top.w / 2 - w / 2 - margin), 0, clamp(local[2], top.d / 2 - d / 2 - margin)], yawQ(top.yaw))
  return [top.at[0] + inside[0], top.at[2] + inside[2]]
}

export const box = (c: V3, size: V3, q = IDENTITY): Part => ({ c, h: [size[0] / 2, size[1] / 2, size[2] / 2], q })
