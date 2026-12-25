/**
 * Everything the app keeps in this browser. Delete data, Export progress and Import progress all read kept.json, so a
 * new key is added there. A test fails until it is. A key ending in "." stands for every key that starts with it.
 */
import { addReports } from '../places/reports'
import list from './kept.json' with { type: 'json' }

type Kept = { key: string; part: string; export: boolean }

/** The entry for a stored key: the longest that fits. */
export function keptAs(key: string): Kept | undefined {
  return (list as Kept[]).filter((k) => (k.key.endsWith('.') ? key.startsWith(k.key) : key === k.key))
    .sort((a, b) => b.key.length - a.key.length)[0]
}

/** What this browser has that belongs in a progress file. */
export function toExport(): Record<string, string> {
  return Object.fromEntries(Object.keys(localStorage).filter((k) => keptAs(k)?.export).map((k) => [k, localStorage.getItem(k) ?? '']))
}

/** Saved, but with nothing in it yet: opening a job writes these. */
const blank = (value: string | null) => value === null || value === '[]' || value === '{}'

/**
 * Puts back what a progress file held. Like the rest of an import it only adds: what is already here stays, except that
 * a finished job beats a started one and reports are joined. Says what was added and what was left out.
 */
export function bringBack(from: Record<string, string>) {
  let added = 0, kept = 0, full = 0
  for (const [key, value] of Object.entries(from)) {
    if (!keptAs(key)?.export) continue
    const here = localStorage.getItem(key)
    if (here === value) continue
    if (key === 'veyralabs.reports') {
      const reports = addReports(value)
      added += reports.added
      full += reports.full
    } else if (blank(here) || (key.startsWith('veyralabs.progress.') && value === 'done')) {
      localStorage.setItem(key, value)
      added++
    } else if (!blank(value)) kept++
  }
  return { added, kept, full }
}
