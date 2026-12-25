import { MessageSquare, Music, PhoneCall, Server, Settings, Smartphone, Ticket, Map as MapIcon } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '../components/ui'
import { keyName } from './feel'
import '../night/hud.css'
import '../night/phone.css'

// Every phone takes its tabs from this one list, so a tab has the same name, picture and place along the bottom wherever it is.
const tabs = [
  { id: 'ticket', name: 'Ticket', icon: Ticket },
  { id: 'servers', name: 'Servers', icon: Server },
  { id: 'map', name: 'Map', icon: MapIcon },
  { id: 'call', name: 'Call', icon: PhoneCall },
  { id: 'music', name: 'Music', icon: Music },
  { id: 'messages', name: 'Messages', icon: MessageSquare },
  { id: 'settings', name: 'Settings', icon: Settings },
] as const

export type PhoneTab = (typeof tabs)[number]['id']

/** The little phone in the corner that raises the big one. */
export function PhoneButton({ unread, raise, said }: { unread?: boolean; raise: () => void; said?: string }) {
  return (
    <div className="night-hud absolute bottom-5 left-6 z-10 flex items-center gap-3">
      <button type="button" onClick={raise} onMouseDown={(e) => e.preventDefault()} aria-label={unread ? 'Raise the phone: new message' : 'Raise the phone'}
        className={cn('phone-icon hud-veil flex cursor-pointer items-center gap-2', unread && 'phone-pulse')}>
        <Smartphone size={18} aria-hidden className={unread ? 'text-warn' : 'text-accent'} /> <kbd>{keyName('p')}</kbd>
        {unread && <span className="text-warn">New message</span>}
      </button>
      <p role="status" className={said ? 'hud-veil hud-small' : 'sr-only'}>{said}</p>
    </div>
  )
}

/**
 * The work phone itself, the same everywhere: the slab of glass held at the right, its tabs side by side and the row of
 * them along the bottom. A place says what is in each tab it has. The arrows move between tabs and within one.
 */
export default function PhoneShell({ up, title, pages, unread, app, setApp, put, alert, still, className }: {
  up: boolean; title: string; pages: Partial<Record<PhoneTab, ReactNode>>; unread?: boolean; app: PhoneTab; setApp: (id: PhoneTab) => void
  /** The key and what it does to put the phone away. */
  put: { key: string; away: () => void }
  alert?: boolean; still?: boolean; className?: string
}) {
  const body = useRef<HTMLDivElement>(null)
  const apps = tabs.filter((t) => pages[t.id] !== undefined)
  const at = Math.max(0, apps.findIndex((a) => a.id === app))
  // The keys go to the phone while it is up, not to the room behind it.
  useEffect(() => { if (up) body.current?.focus({ preventScroll: true }) }, [up])
  // The line about the arrow keys is only needed until they have been used.
  const [learned, setLearned] = useState(() => localStorage.getItem('veyralabs.night.phone') === 'used')

  const latest = useRef<(e: KeyboardEvent) => void>(undefined)
  latest.current = (e) => {
    if (!up || e.ctrlKey || e.metaKey || e.altKey || e.repeat || !e.key.startsWith('Arrow')) return
    if (e.target instanceof Element && e.target.closest('input:not([type=range], [type=checkbox]), textarea, select, [contenteditable=true], .xterm')) return
    localStorage.setItem('veyralabs.night.phone', 'used')
    setLearned(true)
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      // In a field or on a slider these two belong to it.
      if (e.target instanceof HTMLInputElement) return
      e.preventDefault()
      setApp(apps[(at + (e.key === 'ArrowLeft' ? apps.length - 1 : 1)) % apps.length].id)
      body.current?.focus()
    } else {
      e.preventDefault()
      const found = [...body.current!.querySelectorAll<HTMLElement>('[data-page][aria-hidden=false] button, [data-page][aria-hidden=false] input')]
      const on = found.indexOf(document.activeElement as HTMLElement)
      found[(on + (e.key === 'ArrowDown' ? 1 : found.length - (on < 0 ? 0 : 1))) % found.length]?.focus()
    }
  }
  useEffect(() => {
    const down = (e: KeyboardEvent) => latest.current!(e)
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [])

  return (
    <section aria-label="Work phone" inert={!up} className={cn('night-hud phone', up && 'phone-up', alert && 'phone-alert', still && 'phone-still', className)}>
      <div className="phone-glass">
        <header className="hud-small flex items-center justify-between px-3.5 pt-2.5 pb-1.5 whitespace-nowrap text-muted">
          <span className="font-semibold text-accent">{title}</span>
          <button type="button" onClick={put.away} className="flex cursor-pointer items-center gap-1.5 hover:text-ink">Put away <kbd>{put.key}</kbd></button>
        </header>
        <div ref={body} data-phone-body tabIndex={-1} className="relative min-h-0 flex-1 overflow-hidden outline-none">
          {apps.map((a, i) => (
            <div key={a.id} data-page data-lenis-prevent aria-hidden={i !== at} inert={i !== at} className="phone-page" style={{ transform: `translateX(${(i - at) * 100}%)`, opacity: i === at ? 1 : 0 }}>
              {pages[a.id]}
            </div>
          ))}
        </div>
        <nav aria-label="Phone apps" className="phone-dock relative flex px-2 py-2">
          <span aria-hidden className="phone-marker" style={{ width: `calc((100% - 1rem) / ${apps.length})`, transform: `translateX(${at * 100}%)` }} />
          {apps.map((a, i) => (
            <button key={a.id} type="button" aria-current={i === at} onClick={() => setApp(a.id)} className={cn('relative flex flex-1 cursor-pointer flex-col items-center gap-0.5 py-1 text-[0.6875rem]', i === at ? 'text-ink' : 'text-muted hover:text-ink')}>
              <a.icon size={17} aria-hidden /> {a.name}
              {a.id === 'messages' && unread && <span aria-label="new" className="absolute top-0 right-3 h-2 w-2 rounded-full bg-warn" />}
            </button>
          ))}
        </nav>
        {!learned && <p aria-hidden className="pb-2 text-center text-[0.6875rem] text-muted">← → apps · ↑ ↓ move</p>}
      </div>
    </section>
  )
}
