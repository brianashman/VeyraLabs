/**
 * Rain and the weather that comes with it, the same wherever it rains: the night office's sound of it, lightning now and
 * then, and thunder a moment after. Kept quiet and rare. It is heard through whatever channel the place gives it, so
 * the sound settings hold for it.
 */

/** Noise through a lowpass: muffled in the middle of a room, clearer and louder beside a window. */
export function rainBed(ctx: AudioContext, noise: AudioBuffer, out: AudioNode) {
  const player = new AudioBufferSourceNode(ctx, { buffer: noise, loop: true })
  const filter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 800 })
  const gain = new GainNode(ctx, { gain: 0 })
  player.connect(filter).connect(gain).connect(out)
  player.start(0, Math.random() * noise.duration)
  /** `amount` is how hard it rains, `near` the distance to the closest window in metres. */
  return (amount: number, near: number) => {
    const close = Math.max(0, 1 - near / 5)
    gain.gain.setTargetAtTime(amount * (0.05 + close * 0.16), ctx.currentTime, 0.2)
    filter.frequency.setTargetAtTime(600 + close * 3000, ctx.currentTime, 0.2)
  }
}

/** A far rumble, one to three and a half seconds after it is asked for. */
export function thunder(ctx: AudioContext, noise: AudioBuffer, out: AudioNode) {
  const start = ctx.currentTime + 1 + Math.random() * 2.5, end = start + 3.5
  const player = new AudioBufferSourceNode(ctx, { buffer: noise, loop: true })
  const filter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 180 })
  filter.frequency.setValueAtTime(180, start)
  filter.frequency.linearRampToValueAtTime(60, end)
  const gain = new GainNode(ctx, { gain: 0 })
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(0.55, start + 0.3)
  gain.gain.exponentialRampToValueAtTime(0.0001, end)
  player.connect(filter).connect(gain).connect(out)
  player.start(start)
  player.stop(end)
  player.onended = () => gain.disconnect()
}

/** Seconds to the next lightning: seldom, and a little less so in a storm. `part` is from 0 to 1. */
export const untilStrike = (storm: boolean, part: number) => (storm ? 20 + part * 30 : 60 + part * 90)

/** How bright the sky is, so many seconds after a strike: a flash and a weaker one after it. */
export const flashAt = (since: number) =>
  since < 0 || since > 3 ? 0 : 0.7 * (Math.exp(-since * 7) + (since > 0.22 ? 0.7 * Math.exp(-(since - 0.22) * 5) : 0))

let struck = -Infinity
/** Lightning now, for the windows of the place being visited. */
export const strike = () => { struck = performance.now() }

/** What a window shows of it: nothing for somebody who has asked for less movement. */
export const windowFlash = () =>
  document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : flashAt((performance.now() - struck) / 1000)
