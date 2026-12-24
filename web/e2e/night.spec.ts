import { expect, test } from '@playwright/test'
import { stackTag } from '../src/night/tags'

test('rack tags stack without covering each other, whatever the rounding', () => {
  // 165.3 + 36 - 165.3 comes to a hair under 36, which once stacked the same tag for ever.
  for (const top of [165, 165.3, 90.1, 40.7, 1000.000001]) {
    for (let i = 0; i < 200; i++) {
      const placed: { x: number; y: number }[] = []
      const ys = Array.from({ length: 6 }, () => stackTag(placed, 500, top + i * 0.017))
      for (let k = 1; k < ys.length; k++) expect(ys[k] - ys[k - 1]).toBeGreaterThan(35.8)
    }
  }
})
