/**
 * A test copy only: a button, or F8, records twenty seconds of play as it is felt on this screen. Every frame's length, the mouse
 * movement that came in for it (how many reports, how far, the largest one), and what else happened around the long ones, saved in the copy's data folder.
 */
import type * as THREE from 'three'
import { pause, raw } from './feel'

const seconds = 20
/** A frame longer than this is a hitch. */
const hitch = 25

type Frame = [at: number, gap: number, moved: number, reports: number, biggest: number]

export function recorder(renderer: THREE.WebGLRenderer, quality: () => string, say: (text: string) => void) {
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
