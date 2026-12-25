/**
 * A place that goes on by itself. One site is the only truth; facts are read from it, never stored beside it; rules say
 * what somebody or something does when facts hold; and every change is written down with what caused it. No drawing and
 * no React here, so many seeds can be played in a test. See docs/world.md.
 */
import type { Site } from '../site/model'

export type Harm = 'setback' | 'incident' | 'failed'
export type Entry = {
  id: number
  /** Seconds since the job began. */
  at: number
  kind: 'you' | 'them' | 'people' | 'site'
  text: string
  /** The entries that made this possible. */
  cause: number[]
  /** A warning a careful person could have seen. */
  sign?: boolean
  harm?: Harm
  /** Who said it, when somebody did. */
  from?: string
  /** Whose conversation on the phone this belongs to, when it is the player's answer. */
  to?: string
  /** An answer to the player: it is read where it was asked, and is not news. */
  answer?: boolean
  /** The rule that did it. */
  rule?: string
}
export type World = {
  site: Site
  at: number
  seed: number
  /** Counts that rules read and effects raise. */
  tally: Record<string, number>
  record: Entry[]
  /** For each fact, the entry that last changed whether it holds. */
  changed: Record<string, number>
  holds: Record<string, boolean>
  /** When each armed rule will act. -1: the dice said not this time. */
  due: Record<string, number>
  fired: Record<string, number>
}

/** What an effect does: a new site, new counts, and what to write down. */
export type Change = { site?: Site; tally?: Record<string, number>; text?: string; kind?: Entry['kind']; from?: string; sign?: boolean; harm?: Harm }
export type Rule = {
  id: string
  /** Fact names that must all hold; '!name' means it must not. */
  when: string[]
  /** Seconds they must have held, drawn from this range. */
  after: [number, number]
  /** 1 when left out: how likely it acts at all, once the facts hold. */
  chance?: number
  /** Acts again, after a new wait, while the facts still hold. */
  again?: boolean
  /** At most this often. */
  times?: number
  then: string
}
export type Book = {
  facts: Record<string, (world: World) => boolean>
  effects: Record<string, (world: World) => Change | undefined>
  rules: Rule[]
}

/** The same seed, name and count always give the same number from 0 up to 1. */
export function roll(seed: number, name: string, count: number) {
  let h = 2166136261 ^ seed
  for (const c of `${name}#${count}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  h = Math.imul(h ^ (h >>> 13), 3266489909)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Reads every fact again, and notes which entry changed the ones that changed. */
function look(world: World, book: Book, by: number): World {
  const holds: Record<string, boolean> = {}, changed = { ...world.changed }
  for (const [name, read] of Object.entries(book.facts)) {
    holds[name] = read(world)
    if (holds[name] !== !!world.holds[name]) changed[name] = by
  }
  return { ...world, holds, changed }
}

function write(world: World, entry: Omit<Entry, 'id' | 'at'>): World {
  return { ...world, record: [...world.record, { id: world.record.length + 1, at: world.at, ...entry }] }
}

export function begin(site: Site, seed: number, book: Book, opening: string): World {
  const world: World = { site, at: 0, seed, tally: {}, record: [], changed: {}, holds: {}, due: {}, fired: {} }
  return look(write(world, { kind: 'site', text: opening, cause: [] }), book, 1)
}

/** Something that came from outside the rules: what the player did, or what another source of facts reports. */
export function outside(world: World, book: Book, site: Site, text: string, kind: Entry['kind'] = 'you'): World {
  const next = write({ ...world, site }, { kind, text, cause: [] })
  return look(next, book, next.record.length)
}

export const failed = (world: World) => world.record.some((e) => e.harm === 'failed')

const holding = (world: World, rule: Rule) => rule.when.every((f) => f.startsWith('!') ? !world.holds[f.slice(1)] : world.holds[f])

/** Seconds after a screen is closed before the job can end badly, so that the last warning can be acted on. */
export const FAIR = 30

/**
 * One second passes. While the player is on a screen everything goes on except the step that would end the job badly:
 * that one waits, and for FAIR seconds more. `tally.held` says that it is waiting.
 */
export function step(world: World, book: Book, onScreen = false): World {
  if (failed(world)) return world
  let next: World = { ...world, at: world.at + 1, site: { ...world.site, clock: world.site.clock + 1000 } }
  const fair = onScreen ? FAIR : Math.max(0, (world.tally.fair ?? 0) - 1)
  if (fair || world.tally.fair || world.tally.held) next = { ...next, tally: { ...next.tally, fair, held: 0 } }
  for (const rule of book.rules) {
    const due = { ...next.due }, count = next.fired[rule.id] ?? 0
    if (!holding(next, rule) || (rule.times !== undefined && count >= rule.times) || (!rule.again && count > 0)) {
      if (due[rule.id] !== undefined) { delete due[rule.id]; next = { ...next, due } }
      continue
    }
    if (due[rule.id] === undefined) {
      const [low, high] = rule.after
      due[rule.id] = rule.chance !== undefined && roll(next.seed, `${rule.id} chance`, count) >= rule.chance
        ? -1
        : next.at + Math.round(low + (high - low) * roll(next.seed, rule.id, count))
      next = { ...next, due }
    }
    if (next.due[rule.id] < 0 || next.at < next.due[rule.id]) continue
    const change = book.effects[rule.then](next)
    // Left armed, so it acts as soon as the player has had the time.
    if (change?.harm === 'failed' && fair) {
      next = { ...next, tally: { ...next.tally, held: 1 } }
      continue
    }
    const armed = { ...next.due }
    delete armed[rule.id]
    next = { ...next, due: armed, fired: { ...next.fired, [rule.id]: count + 1 } }
    if (!change) continue
    const cause = [...new Set(rule.when.map((f) => next.changed[f.replace('!', '')] ?? 0).filter(Boolean))].sort((a, b) => b - a)
    next = { ...next, site: change.site ?? next.site, tally: { ...next.tally, ...change.tally } }
    if (change.text) next = write(next, { kind: change.kind ?? 'them', text: change.text, cause, from: change.from, sign: change.sign, harm: change.harm, rule: rule.id })
    // Counts that moved without a line still belong to the rule's own causes.
    next = look(next, book, change.text ? next.record.length : cause[0] ?? 1)
  }
  return next
}

export function run(world: World, book: Book, seconds: number) {
  let next = world
  for (let i = 0; i < seconds && !failed(next); i++) next = step(next, book)
  return next
}

/**
 * How an entry came about, oldest first: the entry, what made it possible, what made that possible, and so on. Where
 * several things were needed, the player's own action is followed first.
 */
export function chain(world: World, id: number): Entry[] {
  const found: Entry[] = []
  let at: Entry | undefined = world.record[id - 1]
  while (at && !found.includes(at)) {
    found.unshift(at)
    const causes: Entry[] = at.cause.map((c) => world.record[c - 1]).filter((c) => c && c.id < at!.id)
    at = causes.find((c) => c.kind === 'you') ?? causes[0]
  }
  return found
}
