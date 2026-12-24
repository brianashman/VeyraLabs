import { useEffect, useState } from 'react'
import { request } from '../lib/api'
import { usePrefs } from '../lib/prefs'
import { placeOf } from '../lib/menus'
import { systems } from '../lib/systems'
import { Menu, menuRow } from './NavMenu'
import { cn } from './ui'

/** Which operating system the pages beside it are about. */
export default function SystemSwitch() {
  const { prefs, set } = usePrefs()
  const [choice, setChoice] = useState({ current: 'linux', ready: ['linux'] })
  useEffect(() => {
    request<typeof choice>('/api/systems').then(setChoice, () => {})
  }, [])
  const current = systems.find((s) => s.id === choice.current) ?? systems[0]

  async function choose(id: string) {
    set({ system: id })
    // Saved first, then loaded again, so that every page asks for the new system's content.
    await request('/api/preferences', 'PUT', { ...prefs, system: id })
    // Someone standing in one of the places goes to the new system's place.
    const place = /^\/(night|case|datacenter|basement)/.test(window.location.pathname) && placeOf(id)
    if (place) window.location.assign(place)
    else window.location.reload()
  }

  return (
    <Menu name="Operating system" label={<><span className="sr-only">Operating system: </span>{current.name}</>}
      className="flex h-8 items-center gap-1.5 self-center rounded-[3px] border border-rule px-2.5 text-[0.9rem] font-semibold whitespace-nowrap hover:border-ink">
      {(close) => (
        <ul className="py-1" aria-label="Operating systems">
          {systems.map((s) => {
            const ready = choice.ready.includes(s.id)
            return (
              <li key={s.id}>
                <button type="button" disabled={!ready} aria-current={s.id === current.id || undefined}
                  onClick={() => { close(); if (s.id !== current.id) void choose(s.id) }}
                  className={cn(menuRow, ready ? 'cursor-pointer hover:bg-sunk' : 'opacity-60', s.id === current.id ? 'border-accent bg-sunk' : 'border-transparent')}>
                  <span className="block font-semibold">{s.name}</span>
                  <span className="block text-sm text-muted">{s.note}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Menu>
  )
}
