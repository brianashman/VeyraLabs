/**
 * What a finished scenario leaves behind in an office, so a later one there can pick it up: what was left open, what
 * was promised and who thinks what of the player. Only saved for now.
 */
import { people } from './dialogue'
import type { World } from './engine'
import { trustIn } from './people'

export type Legacy = {
  scenario: string
  outcome: string
  /** Things left as they should not be, in words. */
  open: string[]
  promises: string[]
  trust: Record<string, number>
}

export const LEGACY = (office: string) => `veyralabs.office.${office}`

export function leftBehind(scenario: string, w: World, outcome: string, open: string[], promises: string[] = []): Legacy {
  return { scenario, outcome, open, promises, trust: Object.fromEntries(Object.keys(people).map((who) => [who, trustIn(w, who)])) }
}

/** Adds to what the office already remembers: the newest run of a scenario replaces its older one. */
export function remember(before: Legacy[], next: Legacy): Legacy[] {
  return [...before.filter((l) => l.scenario !== next.scenario), next]
}

export function keep(office: string, next: Legacy) {
  try {
    localStorage.setItem(LEGACY(office), JSON.stringify(remember(JSON.parse(localStorage.getItem(LEGACY(office)) ?? '[]') as Legacy[], next)))
  } catch { /* A full or closed store only means the next scenario starts fresh. */ }
}
