/**
 * How much the 3D office draws. It starts where the graphics chip suggests and stays there until the player changes it; the budget every room
 * has to stay inside is in docs/agents/office.md.
 */
export const levels = {
  /** Contact shadows, bloom and every lamp. */
  high: { ratio: 1.5, occlusion: true, post: true, tier: 2 },
  /** No contact shadows or small lamps, one pixel for each pixel. */
  medium: { ratio: 1, occlusion: false, post: true, tier: 1 },
  /** The lights that carry a meaning and little else, drawn smaller and scaled up, with no finishing passes. */
  low: { ratio: 0.7, occlusion: false, post: false, tier: 0 },
}
export type Level = keyof typeof levels
export type Quality = 'auto' | Level

/** Drawn by the processor, with no card at all. */
export const softwareOnly = (chip: string) => /swiftshader|llvmpipe|softpipe|software|basic render/i.test(chip)
/** Software, or the stand-in card of a virtual machine: either way the places will be slow. */
export const noCard = (chip: string) => softwareOnly(chip) || /svga3d|virgl|virtualbox/i.test(chip)

/**
 * Where to start before any frame has been timed, from the name the browser gives the graphics chip. Only a separate
 * graphics card starts high: built-in graphics, and anything not recognised, starts at medium.
 */
export function startingLevel(chip: string): Level {
  if (noCard(chip)) return 'low'
  // AMD names some built-in chips after its cards, such as "RX Vega 10 Graphics".
  if (/vega \d+ graphics|radeon.*\b\d{3}m\b/i.test(chip)) return 'medium'
  return /nvidia|geforce|quadro|radeon(\(tm\))? (rx|pro)\b|arc(\(tm\))? [ab]\d{3}/i.test(chip) ? 'high' : 'medium'
}
/** Milliseconds a frame: slower than about 40 a second steps down; slower than 30 at the lowest is too slow. */
const slow = 25, tooSlow = 34

/** Sets the level asked for, and watches frame times to say when it is too much. It never changes the level itself. */
export function governor(change: (level: Level) => void, struggle: () => void, slowly: () => void = () => {}) {
  let level: Level = 'high', total = 0, count = 0, settling = 2, bad = 0
  const set = (next: Level) => {
    level = next
    total = count = bad = 0
    // The frames after a change pay for building the new shaders.
    settling = 1
    change(next)
  }
  return {
    /** `own` is what suits this computer, for automatic. */
    choose: (quality: Quality, own: Level = 'high') => set(quality === 'auto' ? own : quality),
    /** One frame's time in seconds. */
    frame: (seconds: number) => {
      // The timer drops time spent hidden, so a long frame really was that slow. One may not count for more than a second.
      seconds = Math.min(seconds, 1)
      if (settling > 0) { settling -= seconds; return }
      total += seconds * 1000
      count++
      if (total < 2000 || count < 3) return
      const average = total / count
      total = count = 0
      // One bad stretch is a stutter; two in a row is the machine.
      bad = average > slow ? bad + 1 : 0
      if (level !== 'low' && bad >= 2) slowly()
      else if (level === 'low' && average > tooSlow) struggle()
    },
  }
}
