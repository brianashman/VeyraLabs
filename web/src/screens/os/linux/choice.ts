/**
 * What the player chose for the Linux desktop: wallpaper and dark windows. Kept as the other desktop keeps its own
 * (cases/desktop/Personal.tsx), and shared here by the wallpaper and the panel, which must change together.
 */
import { useSyncExternalStore } from 'react'

const KEY = 'veyralabs.desktop.linux'
export type Choice = { wall?: string; dark?: boolean }
const listeners = new Set<() => void>()
const read = () => localStorage.getItem(KEY) ?? '{}'
const parse = (text: string): Choice => { try { return JSON.parse(text) as Choice } catch { return {} } }

export function choose(to: Choice) {
  localStorage.setItem(KEY, JSON.stringify({ ...parse(read()), ...to }))
  listeners.forEach((tell) => tell())
}

/** `darkFirst` is how a computer starts until the player chooses. */
export function useChoice(darkFirst?: boolean) {
  const kept = parse(useSyncExternalStore((tell) => { listeners.add(tell); return () => listeners.delete(tell) }, read))
  return { wall: kept.wall ?? 'ridges', dark: kept.dark ?? !!darkFirst }
}
