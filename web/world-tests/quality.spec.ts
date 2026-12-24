/** How much the 3D places draw follows the frame times: down when they stay slow, and back once they are quick. */
import { expect, test } from '@playwright/test'
import * as THREE from 'three'
import { feel } from '../src/places/feel'
import { inUse } from '../src/places/inUse'
import { keepDrawing } from '../src/places/quality'

const make = () => {
  Object.assign(globalThis, { window: { devicePixelRatio: 2 }, document: { hidden: false } })
  let ratio = 1.5
  const renderer = { getPixelRatio: () => ratio, setPixelRatio: (r: number) => { ratio = r }, setSize: () => {}, shadowMap: {} } as unknown as THREE.WebGLRenderer
  const drawing = keepDrawing(renderer, new THREE.Scene(), { clientWidth: 800, clientHeight: 600 } as HTMLElement)
  return { run: (ms: number, seconds: number) => { for (let t = 0; t < seconds * 1000; t += ms) drawing.frame(ms) }, ratio: () => ratio }
}

test('a short stutter lowers nothing', () => {
  feel.nightQuality = 'auto'
  const place = make()
  place.run(16.7, 10)
  place.run(200, 2)
  place.run(16.7, 10)
  expect(inUse.name).toBe('high')
})

test('a busy graphics card lowers it, sharpness last, and it all comes back', () => {
  feel.nightQuality = 'auto'
  const place = make()
  place.run(200, 8)
  expect(place.ratio()).toBe(1.5)
  place.run(200, 60)
  expect(inUse.name).toBe('low')
  place.run(16.7, 90)
  expect(inUse.name).toBe('high')
  expect(place.ratio()).toBe(1.5)
})

test('a choice made by hand is left as chosen', () => {
  feel.nightQuality = 'high'
  const place = make()
  place.run(200, 60)
  expect(inUse.name).toBe('high')
  feel.nightQuality = 'auto'
})
