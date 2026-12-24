import type { LucideIcon } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { cn } from '../components/ui'
import '../night/hud.css'
import '../night/phone.css'

export type PhoneApp = { id: string; name: string; icon: LucideIcon; page: ReactNode; unread?: boolean }

/**
 * The work phone itself, the same everywhere: the slab of glass, its apps side by side and the row of them along the
 * bottom. Each place says which apps it has and what is in them.
 */
export default function PhoneShell({ up, title, apps, app, setApp, put, alert, still, className, hint }: {
  up: boolean; title: string; apps: PhoneApp[]; app: string; setApp: (id: string) => void
  /** The key and what it does to put the phone away. */
  put: { key: string; away: () => void }
  alert?: boolean; still?: boolean; className?: string; hint?: ReactNode
}) {
  const body = useRef<HTMLDivElement>(null)
  const at = Math.max(0, apps.findIndex((a) => a.id === app))
  // The keys go to the phone while it is up, not to the room behind it.
  useEffect(() => { if (up) body.current?.focus({ preventScroll: true }) }, [up])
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
              {a.page}
            </div>
          ))}
        </div>
        <nav aria-label="Phone apps" className="phone-dock relative flex px-2 py-2">
          <span aria-hidden className="phone-marker" style={{ width: `calc((100% - 1rem) / ${apps.length})`, transform: `translateX(${at * 100}%)` }} />
          {apps.map((a, i) => (
            <button key={a.id} type="button" aria-current={i === at} onClick={() => setApp(a.id)} className={cn('relative flex flex-1 cursor-pointer flex-col items-center gap-0.5 py-1 text-[0.6875rem]', i === at ? 'text-ink' : 'text-muted hover:text-ink')}>
              <a.icon size={17} aria-hidden /> {a.name}
              {a.unread && <span aria-label="new" className="absolute top-0 right-3 h-2 w-2 rounded-full bg-warn" />}
            </button>
          ))}
        </nav>
        {hint}
      </div>
    </section>
  )
}
