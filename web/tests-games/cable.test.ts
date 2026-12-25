// node --test tests-games/cable.test.ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { advance, pace, start, toward, turn, type Run } from '../src/games/cable/rules.ts'

const corner = () => 0

test('it moves, turns and cannot turn back', () => {
  let run = start(corner)
  assert.equal(turn(run, 'left'), run)
  run = advance(turn(turn(run, 'up'), 'left'))
  assert.deepEqual(run.cable[0], { x: 4, y: 5 })
  run = advance(run)
  assert.deepEqual(run.cable[0], { x: 3, y: 5 })
  assert.equal(run.cable.length, 3)
})

test('a port makes it longer and a new one appears off the cable', () => {
  const run = advance({ ...start(corner), port: { x: 5, y: 6 } }, corner)
  assert.equal(run.score, 1)
  assert.equal(run.cable.length, 4)
  assert.ok(!run.cable.some((c) => c.x === run.port.x && c.y === run.port.y))
})

test('the wall and the cable itself end the run', () => {
  let run: Run = start(corner)
  for (let i = 0; i < 30; i++) run = advance(run)
  assert.ok(run.over)
  assert.deepEqual(run.cable[0], { x: 16, y: 6 })
  const loop = [{ x: 5, y: 5 }, { x: 4, y: 5 }, { x: 4, y: 6 }, { x: 5, y: 6 }, { x: 6, y: 6 }]
  assert.ok(advance({ ...start(corner), cable: loop, way: 'down' }).over)
  // The far end has just left, so following it is allowed.
  assert.ok(!advance({ ...start(corner), cable: loop.slice(0, 4), way: 'down' }).over)
})

test('pointing at a spot turns across the way it is going, and the pace has a limit', () => {
  const run = start(corner)
  assert.equal(toward(run, { x: 9, y: 2 }), 'up')
  assert.equal(toward(run, { x: 9, y: 6 }), undefined)
  assert.equal(pace(0), 160)
  assert.equal(pace(100), 75)
})
