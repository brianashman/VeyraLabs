/** The ride between the night office and the basement under it: a short fade with the lift's chime and hum. */
import { levels } from './sound'

let riding = false

/** `arrive` changes the page, while the screen is dark. */
export function ride(arrive: () => void) {
  if (riding) return
  riding = true
  sound()
  // On the body, so that it stays while one page is taken down and the next put up.
  const dark = document.body.appendChild(document.createElement('div'))
  dark.setAttribute('aria-hidden', 'true')
  dark.style.cssText = 'position:fixed;inset:0;z-index:1000;background:#05070b;pointer-events:none;opacity:0;transition:opacity 350ms ease'
  requestAnimationFrame(() => requestAnimationFrame(() => (dark.style.opacity = '1')))
  setTimeout(() => {
    arrive()
    setTimeout(() => {
      dark.style.opacity = '0'
      setTimeout(() => { dark.remove(); riding = false }, 400)
    }, 500)
  }, 380)
}

/** Its own, because neither place's sound outlasts the page. */
function sound() {
  const { muted, effects } = levels()
  if (muted || !effects) return
  const ctx = new AudioContext()
  const out = new GainNode(ctx, { gain: effects * effects * 2 })
  out.connect(ctx.destination)
  const play = (source: AudioScheduledSourceNode, through: AudioNode, level: number, after: number, length: number) => {
    const start = ctx.currentTime + after
    const gain = new GainNode(ctx, { gain: 0 })
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(level, start + length * 0.15)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length)
    through.connect(gain).connect(out)
    source.start(start)
    source.stop(start + length)
  }
  const chime = new OscillatorNode(ctx, { frequency: 880 })
  play(chime, chime, 0.12, 0, 0.6)
  const noise = new AudioBuffer({ length: ctx.sampleRate * 2, sampleRate: ctx.sampleRate })
  noise.getChannelData(0).forEach((_, i, all) => { all[i] = Math.random() * 2 - 1 })
  const hum = new AudioBufferSourceNode(ctx, { buffer: noise })
  play(hum, hum.connect(new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 260, Q: 0.8 })), 0.2, 0.2, 1.4)
  setTimeout(() => void ctx.close(), 2000)
}
