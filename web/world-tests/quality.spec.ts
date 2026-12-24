/** How much the 3D places draw follows the frame times: down when they stay slow, and back once they are quick. */
import { expect, test } from '@playwright/test'
import * as THREE from 'three'
import { feel } from '../src/places/feel'
import { inUse } from '../src/places/inUse'
import { keepDrawing } from '../src/places/quality'

const make = () => {
  Object.assign(globalThis, { window: { devicePixelRatio: 2 }, document: { hidden: false }, localStorage: { getItem: () => null, setItem: () => {} } })
  let ratio = 1.5
  const renderer = { getPixelRatio: () => ratio, setPixelRatio: (r: number) => { ratio = r }, setSize: () => {}, shadowMap: {}, setRenderTarget: () => {}, compileAsync: () => Promise.resolve() } as unknown as THREE.WebGLRenderer
  const drawing = keepDrawing(renderer, new THREE.Scene(), { clientWidth: 800, clientHeight: 600 } as HTMLElement, new THREE.PerspectiveCamera())
  return { run: async (ms: number, seconds: number) => {
    // A change of step waits for its shaders, so each frame lets what is waiting happen.
    for (let t = 0; t < seconds * 1000; t += ms) { drawing.frame(ms); await new Promise((r) => setImmediate(r)) }
  }, ratio: () => ratio }
}

test('what a short stutter costs is given back', async () => {
  feel.nightQuality = 'auto'
  const place = make()
  await place.run(16.7, 10)
  await place.run(200, 2)
  await place.run(16.7, 30)
  expect(inUse.name).toBe('high')
})

test('a busy graphics card lowers it, sharpness last, and it all comes back', async () => {
  feel.nightQuality = 'auto'
  const place = make()
  await place.run(200, 60)
  expect(inUse.name).toBe('low')
  await place.run(16.7, 90)
  expect(inUse.name).toBe('high')
  expect(place.ratio()).toBe(1.5)
})

test('a choice made by hand is left as chosen', async () => {
  feel.nightQuality = 'high'
  const place = make()
  await place.run(200, 60)
  expect(inUse.name).toBe('high')
  feel.nightQuality = 'auto'
})
