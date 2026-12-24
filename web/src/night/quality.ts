/**
 * How much the 3D office draws. It starts where the graphics chip suggests and steps down by itself while frames are slow; the budget every room
 * has to stay inside is in docs/agents/office.md.
 */
export const levels = {
  /** Contact shadows, bloom and every lamp. */
  high: { ratio: 2, occlusion: true, post: true, tier: 2, shadows: 2 },
  /** Keep resolution; drop contact shadows and one shadow-casting lamp first. */
  medium: { ratio: 2, occlusion: false, post: true, tier: 1, shadows: 1 },
  /** Drop the finishing passes and remaining shadows before reducing resolution. */
  low: { ratio: 1.5, occlusion: false, post: false, tier: 0, shadows: 0 },
}
export type Level = keyof typeof levels
export type Quality = 'auto' | Level

const order: Level[] = ['high', 'medium', 'low']

/**
 * Where to start before any frame has been timed, from the name the browser gives the graphics chip. Only a separate
 * graphics card starts high: built-in graphics, and anything not recognised, starts at medium.
 */
export function startingLevel(chip: string): Level {
  if (/swiftshader|llvmpipe|software|basic render/i.test(chip)) return 'low'
  // AMD names some built-in chips after its cards, such as "RX Vega 10 Graphics".
  if (/vega \d+ graphics|radeon.*\b\d{3}m\b/i.test(chip)) return 'medium'
  return /nvidia|geforce|quadro|radeon(\(tm\))? (rx|pro)\b|arc(\(tm\))? [ab]\d{3}/i.test(chip) ? 'high' : 'medium'
}
/** Milliseconds a frame: slower than about 40 a second steps down; slower than 30 at the lowest is too slow. */
const slow = 25, tooSlow = 34

/** Watches frame times and says when to step down, or that even the lowest level is not enough. */
export function governor(change: (level: Level) => void, struggle: () => void) {
  let level: Level = 'high', auto = true, total = 0, count = 0, settling = 2, cool = 0
  const set = (next: Level) => {
    level = next
    total = count = cool = 0
    // The frames after a change pay for building the new shaders.
    settling = 1
    change(next)
  }
  return {
    choose: (quality: Quality, remembered: Level = 'high') => {
      auto = quality === 'auto'
      set(quality === 'auto' ? remembered : quality)
    },
    /** One frame's time in seconds. */
    frame: (seconds: number) => {
      // The timer drops time spent hidden, so a long frame really was that slow. One may not count for more than a second.
      seconds = Math.min(seconds, 1)
      if (settling > 0) { settling -= seconds; return }
      total += seconds * 1000
      count++
      if (total < 2000 || count < 3) return
      const elapsed = total
      const average = elapsed / count
      total = count = 0
      if (!auto) return
      if (average > slow && level !== 'low') set(order[order.indexOf(level) + 1])
      else if (level === 'low' && average > tooSlow) struggle()
      else if (average < 16 && level !== 'high') {
        cool += elapsed
        if (cool >= 10000) set(order[order.indexOf(level) - 1])
      } else cool = 0
    },
  }
}
