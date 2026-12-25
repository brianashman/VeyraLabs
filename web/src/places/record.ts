/**
 * A test copy only: a small mark, the Esc menu or F8 records twenty seconds of play as it is felt on this screen. Every frame's length, the mouse
 * movement that came in for it (how many reports, how far, the largest one), and what else happened around the long ones, saved in the copy's data folder.
 */
import type * as THREE from 'three'
import { pause, raw, takeMouse } from './feel'

const seconds = 20
/** What the Esc menu sends to start a recording. */
export const recordAsked = 'veyralabs:record'
/** A frame longer than this is a hitch. */
const hitch = 25

type Frame = [at: number, gap: number, moved: number, reports: number, biggest: number]

function recorder(renderer: THREE.WebGLRenderer, quality: () => string, say: (text: string) => void) {
  let frames: Frame[] | undefined, from = 0, last = 0, moved = 0, reports = 0, biggest = 0
  let events: { at: number; what: string }[] = [], was = ''
  let tasks: PerformanceObserver | undefined
  /** What a long frame may have been waiting for: each is noted when it changes. */
  const state = () => {
    const { programs, memory } = renderer.info, canvas = renderer.domElement
    return `${pause.held ? 'menu open, drawn ten times a second, ' : ''}quality ${quality()}, drawn ${canvas.width}x${canvas.height}, shaders ${programs?.length ?? 0}, textures ${memory.textures}, shapes ${memory.geometries}, shadows ${renderer.shadowMap.needsUpdate ? 'redrawn' : 'kept'}`
  }
  const heap = () => (performance as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0
  let used = 0
  // The browser hands a frame's reports over together; each is counted.
  const mouse = (e: PointerEvent) => {
    const all = e.getCoalescedEvents?.() ?? []
    for (const one of all.length ? all : [e]) {
      const far = Math.abs(one.movementX) + Math.abs(one.movementY)
      moved += far
      biggest = Math.max(biggest, far)
      reports++
    }
  }
  const end = () => {
    window.removeEventListener('pointermove', mouse)
    tasks?.disconnect()
    frames = undefined
  }
  const save = async (all: Frame[]) => {
    const gaps = all.map((f) => f[1]).sort((a, b) => a - b)
    const part = (p: number) => gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * p))] ?? 0
    const report = {
      when: new Date().toISOString(), place: location.pathname,
      browser: navigator.userAgent, screen: [screen.width, screen.height, window.devicePixelRatio],
      // Frames follow the screen, so the quickest common gap tells its refresh rate.
      refreshAbout: Math.round(1000 / (part(0.1) || 1000)),
      median: part(0.5), worstHundredth: part(0.99), worst: gaps.at(-1), hitches: gaps.filter((g) => g > hitch).length,
      rawMouse: !raw.refused,
      events, columns: ['ms from start', 'ms since the frame before', 'mouse movement', 'mouse reports', 'largest report'], frames: all,
    }
    const reply = await fetch('/api/recording', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(report) }).catch(() => undefined)
    say(reply?.ok ? `Saved ${await reply.text()}` : 'The recording could not be saved')
  }
  return {
    on: () => !!frames,
    start: () => {
      if (frames) return
      frames = []
      events = []
      was = ''
      from = last = performance.now()
      used = heap()
      moved = reports = biggest = 0
      window.addEventListener('pointermove', mouse)
      if (PerformanceObserver.supportedEntryTypes.includes('longtask')) {
        tasks = new PerformanceObserver((list) => { for (const e of list.getEntries()) events.push({ at: Math.round(e.startTime - from), what: `the page was busy for ${Math.round(e.duration)} ms` }) })
        tasks.observe({ type: 'longtask' })
      }
      say(`● Recording, ${seconds} s. Keep playing.`)
    },
    frame: (now: number) => {
      if (!frames) return
      const gap = now - last, at = Math.round(now - from), is = state(), memory = heap()
      last = now
      frames.push([at, Math.round(gap * 10) / 10, Math.round(moved), reports, Math.round(biggest)])
      moved = reports = biggest = 0
      if (is !== was) events.push({ at, what: is })
      // A sudden fall in memory in use is the browser clearing up.
      if (used - memory > 2_000_000) events.push({ at, what: `memory cleared, ${Math.round((used - memory) / 1e6)} MB` })
      was = is
      used = memory
      if (now - from < seconds * 1000) return
      const all = frames
      end()
      void save(all)
    },
    /** Whole seconds still to record; nothing when not recording. */
    left: (now: number) => frames ? Math.max(1, Math.ceil(seconds - (now - from) / 1000)) : 0,
    dispose: end,
  }
}

/** The mark beside the frame rate, and across the top what the recording is doing. Neither has a z-index: the rest of the page lies over them. */
export function recordMark(corner: HTMLElement, host: HTMLElement, renderer: THREE.WebGLRenderer, quality: () => string) {
  const button = document.createElement('button'), sign = document.createElement('div')
  button.type = 'button'
  button.textContent = '● rec'
  button.ariaLabel = 'Record 20 seconds'
  button.title = 'Record 20 seconds. Press Esc to free the mouse and click this, or press F8.'
  // Hidden by index.css while a computer covers the view; F8 still records.
  button.dataset.record = ''
  button.style.cssText = 'pointer-events:auto;cursor:pointer;font:11px/1.35 ui-monospace,monospace;color:#ff9a9d;background:rgb(0 0 0 / 0.6);border:0;border-radius:3px;padding:3px 6px'
  sign.setAttribute('role', 'status')
  sign.style.cssText = 'position:absolute;left:50%;top:10px;transform:translateX(-50%);pointer-events:none;max-width:90%;font:600 15px/1.4 system-ui,sans-serif;color:#fff;background:#a3282c;border-radius:4px;padding:6px 14px'
  sign.hidden = true
  /** What the recorder has to say, shown until then. */
  let note = '', noteUntil = 0
  const tape = recorder(renderer, quality, (text) => { note = text; noteUntil = performance.now() + 15000 })
  const start = () => {
    tape.start()
    sign.textContent = note
    sign.hidden = false
  }
  corner.append(button)
  host.append(sign)
  button.addEventListener('click', () => {
    button.blur()
    // Straight back into the view; refused for a moment just after Esc, and then a click in the view does it.
    if (!document.pointerLockElement) void takeMouse(renderer.domElement).catch(() => {})
    start()
  })
  window.addEventListener(recordAsked, start)
  return {
    start,
    frame: (now: number) => {
      tape.frame(now)
      const left = tape.left(now), text = left ? `● Recording, ${left} s left. Keep playing.` : now < noteUntil ? note : ''
      if (sign.textContent !== text) sign.textContent = text
      sign.hidden = !text
      button.disabled = !!left
    },
    dispose: () => {
      window.removeEventListener(recordAsked, start)
      tape.dispose()
      button.remove()
      sign.remove()
    },
  }
}
