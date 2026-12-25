/** How the player likes their desktop: its wallpaper, its accent colour, and light or dark. It is remembered. */
import { useState } from 'react'
import { Wallpaper } from '../../screens/os/Wallpaper'

export type Personal = { wall: string; accent: string; dark: boolean }
export const WALLS: [string, string][] = [['hills', 'Hills at dusk'], ['night', 'Hills at night'], ['plain', 'Plain']]
export const ACCENTS: [string, string][] = [['teal', 'Teal'], ['blue', 'Blue'], ['plum', 'Plum'], ['amber', 'Amber']]
const START: Personal = { wall: 'hills', accent: 'teal', dark: false }

/** The choices kept under a key, and the class and wallpaper they make. Each system keeps its own. */
export function usePersonal(key: string) {
  const [personal, set] = useState<Personal>(() => {
    try { return { ...START, ...JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<Personal> } } catch { return START }
  })
  const change = (to: Partial<Personal>) => {
    const next = { ...personal, ...to }
    localStorage.setItem(key, JSON.stringify(next))
    set(next)
  }
  return { personal, change, look: `os-accent-${personal.accent}${personal.dark ? ' os-dark' : ''}`, wallpaper: <span className={`os-wall-${personal.wall}`}><Wallpaper /></span> }
}

export function Settings({ personal, change }: { personal: Personal; change: (to: Partial<Personal>) => void }) {
  return (
    <div className="os-settings">
      <fieldset>
        <legend>Wallpaper</legend>
        {WALLS.map(([id, name]) => (
          <label key={id} className="os-choice">
            <input type="radio" name="wall" checked={personal.wall === id} onChange={() => change({ wall: id })} />
            <span aria-hidden className={`os-sample os-wall-${id}`}><Wallpaper /></span>{name}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Accent color</legend>
        {ACCENTS.map(([id, name]) => (
          <label key={id} className="os-choice">
            <input type="radio" name="accent" checked={personal.accent === id} onChange={() => change({ accent: id })} />
            <span aria-hidden className={`os-dot os-accent-${id}`} />{name}
          </label>
        ))}
      </fieldset>
      <label className="os-switch"><input type="checkbox" checked={personal.dark} onChange={(e) => change({ dark: e.target.checked })} /> Dark windows</label>
    </div>
  )
}
