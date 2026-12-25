// Turning, evened out over frames: node --test tests-stage/evenTurn.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { evenTurn } from '../src/places/evenTurn.ts'

/** Reports every `report` ms from a steady hand, drawn every `screen` ms; what each frame turned. */
function steady(report: number, screen: number, stop = 1000) {
  const turned: number[] = []
  let got = 0
  const turn = evenTurn((x) => { got += x })
  let next = report
  for (let now = screen; now < stop + 100; now += screen) {
    for (; next <= now && next <= stop; next += report) turn.add(report, 0, next)
    got = 0
    turn.frame(now)
    turned.push(got)
  }
  return turned
}

test('a 130 Hz mouse on a 165 Hz screen turns every frame about the same', () => {
  const run = steady(1000 / 132, 1000 / 165).slice(5, 150)
  assert.ok(Math.min(...run) > 5 && Math.max(...run) < 7, `${Math.min(...run)} to ${Math.max(...run)}`)
})

test('nothing is lost or added, and it stops with the mouse', () => {
  const run = steady(8, 6, 400)
  const sum = run.reduce((a, b) => a + b, 0)
  assert.ok(Math.abs(sum - 400) < 1e-6, String(sum))
  // Frames that start more than a report and a frame after the last report turn nothing.
  assert.equal(run.slice(Math.ceil((400 + 8) / 6)).filter((x) => Math.abs(x) > 1e-9).length, 0)
})

test('a lone flick arrives whole', () => {
  let got = 0
  const turn = evenTurn((x) => { got += x })
  turn.add(1, 0, 100)
  turn.add(900, 0, 500)
  turn.frame(520)
  assert.equal(got, 901)
})
