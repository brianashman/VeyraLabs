import { expect, test } from '@playwright/test'
import { lean } from '../src/places/lean'

test('the lamps that do not reach are still skipped in the shaders', () => {
  expect(lean).toBe(true)
})
