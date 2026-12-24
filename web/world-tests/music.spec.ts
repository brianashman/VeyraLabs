/** The order the music plays in. */
import { expect, test } from '@playwright/test'
import { mixed } from '../src/night/playlist'

test('every track once in each round, and never the same twice in a row', () => {
  for (const count of [2, 4, 7]) {
    const next = mixed(count)
    let last = -1
    for (let round = 0; round < 500; round++) {
      const played = Array.from({ length: count }, () => next())
      expect(new Set(played).size).toBe(count)
      for (const track of played) {
        expect(track).not.toBe(last)
        last = track
      }
    }
  }
  const alone = mixed(1)
  expect([alone(), alone()]).toEqual([0, 0])
})
