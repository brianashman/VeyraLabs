/**
 * How much a 3D place draws. On automatic it gives up the window light, then shadows, and only then sharpness, when
 * frames stay slow; and takes each back once frames are quick again, so a busy graphics card does not leave the
 * picture poor for good. A setting chosen by hand is left as chosen.
 */
import * as THREE from 'three'
import { feel } from './feel'
import { thrifty } from './thrifty'
import { inUse } from './inUse'
import { warmShaders } from './warm'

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
/** On automatic, how often a visit may give something up, so that the picture does not keep changing. */
const atMost = 2

/** Slower than about 45 frames a second is slow; 55 or better has room to spare. */
const slow = 22, quick = 18.2

/** The step this machine settled on, so that the next visit starts there. */
const kept = 'veyralabs.places.level'
const remembered = () => {
  const at = Number(localStorage.getItem(kept) ?? NaN)
  return Number.isInteger(at) && at >= 0 && at < steps.length ? at : undefined
}
const remember = (at: number) => localStorage.setItem(kept, String(at))

/** The step to begin at, from the milliseconds one frame on High took the graphics chip. */
const fitting = (ms: number) => ms > 45 ? 4 : ms > 28 ? 3 : ms > 19 ? 2 : 0

export function keepDrawing(renderer: THREE.WebGLRenderer, scene: THREE.Scene, host: HTMLElement, camera: THREE.Camera) {
  let at: number = remembered() ?? 0, total = 0, count = 0, settling = 2, bad = 0, good = 0, need = 3, since = 100, applied = '', downs = 0, changing = false, lit = 'true true'
  inUse.lowered = false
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
  /** Builds the next step's shaders while the present one is still drawn, and only then changes to it, without a stop. */
  const change = (to: number) => {
    changing = true
    // Lit as it will be only while the shaders are asked for, which is over before this returns.
    light(steps[to])
    const built = warmShaders(renderer, scene, camera, steps[to].finish !== 'none')
    light(steps[at])
    void built.then(() => {
      changing = false
      inUse.lowered ||= to > at
      at = to
      remember(at)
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
    total = count = bad = good = 0
    // The frames after a change pay for building the new shaders.
    settling = 1
  }
  return {
    /** How much is drawn after the room itself, at the step in use. */
    finish: () => (thrifty() ? least : steps[at]).finish,
    /** True on the first visit on automatic, when nothing is known about the machine yet. */
    unmeasured: () => feel.nightQuality === 'auto' && remembered() === undefined,
    measured: (ms: number) => { at = fitting(ms); remember(at) },
    /** Called every frame with the milliseconds since the last. */
    frame: (gap: number) => {
      if (feel.nightQuality !== 'auto') at = chosen[feel.nightQuality]
      apply()
      // A hidden tab's long gaps say nothing about the machine.
      if (document.hidden || gap > 1000) return
      if (settling > 0) { settling -= gap / 1000; return }
      total += gap
      count++
      if (total < 2000 || count < 5) return
      const average = total / count
      total = count = 0
      since++
      if (average > slow) inUse.slowAt = performance.now()
      if (feel.nightQuality !== 'auto' || changing) return
      bad = average > slow ? bad + 1 : 0
      good = average < quick ? good + 1 : 0
      // One bad stretch is a stutter; two in a row is the machine.
      if (bad >= 2 && at < steps.length - 1 && downs < atMost) {
        // Stepping up did not hold, so wait longer before trying again.
        if (since < 6) need = Math.min(need * 2, 24)
        downs++
        bad = 0
        // Two goes have to reach the bottom from the top, and far too slow goes there at once.
        change(average > 45 ? steps.length - 1 : Math.min(at + 2, steps.length - 1))
      } else if (good >= need && at > 0 && downs < atMost) {
        good = 0
        change(at - 1)
        since = 0
      }
    },
  }
}
