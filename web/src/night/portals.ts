/**
 * Which rooms can be seen from where someone stands, looking through open doorways and glass. The plan is flat: x and
 * z in metres. Nothing here needs the drawing library, so it can be checked on its own (bench/portals.mjs).
 */
export type Cell = { id: string; minX: number; maxX: number; minZ: number; maxZ: number }

/** An opening between two rooms: a doorway, or a pane of glass. */
export type Door = { a: string; b: string; from: [number, number]; to: [number, number] }

type Point = [number, number]

/** What is in view, as the edges of a wedge from the eye, narrower than half a turn. */
export type Wedge = { left: Point; right: Point }

/** Positive when b is anticlockwise of a, seen with x to the right and z up. */
const cross = (a: Point, b: Point) => a[0] * b[1] - a[1] * b[0]

/** The part of the segment on the inner side of a line through the eye, or nothing. */
function clip(from: Point, to: Point, side: (p: Point) => number): [Point, Point] | undefined {
  const a = side(from), b = side(to)
  if (a < 0 && b < 0) return
  if (a >= 0 && b >= 0) return [from, to]
  const k = a / (a - b)
  const cut: Point = [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k]
  return a >= 0 ? [from, cut] : [cut, to]
}

/** The wedge through an opening, no wider than the one it is looked at through. Nothing if it cannot be seen. */
function through(eye: Point, door: Door, wedge: Wedge | null): Wedge | null | undefined {
  let from: Point = [door.from[0] - eye[0], door.from[1] - eye[1]]
  let to: Point = [door.to[0] - eye[0], door.to[1] - eye[1]]
  // Standing in the doorway, both sides of it are in sight.
  const length = Math.hypot(to[0] - from[0], to[1] - from[1])
  const away = Math.abs(cross(from, to)) / Math.max(length, 1e-6)
  const along = -(from[0] * (to[0] - from[0]) + from[1] * (to[1] - from[1])) / Math.max(length * length, 1e-6)
  if (away < 0.35 && along > -0.2 && along < 1.2) return wedge
  if (wedge) {
    const part = clip(from, to, (p) => cross(wedge.right, p))
    const kept = part && clip(part[0], part[1], (p) => cross(p, wedge.left))
    if (!kept) return
    ;[from, to] = kept
  }
  const turn = cross(from, to)
  if (Math.abs(turn) < 1e-9) return
  return turn > 0 ? { right: from, left: to } : { right: to, left: from }
}

/**
 * The ids of the rooms in sight. `wedge` is null when everything round the eye may be in view, such as looking
 * straight down. Outside every room, all of them are returned.
 */
export function visibleCells(cells: Cell[], doors: Door[], eye: Point, wedge: Wedge | null, seen = new Set<string>()) {
  seen.clear()
  const start = cells.filter((c) => eye[0] >= c.minX && eye[0] <= c.maxX && eye[1] >= c.minZ && eye[1] <= c.maxZ)
  if (!start.length) {
    for (const c of cells) seen.add(c.id)
    return seen
  }
  const path = new Set<string>()
  const visit = (id: string, view: Wedge | null) => {
    seen.add(id)
    path.add(id)
    for (const door of doors) {
      const next = door.a === id ? door.b : door.b === id ? door.a : undefined
      if (next === undefined || path.has(next)) continue
      const narrowed = through(eye, door, view)
      if (narrowed !== undefined) visit(next, narrowed)
    }
    path.delete(id)
  }
  for (const c of start) visit(c.id, wedge)
  return seen
}
