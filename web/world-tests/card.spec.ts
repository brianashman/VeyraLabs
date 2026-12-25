/** Which computers are stopped before a 3D place, and what each browser is told. */
import { expect, test } from '@playwright/test'
import { acceleration, drawing } from '../src/places/card'

/** A canvas whose browser draws with the named chip; `caveat` as when it would have to draw slowly. */
const with3d = (chip: string | null, caveat = false) => () => ({
  getContext: (_: string, wants?: object) => (chip === null || (caveat && wants) ? null : {
    RENDERER: 0, getParameter: () => chip, getExtension: () => null,
  }),
}) as unknown as HTMLCanvasElement

test('only a computer with no card is stopped', () => {
  expect(drawing(with3d('ANGLE (NVIDIA GeForce RTX 4070)'))).toBe('card')
  expect(drawing(with3d('SVGA3D; build: RELEASE'))).toBe('card')
  expect(drawing(with3d('llvmpipe (LLVM 19)'))).toBe('software')
  expect(drawing(with3d('ANGLE (Google, SwiftShader Device)'))).toBe('software')
  expect(drawing(with3d('ANGLE (Microsoft Basic Render Driver)'))).toBe('software')
  expect(drawing(with3d('Intel UHD', true))).toBe('software')
  expect(drawing(with3d(null))).toBe('none')
})

test('each browser is given its own settings address', () => {
  expect(acceleration('Chrome/140 Safari/537 Edg/140').address).toBe('edge://settings/system')
  expect(acceleration('Chrome/140 Safari/537').address).toBe('chrome://settings/system')
  expect(acceleration('Gecko/20100101 Firefox/143').address).toBe('about:preferences')
  expect(acceleration('Version/18 Safari/605').address).toBeUndefined()
})
