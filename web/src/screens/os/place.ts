/** Where a new window opens: over as little of the others as there is room for. */
type Box = { x: number; y: number; w: number; h: number }

const shared = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))

export function place(wide: number, high: number, w: number, h: number, open: Box[]): { x: number; y: number } {
  const right = Math.max(8, wide - w - 8), bottom = Math.max(8, high - h - 8)
  // The usual corner first, then beside and below each window that is there, then the far edges.
  const across = [Math.min(120, right), ...open.map((o) => o.x + o.w + 8), ...open.map((o) => o.x - w - 8), right]
  const down = [Math.min(12, bottom), ...open.map((o) => o.y + o.h + 8), bottom]
  let best = { x: across[0], y: down[0] }, least = Infinity
  for (const y of down) {
    for (const x of across) {
      // The icons down the left are not free space while there is room past them.
      if (x < Math.min(110, right) || x > right || y > bottom) continue
      // A step's worth of difference in where it starts keeps one window from hiding another completely.
      const over = open.reduce((sum, o) => sum + shared({ x, y, w, h }, o) + (Math.abs(o.x - x) < 24 && Math.abs(o.y - y) < 24 ? w * h : 0), 0)
      if (over < least) { best = { x, y }; least = over }
    }
  }
  // Nowhere is clear of an exact stack, so step down from it.
  while (open.some((o) => Math.abs(o.x - best.x) < 24 && Math.abs(o.y - best.y) < 24) && best.x + 30 <= right && best.y + 28 <= bottom) best = { x: best.x + 30, y: best.y + 28 }
  return best
}
