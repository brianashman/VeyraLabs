// The held lead without a picture, pulled hard against furniture: node --test tests-stage/rope.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { box } from '../src/stage/layout.ts'
import { createRope, type Rope } from '../src/stage/rope.ts'
import type { V3 } from '../src/stage/geom.ts'

const anchor: V3 = [0, 1.2, 0]
const desk = box([0.6, 0.72, 0], [0.5, 0.05, 1.2])
const run = (rope: Rope, seconds: number) => { for (let i = 0; i < seconds * 60; i++) rope.step(1 / 60) }
const distance = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

test('the held end stops where the lead runs out', async () => {
  const rope = await createRope([desk], anchor, [0.3, 1.1, 0], 1.5)
  const got = rope.hold([5, 1.2, 0])
  assert.ok(distance(anchor, got) < 1.5)
  run(rope, 3)
  assert.ok(rope.stretch() < 1.08, `stretched to ${rope.stretch()}`)
  rope.dispose()
})

test('dragged hard under and over a desk, it comes back to its own length and never leaves the room', async () => {
  const rope = await createRope([desk], anchor, [0.3, 1.1, 0], 1.8)
  for (let i = 0; i < 6; i++) {
    rope.hold(i % 2 ? [1.3, 0.3, 0.3] : [0.7, 1.2, -0.3])
    run(rope, 0.3)
    for (const p of rope.points()) assert.ok(p.every(Number.isFinite) && p[1] > -0.02 && distance(anchor, p) < 2.1, JSON.stringify(p))
  }
  run(rope, 3)
  assert.ok(rope.stretch() < 1.08, `stretched to ${rope.stretch()}`)
  rope.dispose()
})

test('let go, it falls, comes to rest and asks for no more steps', async () => {
  const rope = await createRope([desk], anchor, [0.6, 1.0, 0], 1.5)
  rope.drop()
  let awake = true
  for (let i = 0; awake && i < 1200; i++) awake = rope.step(1 / 60)
  assert.equal(awake, false)
  rope.dispose()
})

test('dragged through the legs of a chair, it catches, lets go and ends its own length', async () => {
  const chair = [box([1, 0.45, 0], [0.46, 0.06, 0.46]), box([1, 0.75, -0.21], [0.46, 0.5, 0.04]), ...[-0.2, 0.2].flatMap((x) => [-0.2, 0.2].map((z) => box([1 + x, 0.21, z], [0.04, 0.42, 0.04])))]
  const rope = await createRope(chair, [0, 1.3, 0], [0.5, 1, 0], 1.8)
  // Down beyond the chair, round behind it and back hard, low enough to catch on the legs.
  for (const to of [[1.5, 0.1, 0.4], [1.5, 0.1, -0.4], [0.4, 0.1, -0.4], [0.2, 0.2, 0.6], [0, 1.3, 1.6]] as [number, number, number][]) {
    rope.hold(to)
    for (let i = 0; i < 60; i++) rope.step(1 / 60)
  }
  for (let i = 0; i < 120; i++) rope.step(1 / 60)
  assert.ok(rope.stretch() < 1.08, `stretched to ${rope.stretch()}`)
  assert.ok(rope.points().every((p) => p.every(Number.isFinite) && p[1] > -0.02), JSON.stringify(rope.points()))
  rope.dispose()
})
