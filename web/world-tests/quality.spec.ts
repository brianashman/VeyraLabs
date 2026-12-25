/** How much the 3D places draw is what was picked, whatever the frame times do. */
import { expect, test } from '@playwright/test'
import * as THREE from 'three'
import { feel } from '../src/places/feel'
import { inUse } from '../src/places/inUse'
import { keepDrawing } from '../src/places/quality'

const make = () => {
  Object.assign(globalThis, { window: { devicePixelRatio: 2 }, document: { hidden: false }, localStorage: { getItem: () => null, setItem: () => {} } })
  let ratio = 1.5
  const renderer = { domElement: { addEventListener: () => {} }, getPixelRatio: () => ratio, setPixelRatio: (r: number) => { ratio = r }, setSize: () => {}, shadowMap: {}, setRenderTarget: () => {}, getContext: () => ({ getExtension: () => null, getParameter: () => 'Intel UHD', RENDERER: 0 }) } as unknown as THREE.WebGLRenderer
  const drawing = keepDrawing(renderer, new THREE.Scene(), { clientWidth: 800, clientHeight: 600 } as HTMLElement)
  return { drawing, run: (ms: number, seconds: number) => { for (let t = 0; t < seconds * 1000; t += ms) drawing.frame(ms) }, ratio: () => ratio }
}

test('slow frames change nothing, and are only noted', () => {
  feel.nightQuality = 'auto'
  const place = make()
  place.run(16.7, 10)
  place.run(200, 2)
  expect(inUse.slow).toBe(false)
  place.run(200, 60)
  expect(inUse.name).toBe('high')
  expect(place.ratio()).toBe(1.5)
  expect(inUse.slow).toBe(true)
})

test('a modest chip is timed once and starts where it can manage', () => {
  feel.nightQuality = 'auto'
  const place = make()
  place.drawing.measured(35)
  place.run(16.7, 30)
  expect(inUse.name).toBe('medium')
})

test('a choice made by hand is left as chosen', () => {
  feel.nightQuality = 'high'
  const place = make()
  place.run(200, 60)
  expect(inUse.name).toBe('high')
  feel.nightQuality = 'auto'
})
