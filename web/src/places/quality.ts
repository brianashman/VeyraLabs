/**
 * How much a 3D place draws. It never changes while somebody plays: on automatic the level that suits this computer is
 * picked once, while the first place loads, and after that only the player changes it. A place that stays slow is
 * noted, so that a lower setting can be suggested (SlowNotice.tsx).
 */
import * as THREE from 'three'
import { feel } from './feel'
import { thrifty } from './thrifty'
import { inUse } from './inUse'
import { noCard, startingLevel } from '../night/quality'

const steps = [
  { name: 'high', sharp: 1.5, window: true, shadows: true, finish: 'full' },
  { name: 'high, without window light', sharp: 1.5, window: false, shadows: true, finish: 'full' },
  { name: 'high, without shadows', sharp: 1.5, window: false, shadows: false, finish: 'light' },
  { name: 'medium', sharp: 1, window: false, shadows: false, finish: 'light' },
  { name: 'low', sharp: 0.7, window: false, shadows: false, finish: 'none' },
] as const
const chosen = { high: 0, medium: 3, low: 4 }
/**
 * For tools that do not look at the picture (thrifty.ts). Shadows stay as they are: they are worked out once, and turning
 * them off and on again can ask the hall for more textures than the card gives.
 */
const least = { sharp: 0.35, finish: 'none' } as const
/** Slower than about 45 frames a second is slow. */
const slow = 22

/** The step picked for this computer. (An older key held steps that play had lowered, which are not to be kept.) */
const kept = 'veyralabs.places.fitted'
const remembered = () => {
  const at = Number(localStorage.getItem(kept) ?? NaN)
  return Number.isInteger(at) && at >= 0 && at < steps.length ? at : undefined
}

/** The step to begin at, from the milliseconds one frame on High took the graphics chip. */
const fitting = (ms: number) => ms > 45 ? 4 : ms > 28 ? 3 : ms > 19 ? 2 : 0

const chipOf = (renderer: THREE.WebGLRenderer) => {
  const gl = renderer.getContext(), named = gl.getExtension('WEBGL_debug_renderer_info')
  return String(gl.getParameter(named ? named.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
}

export function keepDrawing(renderer: THREE.WebGLRenderer, scene: THREE.Scene, host: HTMLElement) {
  // With no real graphics card, automatic is Low from the first frame and no timing is needed.
  const weak = noCard(chipOf(renderer))
  inUse.drawn = true
  inUse.software = weak
  inUse.lost = false
  // A place that has been left no longer stands in the page, and losing its graphics then is no news.
  renderer.domElement.addEventListener('webglcontextlost', () => { if (host.isConnected) inUse.lost = true })
  let own = weak ? steps.length - 1 : remembered() ?? 0, at: number = own, total = 0, count = 0, settling = 2, bad = 0, applied = '', lit = 'true true'
  inUse.slow = false
  // Lamps are only touched when what is drawn of them changes: a place may have turned one off itself, and turning
  // them all back on can ask for more shadow textures than the card gives.
  const light = (step: { window: boolean; shadows: boolean }) => {
    const lamps = `${step.window} ${step.shadows && feel.placeShadows}`
    if (lamps === lit) return
    lit = lamps
    scene.traverse((o) => {
      if (o instanceof THREE.RectAreaLight) o.visible = step.window
      // The light from everywhere makes up what the windows gave.
      if (o instanceof THREE.HemisphereLight) o.intensity = (o.userData.base ??= o.intensity) * (step.window ? 1 : 1.5)
      if (o instanceof THREE.Light && !(o instanceof THREE.RectAreaLight) && (o.castShadow || o.userData.shadow)) {
        o.userData.shadow = true
        o.castShadow = step.shadows && feel.placeShadows
      }
    })
  }
  const apply = () => {
    const step = thrifty() ? { ...steps[at], ...least } : steps[at], ratio = Math.min(window.devicePixelRatio, step.sharp), key = `${at} ${ratio} ${feel.placeShadows}`
    if (key === applied) return
    applied = key
    inUse.name = step.name
    if (renderer.getPixelRatio() !== ratio) {
      renderer.setPixelRatio(ratio)
      renderer.setSize(Math.max(1, host.clientWidth), Math.max(1, host.clientHeight), false)
    }
    light(step)
    renderer.shadowMap.needsUpdate = true
    total = count = bad = 0
    // The frames after a change pay for building the new shaders.
    settling = 1
  }
  return {
    /** How much is drawn after the room itself, at the step in use. */
    finish: () => (thrifty() ? least : steps[at]).finish,
    /** True on the first visit on automatic, when nothing is known about the machine yet. */
    unmeasured: () => !weak && feel.nightQuality === 'auto' && remembered() === undefined,
    measured: (ms: number) => {
      // A separate graphics card draws High whatever else was busy while it was timed.
      const card = startingLevel(chipOf(renderer)) === 'high'
      own = at = card ? 0 : fitting(ms)
      localStorage.setItem(kept, String(own))
    },
    /** Called every frame with the milliseconds since the last. */
    frame: (gap: number) => {
      at = feel.nightQuality === 'auto' ? own : chosen[feel.nightQuality]
      apply()
      // A hidden tab's long gaps say nothing about the machine.
      if (document.hidden || gap > 1000) return
      if (settling > 0) { settling -= gap / 1000; return }
      total += gap
      count++
      if (total < 2000 || count < 5) return
      const average = total / count
      total = count = 0
      if (average > slow) inUse.slowAt = performance.now()
      // One bad stretch is a stutter; two in a row is the machine.
      bad = average > slow ? bad + 1 : 0
      if (bad >= 2 && at < steps.length - 1) inUse.slow = true
    },
  }
}
