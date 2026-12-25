// The layout and the physics without a picture: node --test tests-stage/*.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { depth, union, yawQ } from '../src/stage/geom.ts'
import { box, check, layout, type Item, type Support } from '../src/stage/layout.ts'
import { createPhysics, holdsUp, type Body } from '../src/stage/physics.ts'

const desk: Support = { id: 'desk', at: [2, 0.75, -1], yaw: Math.PI / 2, w: 1.6, d: 0.8 }
const top = box([2, 0.725, -1], [1.6, 0.05, 0.8], yawQ(Math.PI / 2))
const legs = [-0.7, 0.7].map((z) => box([2, 0.35, -1 + z], [0.7, 0.7, 0.06]))
const statics = [top, ...legs]
/** A thing whose origin is well off its own middle. */
const thing = (id: string, w: number, h: number, d: number, rel: Item['rel'], origin: [number, number, number] = [0.3, -0.2, 0.1]): Item =>
  ({ id, kind: 'dynamic', mass: 0.5, rel, parts: [box([origin[0], origin[1] + h / 2, origin[2]], [w, h, d])] })
const foot = (set: ReturnType<typeof layout>, id: string) => union(set.placed.get(id)!.parts)
const clean = (set: ReturnType<typeof layout>) => assert.deepEqual(set.problems, [])

test('rests on the top whatever its pivot', () => {
  const set = layout([thing('phone', 0.2, 0.06, 0.25, { on: 'desk' })], [desk], statics)
  clean(set)
  assert.ok(Math.abs(foot(set, 'phone').min[1] - 0.75) < 1e-9)
})

test('asked beyond the edge, stays inside it, on a turned desk', () => {
  const set = layout([thing('lamp', 0.14, 0.4, 0.14, { on: 'desk', at: [2, 2] })], [desk], statics)
  clean(set)
  const b = foot(set, 'lamp')
  // The desk is turned: its width runs along z.
  assert.ok(b.min[0] >= 1.6 && b.max[0] <= 2.4 && b.min[2] >= -1.8 && b.max[2] <= -0.2, JSON.stringify(b))
})

test('a turned long thing keeps its footprint on the top', () => {
  const set = layout([thing('ruler', 0.6, 0.02, 0.05, { on: 'desk', at: [0.8, 0], yaw: 0.7 })], [desk], statics)
  clean(set)
})

test('crowded things do not overlap, and a full top is reported', () => {
  const mugs = Array.from({ length: 30 }, (_, i) => thing(`mug${i}`, 0.1, 0.1, 0.1, { on: 'desk', at: [0, 0] }))
  const set = layout(mugs, [desk], statics)
  clean(set)
  const parts = [...set.placed.values()].map((p) => p.parts[0])
  for (let i = 0; i < parts.length; i++) for (let j = 0; j < i; j++) assert.ok(depth(parts[i], parts[j]) <= 0.003)
  const full = layout(Array.from({ length: 9 }, (_, i) => thing(`box${i}`, 0.45, 0.2, 0.45, { on: 'desk' })), [desk], statics)
  assert.ok(full.problems.some((p) => p.code === 'no-room'))
})

test('keeps out of solid things above the top, such as a screen', () => {
  const screen = box([2, 1.0, -1], [0.05, 0.5, 0.7])
  const set = layout([thing('notes', 0.2, 0.01, 0.2, { on: 'desk' }), thing('tower', 0.2, 0.4, 0.3, { on: 'desk' })], [desk], [...statics, screen])
  clean(set)
  assert.ok(depth(set.placed.get('tower')!.parts[0], screen) <= 0.003)
})

test('stacks on another thing and stands before a desk', () => {
  const set = layout([
    thing('mug', 0.09, 0.1, 0.09, { on: 'book' }),
    thing('book', 0.2, 0.03, 0.26, { on: 'desk', at: [0.5, 0] }),
    thing('chair', 0.5, 0.9, 0.5, { front: 'desk', gap: 0.05 }),
  ], [desk], statics)
  clean(set)
  assert.ok(Math.abs(foot(set, 'mug').min[1] - 0.78) < 1e-9)
  // The desk's front faces +x once turned.
  assert.ok(foot(set, 'chair').min[0] > 2.4)
})

test('the check sees what floats, sinks and hangs over', () => {
  const items = [thing('a', 0.1, 0.1, 0.1, { on: 'desk' })]
  const set = layout(items, [desk], statics)
  const broken = (dy: number, dx: number) => new Map([['a', { ...set.placed.get('a')!, parts: set.placed.get('a')!.parts.map((p) => ({ ...p, c: [p.c[0] + dx, p.c[1] + dy, p.c[2]] as [number, number, number] })) }]])
  const codes = (m: typeof set.placed) => check(items, m, set.supports, statics).map((p) => p.code)
  assert.ok(codes(broken(0.02, 0)).includes('unsupported'))
  assert.ok(codes(broken(-0.02, 0)).includes('overlaps'))
  assert.ok(codes(broken(0, 0.38)).includes('off-edge'))
})

test('a top-heavy thing is reported before it can topple', () => {
  const lamp: Item = { id: 'lamp', kind: 'dynamic', rel: { on: 'desk' }, parts: [box([0, 0.01, 0], [0.1, 0.02, 0.1]), box([0, 0.2, 0], [0.02, 0.36, 0.02]), box([0.2, 0.4, 0], [0.3, 0.1, 0.15])] }
  assert.ok(layout([lamp], [desk], statics).problems.some((p) => p.code === 'unstable'))
})

test('rests on whatever is under a point, clear of its edge', () => {
  const set = layout([thing('mug', 0.1, 0.1, 0.1, { rest: [2.38, 0.8, -1] }), thing('bin', 0.3, 0.3, 0.3, { rest: [0, 0, 0] })], [desk], statics)
  clean(set)
  assert.ok(Math.abs(foot(set, 'mug').min[1] - 0.75) < 1e-9 && foot(set, 'mug').max[0] <= 2.4 + 1e-3)
  assert.ok(Math.abs(foot(set, 'bin').min[1]) < 1e-9)
})

test('a chart is fixed to the wall behind it', () => {
  const wall = box([0, 1.5, -2.07], [4, 3, 0.14])
  for (const z of [-1.9, -2.01]) {
    const set = layout([{ id: 'chart', kind: 'static', rel: { against: [0, 0.5, z] }, parts: [box([0, 0.75, 0], [0.22, 1.5, 0.02])] }], [], [wall])
    clean(set)
    assert.ok(Math.abs(foot(set, 'chart').min[2] + 2) < 0.006, String(foot(set, 'chart').min[2]))
  }
})

test('physics takes over without a jump, lets things fall, and resets', async () => {
  const items = [
    thing('book', 0.2, 0.03, 0.26, { on: 'desk', at: [0.4, 0] }), thing('mug', 0.09, 0.1, 0.09, { on: 'book' }),
    thing('phone', 0.2, 0.06, 0.25, { on: 'desk', at: [-0.4, 0] }), thing('crate', 0.4, 0.3, 0.4, { floor: [0, 0] }),
  ]
  const set = layout(items, [desk], statics)
  clean(set)
  const bodies: Body[] = items.map((i) => ({ id: i.id, parts: i.parts, pos: set.placed.get(i.id)!.pos, q: yawQ(set.placed.get(i.id)!.yaw), mass: i.mass }))
  const physics = await createPhysics(statics, bodies)
  assert.equal(physics.busy(), false)
  const off = (id: string) => Math.hypot(...physics.pose(id).pos.map((n, i) => n - set.placed.get(id)!.pos[i]))
  physics.wake()
  for (let i = 0; i < 240; i++) physics.step(1 / 60)
  for (const item of items) assert.ok(off(item.id) < 0.006, `${item.id} moved ${off(item.id)}`)
  assert.equal(physics.busy(), false, 'everything sleeps again')

  physics.grab('phone', [3.2, 1.2, -1])
  for (let i = 0; i < 60; i++) physics.step(1 / 60)
  assert.ok(Math.abs(physics.pose('phone').pos[0] - set.placed.get('phone')!.pos[0]) > 0.5)
  physics.release()
  for (let i = 0; i < 300; i++) physics.step(1 / 60)
  const fallen = union(bodies[2].parts.map((p) => ({ ...p, c: p.c })))
  assert.ok(physics.pose('phone').pos[1] + fallen.min[1] < 0.05 || physics.pose('phone').pos[1] < 0.5, 'it fell to the floor')

  physics.reset()
  for (const item of items) assert.ok(off(item.id) < 1e-5)
  assert.equal(physics.busy(), false)
  physics.dispose()
})

test('small things and ankle-high ones never hold the walker up, big ones do', () => {
  const at = (w: number, h: number, d: number, y = 0) => ({ min: [0, y, 0] as [number, number, number], max: [w, y + h, d] as [number, number, number] })
  assert.equal(holdsUp(0.2, at(0.12, 0.12, 0.12)), false)
  // A toy block standing on another.
  assert.equal(holdsUp(0.2, at(0.12, 0.12, 0.12, 0.12)), false)
  assert.equal(holdsUp(20, at(0.6, 0.1, 0.6)), false)
  assert.equal(holdsUp(4, at(0.34, 0.3, 0.34)), true)
  assert.equal(holdsUp(6, at(0.5, 0.9, 0.5)), true)
})

const seat = [box([0, 0.45, 0], [0.46, 0.06, 0.46]), box([0, 0.75, -0.21], [0.46, 0.5, 0.04]), ...[-0.2, 0.2].flatMap((x) => [-0.2, 0.2].map((z) => box([x, 0.21, z], [0.04, 0.42, 0.04])))]
/** Runs ten seconds, shoving chair `a` for the first few, and says how high it got, how upright it ended and whether all is still. */
async function shoved(around: typeof statics, chairs: [string, number, number, number][], vx: number, vz: number, steps: number) {
  const world = await createPhysics(around, chairs.map(([id, x, z, yaw]) => ({ id, parts: seat, pos: [x, 0, z] as [number, number, number], q: yawQ(yaw), mass: 6, friction: 0.5 })))
  let high = 0
  for (let i = 0; i < 600; i++) {
    if (i < steps) world.push('a', vx, vz)
    world.step(1 / 60)
    high = Math.max(high, world.pose('a').pos[1])
  }
  const upright = chairs.map(([id]) => { const [x, , z] = world.pose(id).q; return 1 - 2 * (x * x + z * z) })
  return { high, upright, busy: world.busy(), at: world.pose('a').pos }
}

test('a chair walked into a desk neither climbs it nor tips, and stops', async () => {
  const table = [box([0, 0.73, -1], [1.6, 0.05, 0.8]), box([-0.75, 0.36, -1], [0.05, 0.72, 0.7]), box([0.75, 0.36, -1], [0.05, 0.72, 0.7])]
  for (const [x, yaw, vx, vz] of [[0, 0, 0, -0.9], [0.4, 0.7, 0.6, -0.65]]) {
    const end = await shoved(table, [['a', x, -0.2, yaw]], vx, vz, 180)
    assert.ok(end.high < 0.1, `rose to ${end.high}`)
    assert.ok(end.upright[0] > 0.98, `tipped to ${end.upright[0]}`)
    assert.ok(!end.busy, 'still moving')
  }
})

test('a chair walked into another slides it along, both on their feet', async () => {
  const end = await shoved([], [['a', 0, 1, 0], ['b', 0.75, 1, 0]], 0.9, 0, 120)
  assert.ok(end.upright.every((u) => u > 0.98), `tipped to ${end.upright}`)
  assert.ok(end.at[0] > 0.8 && end.at[0] < 2.2, `went to ${end.at[0]}`)
  assert.ok(!end.busy, 'still moving')
})

test('a thing carried into another does not launch it', async () => {
  const world = await createPhysics([], ['a', 'b'].map((id, i) => ({ id, parts: seat, pos: [-i, 0, 1] as [number, number, number], q: yawQ(0), mass: 6 })))
  world.grab('b', [-1, 0.6, 1])
  let fast = 0, last = world.pose('a').pos
  for (let i = 0; i < 300; i++) {
    if (i === 40) world.drag([0.9, 0.4, 1])
    if (i === 80) world.release()
    world.step(1 / 60)
    const now = world.pose('a').pos
    fast = Math.max(fast, Math.hypot(now[0] - last[0], now[1] - last[1], now[2] - last[2]) * 60)
    last = now
  }
  assert.ok(fast < 3, `thrown at ${fast} m/s`)
})
