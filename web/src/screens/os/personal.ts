/**
 * How the player likes a desktop: its wallpaper, its accent color, and light or dark. It is remembered. Each system
 * brings its own set of wallpapers and keeps its choices under its own key.
 */
import { createElement, useState, type ComponentType } from 'react'

/** A wallpaper drawn in code, and the accent color that goes with it. */
export type Wall = { id: string; name: string; accent: string; Draw: ComponentType }
export type Personal = { wall: string; accent: string; dark: boolean }

export const ACCENTS: [string, string][] = [['teal', 'Teal'], ['blue', 'Blue'], ['green', 'Green'], ['amber', 'Amber'], ['rose', 'Rose'], ['plum', 'Plum']]

/** The choices kept under a key, the class they make and the chosen wallpaper. The first of the set is the start. */
export function usePersonal(key: string, walls: Wall[]) {
  const [personal, set] = useState<Personal>(() => {
    const start = { wall: walls[0].id, accent: walls[0].accent, dark: false }
    try { return { ...start, ...JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<Personal> } } catch { return start }
  })
  const change = (to: Partial<Personal>) => {
    // A new wallpaper brings its own accent, which can then be changed.
    const picked = to.wall !== personal.wall ? walls.find((w) => w.id === to.wall) : undefined
    const next = { ...personal, ...(picked && { accent: picked.accent }), ...to }
    localStorage.setItem(key, JSON.stringify(next))
    set(next)
  }
  const { Draw } = walls.find((w) => w.id === personal.wall) ?? walls[0]
  return { personal, change, look: `os-accent-${personal.accent}${personal.dark ? ' os-dark' : ''}`, wallpaper: createElement(Draw) }
}
