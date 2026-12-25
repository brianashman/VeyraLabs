/** Bad Sectors: scan every good sector of a disk without touching a bad one. The rules only, with no screen. */
export const LEVELS = {
  small: { name: 'Small', width: 9, height: 9, bad: 10 },
  medium: { name: 'Medium', width: 16, height: 16, bad: 40 },
  large: { name: 'Large', width: 30, height: 16, bad: 99 },
}
export type Level = keyof typeof LEVELS

export type Sector = {
  bad: boolean
  open: boolean
  flag: boolean
  /** How many bad sectors touch it. */
  near: number
  /** How far it is from the sector that was scanned, so that an area can open as a ripple. */
  step: number
}
export type Disk = {
  level: Level
  sectors: Sector[]
  state: 'new' | 'playing' | 'won' | 'lost'
  /** The bad sector that ended the game. */
  hit?: number
}

export const blank = (level: Level): Disk => ({
  level, state: 'new',
  sectors: Array.from({ length: LEVELS[level].width * LEVELS[level].height }, () => ({ bad: false, open: false, flag: false, near: 0, step: 0 })),
})

export function neighbours(level: Level, at: number) {
  const { width, height } = LEVELS[level], x = at % width, y = Math.floor(at / width), all: number[] = []
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if ((dx || dy) && x + dx >= 0 && x + dx < width && y + dy >= 0 && y + dy < height) all.push((y + dy) * width + x + dx)
    }
  }
  return all
}

/** Bad sectors are placed after the first scan, so that it and the sectors around it are always good. */
function lay(disk: Disk, first: number, random: () => number): Sector[] {
  const safe = new Set([first, ...neighbours(disk.level, first)])
  const free = disk.sectors.map((_, i) => i).filter((i) => !safe.has(i))
  const bad = new Set<number>()
  while (bad.size < LEVELS[disk.level].bad) bad.add(free.splice(Math.floor(random() * free.length), 1)[0])
  return disk.sectors.map((s, i) => ({ ...s, bad: bad.has(i), near: neighbours(disk.level, i).filter((n) => bad.has(n)).length }))
}

/**
 * Scans a sector. On a sector that is already open, whose number is matched by the flags around it, it scans all the
 * others around it instead.
 */
export function scan(disk: Disk, at: number, random: () => number = Math.random): Disk {
  if (disk.state === 'won' || disk.state === 'lost' || disk.sectors[at].flag) return disk
  const sectors = (disk.state === 'new' ? lay(disk, at, random) : disk.sectors).map((s) => ({ ...s }))
  let from = [at]
  if (sectors[at].open) {
    const around = neighbours(disk.level, at)
    if (!sectors[at].near || around.filter((n) => sectors[n].flag).length !== sectors[at].near) return disk
    from = around.filter((n) => !sectors[n].open && !sectors[n].flag)
    if (!from.length) return disk
  }
  const hit = from.find((i) => sectors[i].bad)
  if (hit !== undefined) return { ...disk, sectors, state: 'lost', hit }

  const queue = from.map((i) => [i, 0])
  for (const [i] of queue) sectors[i].open = true
  for (let next = 0; next < queue.length; next++) {
    const [i, step] = queue[next]
    sectors[i].step = step
    if (sectors[i].near) continue
    for (const n of neighbours(disk.level, i)) {
      if (sectors[n].open || sectors[n].flag) continue
      sectors[n].open = true
      queue.push([n, step + 1])
    }
  }
  const won = sectors.every((s) => s.open || s.bad)
  return { ...disk, sectors: won ? sectors.map((s) => (s.bad ? { ...s, flag: true } : s)) : sectors, state: won ? 'won' : 'playing' }
}

export function flag(disk: Disk, at: number): Disk {
  if (disk.state === 'won' || disk.state === 'lost' || disk.sectors[at].open) return disk
  return { ...disk, sectors: disk.sectors.map((s, i) => (i === at ? { ...s, flag: !s.flag } : s)) }
}

/** Bad sectors not yet marked. It goes below zero when there are too many flags. */
export const unmarked = (disk: Disk) => LEVELS[disk.level].bad - disk.sectors.filter((s) => s.flag).length
