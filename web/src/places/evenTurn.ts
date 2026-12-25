/**
 * A mouse reports its movement at its own pace, not the screen's. At about 130 reports a second on a 165 Hz screen
 * one frame in five gets none, so a steady turn stops and jumps, which looks like a blur. Here each report is paid
 * out over the time it covers: every frame turns as far as its share of time. Nothing is lost or added, a flick
 * arrives whole, and a turn ends at most 14 ms after the mouse does. A wireless mouse's reports also arrive
 * unevenly, so each is paid from where the steady beat puts it, within a few milliseconds of when it came.
 * A mouse that reports faster than the screen draws is hardly held back at all.
 */
/** The longest time one report is spread over, and the gap after which the mouse counts as having been still. */
const longest = 10, still = 40
/** How far before and after its arrival the beat may put a report. */
const early = 3, late = 4

export function evenTurn(apply: (x: number, y: number) => void) {
  let waiting: { at: number; x: number; y: number; paid: number }[] = []
  let before = -Infinity, every = 0, begun = 0
  return {
    /** A report: how far, and when the mouse made it. */
    add(x: number, y: number, at: number) {
      const gap = at - before
      before = at
      if (gap > 0 && gap < still) every = Math.min(longest, every ? every + (gap - every) * 0.1 : gap)
      begun = gap < still ? Math.min(at + late, Math.max(at - early, begun + every)) : at
      waiting.push({ at: begun, x, y, paid: 0 })
    },
    /** Called before each frame is drawn, with the frame's time. */
    frame(now: number) {
      if (!waiting.length) return
      let x = 0, y = 0
      for (const report of waiting) {
        const share = every ? Math.max(report.paid, Math.min(1, (now - report.at) / every)) : 1
        x += report.x * (share - report.paid)
        y += report.y * (share - report.paid)
        report.paid = share
      }
      waiting = waiting.filter((report) => report.paid < 1)
      if (x || y) apply(x, y)
    },
    clear() { waiting = [] },
  }
}

/**
 * Some browsers, and virtual machines above all, now and then report one huge jump that no hand made. A quick flick of a
 * fine mouse is a few hundred in one event, so this is never reached by one.
 */
export const wild = (e: { movementX: number; movementY: number }) => Math.abs(e.movementX) >= 1000 || Math.abs(e.movementY) >= 1000

/** A pointer event's reports, each with its own time; the event as a whole where the browser's parts do not add up. */
export function reports(e: PointerEvent, add: (x: number, y: number, at: number) => void) {
  const parts = e.getCoalescedEvents?.() ?? []
  const whole = parts.length > 1 && Math.abs(parts.reduce((sum, p) => sum + p.movementX, 0) - e.movementX) <= 1
    && Math.abs(parts.reduce((sum, p) => sum + p.movementY, 0) - e.movementY) <= 1
  if (whole) for (const p of parts) add(p.movementX, p.movementY, p.timeStamp)
  else add(e.movementX, e.movementY, e.timeStamp)
}
