import { expect, test } from '@playwright/test'
import { createPlayer } from '../src/places/player'

const open = { step: (at: { x: number; z: number }, dx: number, dz: number) => { at.x += dx; at.z += dz } }
const held = (...keys: string[]) => new Set(keys)

/** Metres gone forward in a second of frames. */
function second(keys: Set<string>, setting = 1, frames = 60) {
  const player = createPlayer(open, 2.8), at = { x: 0, z: 0 }
  for (let i = 0; i < frames; i++) player.walk(at, 0, keys, 1 / frames, setting)
  return -at.z
}

test('walking keeps its pace and running is faster, at any frame rate', () => {
  expect(second(held('w'))).toBeCloseTo(2.8, 5)
  for (const frames of [60, 165]) {
    const ran = second(held('w', 'shift'), 1, frames)
    expect(ran).toBeGreaterThan(3.9)
    expect(ran).toBeLessThan(4.62)
  }
  expect(second(held('shift'))).toBeCloseTo(0, 9)
})

test('running speeds up and slows down softly', () => {
  const player = createPlayer(open, 2.8), at = { x: 0, z: 0 }
  const frame = (keys: Set<string>) => { const z = at.z; player.walk(at, 0, keys, 0.01, 1); return (z - at.z) / 0.01 }
  expect(frame(held('w', 'shift'))).toBeLessThan(3)
  for (let i = 0; i < 100; i++) frame(held('w', 'shift'))
  const slowing = frame(held('w'))
  expect(slowing).toBeGreaterThan(4)
  for (let i = 0; i < 100; i++) frame(held('w'))
  expect(frame(held('w'))).toBeCloseTo(2.8, 1)
})

test('a fast walking setting is not sped past the limit, and what stops a step is asked often enough', () => {
  expect(second(held('w', 'shift'), 2)).toBeCloseTo(5.6, 5)
  const player = createPlayer(open, 2.8), at = { x: 0, z: 0 }
  // A wall of no thickness to speak of, half a metre ahead, met in one long frame.
  for (let i = 0; i < 20; i++) player.walk(at, 0, held('w', 'shift'), 0.05, 2, () => at.z < -0.5 && at.z > -0.65)
  expect(at.z).toBeGreaterThanOrEqual(-0.5)
})
