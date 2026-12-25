/**
 * The frame rate, small in the lower left corner of a 3D place, when "Show the frame rate" is on; F3 switches it.
 * Beside the frames a second are the slowest frame of the last second and how far apart the quickest and the slowest
 * were, since it is the odd long frame, more than the rate, that is felt. In a test copy a small mark beside it, or F8, records a stretch of play.
 */
import type * as THREE from 'three'
import { choose, feel } from './feel'
import { recordMark } from './record'

export function rateMeter(host: HTMLElement, renderer: THREE.WebGLRenderer, quality: () => string) {
  const canvas = renderer.domElement
  const box = document.createElement('div')
  box.setAttribute('aria-hidden', 'true')
  box.style.cssText = 'white-space:pre;font:11px/1.35 ui-monospace,monospace;color:#e8ecf2;background:rgb(0 0 0 / 0.6);padding:3px 6px;border-radius:3px'
  box.hidden = true
  // The corner has no z-index of its own, so menus, the phone, notices and screens all lie over it.
  const corner = document.createElement('div')
  corner.style.cssText = 'position:absolute;left:4px;bottom:58px;display:flex;align-items:flex-end;gap:4px;pointer-events:none'
  corner.append(box)
  host.append(corner)
  // Left out of a release altogether: the build replaces the name with nothing, and vite.config.ts checks that it did.
  const record = import.meta.env.VITE_COPY ? recordMark(corner, host, renderer, quality) : undefined
  const key = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    if (e.key === 'F8' && record) { e.preventDefault(); if (!e.repeat) record.start(); return }
    if (e.key !== 'F3') return
    e.preventDefault()
    if (!e.repeat) choose({ nightFps: !feel.nightFps })
  }
  window.addEventListener('keydown', key)
  let last = 0, since = 0, count = 0, quickest = Infinity, slowest = 0
  const forget = () => { count = slowest = 0; quickest = Infinity }
  return {
    /** Called for every picture drawn, with the time the browser gave the frame. */
    frame: (now: number) => {
      record?.frame(now)
      box.hidden = !feel.nightFps
      const gap = now - last
      last = now
      // Off, or back after a pause: start counting afresh.
      if (!feel.nightFps || gap > 1000) { since = now; forget(); return }
      count++
      quickest = Math.min(quickest, gap)
      slowest = Math.max(slowest, gap)
      if (now - since < 1000) return
      box.textContent = `${Math.round((1000 * count) / (now - since))} fps\nslowest ${slowest.toFixed(1)} ms\njitter ${(slowest - quickest).toFixed(1)} ms\n${quality()} · ${canvas.width}×${canvas.height}`
      since = now
      forget()
    },
    dispose: () => {
      window.removeEventListener('keydown', key)
      record?.dispose()
      corner.remove()
    },
  }
}
