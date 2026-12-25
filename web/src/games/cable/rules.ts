/** Cable Run: lay a cable from port to port without crossing it or hitting the wall. The rules only. */
export const WIDTH = 17
export const HEIGHT = 13

export type Way = 'up' | 'down' | 'left' | 'right'
export type Spot = { x: number; y: number }
export type Run = {
  /** The cable, from the plug back to its far end. */
  cable: Spot[]
  /** Where the far end was before the last step, so that it can be drawn on its way. */
  tail: Spot
  way: Way
  /** Turns asked for and not yet taken. */
  turns: Way[]
  port: Spot
  score: number
  over: boolean
}

const step: Record<Way, Spot> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } }
const back: Record<Way, Way> = { up: 'down', down: 'up', left: 'right', right: 'left' }
const same = (a: Spot, b: Spot) => a.x === b.x && a.y === b.y

function freePort(cable: Spot[], random: () => number): Spot {
  const free: Spot[] = []
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) if (!cable.some((c) => same(c, { x, y }))) free.push({ x, y })
  return free[Math.floor(random() * free.length)] ?? { x: -1, y: -1 }
}

export function start(random: () => number = Math.random): Run {
  const cable = [{ x: 4, y: 6 }, { x: 3, y: 6 }, { x: 2, y: 6 }]
  return { cable, tail: cable[2], way: 'right', turns: [], port: freePort(cable, random), score: 0, over: false }
}

/** Asks for a turn. Two can wait, so that a quick corner is not lost between steps. Turning back is not possible. */
export function turn(run: Run, way: Way): Run {
  const last = run.turns.at(-1) ?? run.way
  if (run.over || way === last || way === back[last] || run.turns.length > 1) return run
  return { ...run, turns: [...run.turns, way] }
}

/** The turn that heads towards a spot: across the way the cable is going. */
export function toward(run: Run, to: Spot): Way | undefined {
  const head = run.cable[0], way = run.turns.at(-1) ?? run.way
  if (way === 'left' || way === 'right') return to.y < head.y ? 'up' : to.y > head.y ? 'down' : undefined
  return to.x < head.x ? 'left' : to.x > head.x ? 'right' : undefined
}

export function advance(run: Run, random: () => number = Math.random): Run {
  if (run.over) return run
  const way = run.turns[0] ?? run.way, turns = run.turns.slice(1)
  const head = { x: run.cable[0].x + step[way].x, y: run.cable[0].y + step[way].y }
  const plugged = same(head, run.port)
  // The far end moves out of the way in the same step, unless the cable is growing.
  const body = plugged ? run.cable : run.cable.slice(0, -1)
  if (head.x < 0 || head.y < 0 || head.x >= WIDTH || head.y >= HEIGHT || body.some((c) => same(c, head))) return { ...run, way, turns: [], over: true }
  const cable = [head, ...body]
  return {
    cable, way, turns, tail: run.cable.at(-1)!, over: cable.length === WIDTH * HEIGHT,
    port: plugged ? freePort(cable, random) : run.port,
    score: run.score + (plugged ? 1 : 0),
  }
}

/** Milliseconds between steps. It gets quicker as ports are filled, down to a limit. */
export const pace = (score: number) => Math.max(75, 160 - score * 4)
