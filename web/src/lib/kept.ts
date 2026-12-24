/**
 * Everything the app keeps in this browser. Delete data, Export progress and Import progress all read kept.json, so a
 * new key is added there. A test fails until it is. A key ending in "." stands for every key that starts with it.
 */
import list from './kept.json'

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

/** Puts back what a progress file held. Like the rest of an import it only adds: a key already here is left alone. */
export function bringBack(from: Record<string, string>): number {
  const missing = Object.entries(from).filter(([k]) => keptAs(k)?.export && localStorage.getItem(k) === null)
  missing.forEach(([k, v]) => localStorage.setItem(k, v))
  return missing.length
}
