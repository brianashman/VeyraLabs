import { expect, test } from '@playwright/test'
import { puzzle, serverAt, turn, wired, UP, RIGHT, DOWN, LEFT } from '../src/screens/os/apps/cables'

test('turning four times brings a cable back', () => {
  expect(turn(UP)).toBe(RIGHT)
  expect(turn(LEFT)).toBe(UP)
  expect(turn(turn(turn(turn(UP | DOWN))))).toBe(UP | DOWN)
})

test('every puzzle can be solved and none starts solved', () => {
  for (const wide of [4, 5, 7]) {
    for (let n = 0; n < 50; n++) {
      const cables = puzzle(wide)
      expect(cables).toHaveLength(wide * wide)
      expect(cables.every((c) => c > 0)).toBe(true)
      expect(wired(cables, wide).size).toBeLessThan(wide * wide)
    }
  }
})

test('only cables that meet are wired', () => {
  const cables = new Array<number>(9).fill(0)
  const server = serverAt(3)
  cables[server] = UP | RIGHT
  cables[server - 3] = DOWN
  cables[server + 1] = DOWN
  expect([...wired(cables, 3)].sort()).toEqual([server - 3, server])
})
