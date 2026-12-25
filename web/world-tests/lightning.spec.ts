import { expect, test } from '@playwright/test'
import { flashAt } from '../src/places/rain'

test('a flash of lightning brightens once and fades: it never flickers', () => {
  const seen = Array.from({ length: 400 }, (_, i) => flashAt(i / 100))
  const peak = seen.indexOf(Math.max(...seen))
  seen.slice(1).forEach((v, i) => expect(i < peak ? v >= seen[i] : v <= seen[i], `at ${(i + 1) / 100} s`).toBe(true))
  expect(seen[peak]).toBeLessThanOrEqual(0.7)
  expect(seen.at(-1)).toBe(0)
})
