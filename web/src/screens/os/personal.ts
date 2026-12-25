/**
 * How the player likes a desktop: its wallpaper, its accent color, and light or dark. It is remembered. Each system
 * brings its own set of wallpapers and keeps its choices under its own key.
 */
import { createElement, useSyncExternalStore, type ComponentType } from 'react'

/** A wallpaper drawn in code, and the accent color that goes with it. */
export type Wall = { id: string; name: string; accent: string; Draw: ComponentType }
export type Personal = { wall: string; accent: string; dark: boolean }

export const ACCENTS: [string, string][] = [['teal', 'Teal'], ['blue', 'Blue'], ['green', 'Green'], ['amber', 'Amber'], ['rose', 'Rose'], ['plum', 'Plum']]

const listeners = new Set<() => void>()
const listen = (tell: () => void) => { listeners.add(tell); return () => { listeners.delete(tell) } }
const read = (key: string) => localStorage.getItem(key) ?? '{}'
const parse = <T>(text: string): Partial<T> => { try { return JSON.parse(text) as Partial<T> } catch { return {} } }

/** Keeps some choices under a key. Everything on the page that reads the key changes with it. */
export function store<T>(key: string, to: Partial<T>) {
  localStorage.setItem(key, JSON.stringify({ ...parse<T>(read(key)), ...to }))
  listeners.forEach((tell) => tell())
}

/** What has been chosen under a key so far. */
export const useStored = <T>(key: string) => parse<T>(useSyncExternalStore(listen, () => read(key)))

/** The choices kept under a key, the class they make and the chosen wallpaper. The first of the set is the start. */
export function usePersonal(key: string, walls: Wall[]) {
  const personal: Personal = { wall: walls[0].id, accent: walls[0].accent, dark: false, ...useStored<Personal>(key) }
  const change = (to: Partial<Personal>) => {
    // A new wallpaper brings its own accent, which can then be changed.
    const picked = to.wall !== personal.wall ? walls.find((w) => w.id === to.wall) : undefined
    store<Personal>(key, { ...personal, ...(picked && { accent: picked.accent }), ...to })
  }
  const { Draw } = walls.find((w) => w.id === personal.wall) ?? walls[0]
  return { personal, change, look: `os-accent-${personal.accent}${personal.dark ? ' os-dark' : ''}`, wallpaper: createElement(Draw) }
}
