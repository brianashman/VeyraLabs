/**
 * The puzzle behind Patch Panel: turn each square until every one is wired to the server. A square's cable is a set of
 * sides. The answer is drawn first, as a tree that reaches every square, and then each square is turned at random.
 */
export const UP = 1, RIGHT = 2, DOWN = 4, LEFT = 8

/** A quarter turn clockwise. */
export const turn = (cable: number) => ((cable << 1) | (cable >> 3)) & 15

const steps = [[UP, DOWN, 0, -1], [RIGHT, LEFT, 1, 0], [DOWN, UP, 0, 1], [LEFT, RIGHT, -1, 0]] as const

/** The squares next to this one, with the side that faces them and the side that faces back. */
function* around(at: number, wide: number) {
  const x = at % wide, y = Math.floor(at / wide)
  for (const [out, back, dx, dy] of steps)
    if (x + dx >= 0 && x + dx < wide && y + dy >= 0 && y + dy < wide) yield [at + dx + dy * wide, out, back] as const
}

export const serverAt = (wide: number) => Math.floor(wide / 2) * wide + Math.floor(wide / 2)

export function puzzle(wide: number, random = Math.random): number[] {
  const cables = new Array<number>(wide * wide).fill(0)
  const path = [serverAt(wide)]
  while (path.length) {
    const at = path.at(-1)!
    const free = [...around(at, wide)].filter(([next]) => !cables[next] && next !== serverAt(wide))
    if (!free.length) { path.pop(); continue }
    const [next, out, back] = free[Math.floor(random() * free.length)]
    cables[at] |= out
    cables[next] |= back
    path.push(next)
  }
  const turned = cables.map((cable) => {
    for (let n = Math.floor(random() * 4); n > 0; n--) cable = turn(cable)
    return cable
  })
  // A puzzle that starts solved is no puzzle.
  return wired(turned, wide).size === turned.length ? puzzle(wide, random) : turned
}

/** The squares the server reaches: two squares join only where both have a cable on the shared side. */
export function wired(cables: number[], wide: number): Set<number> {
  const found = new Set([serverAt(wide)])
  const waiting = [serverAt(wide)]
  while (waiting.length) {
    const at = waiting.pop()!
    for (const [next, out, back] of around(at, wide))
      if (!found.has(next) && cables[at] & out && cables[next] & back) { found.add(next); waiting.push(next) }
  }
  return found
}
