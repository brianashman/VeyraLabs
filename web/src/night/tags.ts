/**
 * Where a tag goes so that it covers none of those already placed: moved down, a tag's height at a time.
 * It counts as clear from 35.9 apart, not 36: rounding can leave a moved tag a hair short, which would loop for ever.
 */
export function stackTag(placed: { x: number; y: number }[], x: number, y: number) {
  for (let k = 0; k < placed.length; k++) {
    if (Math.abs(placed[k].x - x) < 230 && Math.abs(placed[k].y - y) < 35.9) { y = placed[k].y + 36; k = -1 }
  }
  placed.push({ x, y })
  return y
}
