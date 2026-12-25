/**
 * The frame rate, small in the lower left corner of a 3D place, when "Show the frame rate" is on; F3 switches it.
 * Beside the frames a second are the slowest frame of the last second and how far apart the quickest and the slowest
 * were, since it is the odd long frame, more than the rate, that is felt. In a test copy a button, or F8, records a stretch of play.
 */
import type * as THREE from 'three'
import { copy } from '../lib/copy'
import { choose, feel, takeMouse } from './feel'
import { recorder } from './record'

export function rateMeter(host: HTMLElement, renderer: THREE.WebGLRenderer, quality: () => string) {
  const canvas = renderer.domElement
  const box = document.createElement('div')
  box.setAttribute('aria-hidden', 'true')
  box.style.cssText = 'position:absolute;left:4px;bottom:58px;z-index:5;pointer-events:none;white-space:pre;font:11px/1.35 ui-monospace,monospace;color:#e8ecf2;background:rgb(0 0 0 / 0.6);padding:3px 6px;border-radius:3px'
  box.hidden = true
  host.append(box)
  /** A test copy's recording button, and across the top what the recording is doing, so neither can be missed. */
  const button = document.createElement('button'), sign = document.createElement('div')
  button.type = 'button'
  // Hidden by index.css while a computer covers the view; F8 still records.
  button.dataset.record = ''
  button.textContent = 'Record 20 seconds'
  button.title = 'Press Esc to free the mouse, click this, then play. F8 does the same.'
  button.style.cssText = 'position:absolute;left:4px;bottom:150px;z-index:30;cursor:pointer;font:600 12px/1.4 system-ui,sans-serif;color:#fff;background:#a3282c;border:1px solid #fff6;border-radius:4px;padding:5px 10px'
  sign.setAttribute('role', 'status')
  sign.style.cssText = 'position:absolute;left:50%;top:10px;transform:translateX(-50%);z-index:30;pointer-events:none;max-width:90%;font:600 15px/1.4 system-ui,sans-serif;color:#fff;background:#a3282c;border-radius:4px;padding:6px 14px'
  sign.hidden = true
  /** What the recorder has to say, shown until then. */
  let note = '', noteUntil = 0
  const record = copy ? recorder(renderer, quality, (text) => { note = text; noteUntil = performance.now() + 15000 }) : undefined
  const start = () => {
    record!.start()
    sign.textContent = note
    sign.hidden = false
  }
  if (record) {
    host.append(button, sign)
    button.addEventListener('click', () => {
      button.blur()
      // Straight back into the view; refused for a moment just after Esc, and then a click in the view does it.
      if (!document.pointerLockElement) void takeMouse(canvas).catch(() => {})
      start()
    })
  }
  const key = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    if (e.key === 'F8' && record) { e.preventDefault(); if (!e.repeat) start(); return }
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
      if (record) {
        const left = record.left(now), text = left ? `● Recording, ${left} s left. Keep playing.` : now < noteUntil ? note : ''
        if (sign.textContent !== text) sign.textContent = text
        sign.hidden = !text
        button.disabled = !!left
      }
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
      box.remove()
      button.remove()
      sign.remove()
    },
  }
}
