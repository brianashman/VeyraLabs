/**
 * A computer in a 3D place, used full size: it grows out of the middle of the view, where the player is looking, and
 * shrinks back there, so they step away to the same spot. Shared by the places; give it the windows to show.
 * Windows move and resize by pointer or keyboard (see docs/terminal-and-desktop.md). With `os`, it is a whole
 * operating system's desktop: icons, overlapping windows that can be minimised, a menu and a taskbar.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { cn } from '../components/ui'
import { sizes, START, TextScale } from './scale'
import './desktop.css'

export type Program = {
  id: string
  title: string
  body: ReactNode
  /** Dark like the app around it, for notes from outside the computer. The computer's own windows are light. */
  dark?: boolean
  /** A wide window at its own size, for a terminal, which measures itself and must not be zoomed. */
  wide?: boolean
  /** Can be opened more than once, in tabs that each keep their own state, such as a shell. */
  tabs?: boolean
  /** Starts on the taskbar, not open. */
  closed?: boolean
  /** Drawn on the desktop and in the menu of a whole desktop. */
  icon?: ReactNode
}

/** Which system's screen this looks like. */
export type System = 'windows' | 'ubuntu' | 'rocky' | 'switch'
const systemOf = (text: string): System => /rocky|alma|rhel/i.test(text) ? 'rocky' : /ubuntu|linux/i.test(text) ? 'ubuntu' : /switch|sw-|firewall/i.test(text) ? 'switch' : 'windows'

const SIZE = 'veyralabs.screen.size'
/** `n` is how far down the cascade a window of a whole desktop opened. */
type Place = { x: number; y: number; w?: number; h?: number; full?: boolean; n?: number }
/** How a whole desktop was left, so stepping back to try something does not tidy it away. */
type Left = { shut: string[]; low: string[]; stack: string[]; places: Record<string, Place> }
const left = new Map<string, Left>()

export function Desktop({ name, note, programs, close, system, ask, os }: {
  name: string; note: string; programs: Program[]; close: () => void; system?: System
  /** A whole desktop, kept as it was left under this key. */
  os?: string
  /** A window to bring up now, such as one that a link in another window asked for. A new object asks again. */
  ask?: { id: string }
}) {
  const root = useRef<HTMLElement>(null)
  const [size, setSize] = useState(() => sizes.includes(Number(localStorage.getItem(SIZE))) ? Number(localStorage.getItem(SIZE)) : START)
  const had = os ? left.get(os) : undefined
  const [shut, setShut] = useState<string[]>(() => had?.shut ?? programs.filter((p) => p.closed).map((p) => p.id))
  // Which windows are on the taskbar only, and the order the others lie in, the front one last.
  const [low, setLow] = useState<string[]>(had?.low ?? [])
  const [stack, setStack] = useState<string[]>(had?.stack ?? [])
  const [menu, setMenu] = useState(false)
  const [places, setPlaces] = useState<Record<string, Place>>(had?.places ?? {})
  useEffect(() => { if (os) left.set(os, { shut, low, stack, places }) }, [os, shut, low, stack, places])
  const setFront = (id: string) => setStack((all) => all[all.length - 1] === id ? all : [...all.filter((s) => s !== id), id])
  const up = (id: string) => !shut.includes(id) && !low.includes(id)
  // Until one has been picked, the last of the open windows of a whole desktop is the one in front.
  const front = stack.filter(up).pop() ?? (os ? programs.map((p) => p.id).filter(up).pop() : undefined)
  const [leaving, setLeaving] = useState(false)
  useEffect(() => { root.current?.focus() }, [])
  useEffect(() => {
    if (!ask) return
    setShut((all) => all.filter((s) => s !== ask.id))
    setLow((all) => all.filter((s) => s !== ask.id))
    setFront(ask.id)
  }, [ask])
  useEffect(() => { localStorage.setItem(SIZE, String(size)) }, [size])
  const step = (by: number) => setSize(sizes[Math.min(sizes.length - 1, Math.max(0, sizes.indexOf(size) + by))])
  const leave = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? close() : setLeaving(true)

  const place = (id: string, change: Partial<Place>) => setPlaces((all) => ({ ...all, [id]: { ...(all[id] ?? { x: 0, y: 0 }), ...change } }))
  const drag = (id: string) => (e: PointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('button') || places[id]?.full) return
    const bar = e.currentTarget, { x = 0, y = 0 } = places[id] ?? {}, fromX = e.clientX - x, fromY = e.clientY - y
    bar.setPointerCapture(e.pointerId)
    // A window of a whole desktop stays where its title bar can still be taken hold of.
    const win = bar.parentElement!, space = win.parentElement!
    const floor = os ? -win.offsetTop : -40, most = os ? space.clientHeight - win.offsetTop - 40 : Infinity
    const move = (m: globalThis.PointerEvent) => place(id, { x: m.clientX - fromX, y: Math.min(most, Math.max(floor, m.clientY - fromY)) })
    bar.addEventListener('pointermove', move)
    bar.addEventListener('lostpointercapture', () => bar.removeEventListener('pointermove', move), { once: true })
  }
  // The corner that resizes. A window never gets so small that its controls are lost.
  const stretch = (id: string) => (e: PointerEvent<HTMLElement>) => {
    const grip = e.currentTarget, box = grip.parentElement!.getBoundingClientRect(), fromX = e.clientX, fromY = e.clientY
    const zoom = box.width / grip.parentElement!.offsetWidth || 1
    e.preventDefault()
    grip.setPointerCapture(e.pointerId)
    const move = (m: globalThis.PointerEvent) => place(id, { w: Math.max(260, (box.width + m.clientX - fromX) / zoom), h: Math.max(160, (box.height + m.clientY - fromY) / zoom) })
    grip.addEventListener('pointermove', move)
    grip.addEventListener('lostpointercapture', () => grip.removeEventListener('pointermove', move), { once: true })
  }
  const keys = (id: string) => (e: KeyboardEvent<HTMLElement>) => {
    if (e.target !== e.currentTarget) return
    const by = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key]
    if (e.key === 'Enter') { e.preventDefault(); place(id, { full: !places[id]?.full }) }
    if (!by) return
    e.preventDefault()
    e.stopPropagation()
    const now = places[id] ?? { x: 0, y: 0 }, box = e.currentTarget.parentElement!
    if (e.shiftKey) place(id, { w: Math.max(260, (now.w ?? box.offsetWidth) + by[0]), h: Math.max(160, (now.h ?? box.offsetHeight) + by[1]) })
    else place(id, { x: now.x + by[0], y: Math.max(-40, now.y + by[1]) })
  }
  const show = (id: string) => {
    // A new window of a whole desktop opens a step down from the last; one already open stays where it was put.
    const there = os && !shut.includes(id)
    const n = programs.filter((p) => !shut.includes(p.id)).length % 6
    setShut((all) => all.filter((s) => s !== id))
    setLow((all) => all.filter((s) => s !== id))
    if (!there) setPlaces((all) => ({ ...all, [id]: { ...all[id], x: 0, y: 0, n } }))
    setMenu(false)
    setFront(id)
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(`[data-window="${id}"] .desk-bar`)?.focus())
  }

  return (
    <TextScale value={size / START}>
      <section ref={root} tabIndex={-1} aria-label={name} className={cn('desk', `desk-${system ?? systemOf(`${note} ${name}`)}`, os && 'desk-os', leaving && 'desk-leaving')}
        onAnimationEnd={(e) => { if (leaving && e.target === e.currentTarget) { setLeaving(false); close() } }}>
        <header className="desk-top">
          <b>{name}</b><span>{note}</span>
          <span className="desk-size" role="group" aria-label="Text size">
            <button type="button" aria-label="Smaller text" disabled={size === sizes[0]} onClick={() => step(-1)}>A−</button>
            <button type="button" aria-label="Larger text" disabled={size === sizes[sizes.length - 1]} onClick={() => step(1)}>A+</button>
          </span>
          <button type="button" onClick={leave}>Step back <kbd>Esc</kbd></button>
        </header>
        <div className="desk-space" data-lenis-prevent>
          {os && (
            <ul className="desk-icons" aria-label="Desktop">
              {programs.map((p) => <li key={p.id}><button type="button" onClick={() => show(p.id)}>{p.icon}<span>{p.title}</span></button></li>)}
            </ul>
          )}
          {programs.filter((p) => !shut.includes(p.id)).map((p) => {
            const at = places[p.id] ?? { x: 0, y: 0 }, zoom = p.wide ? 1 : size
            const z = os ? stack.indexOf(p.id) + 1 : at.full ? 3 : front === p.id ? 2 : 1
            const step = (at.n ?? 0) * 1.75
            return (
              <article key={p.id} data-window={p.id} aria-label={p.title} hidden={low.includes(p.id)} onPointerDown={() => setFront(p.id)} onFocus={() => setFront(p.id)}
                className={cn('desk-window', p.dark && 'desk-dark', p.wide && 'desk-wide', at.h && 'desk-sized', at.full && 'desk-full', os && front === p.id && 'desk-front')}
                style={{ zoom, zIndex: z, ...(at.full ? {} : { width: at.w, height: at.h, translate: `${at.x / zoom}px ${at.y / zoom}px`, ...(os ? { left: `${(8 + step) / zoom}rem`, top: `${(0.75 + step) / zoom}rem`, ...(at.h ? {} : { maxHeight: `calc(${100 / zoom}% - ${(1.25 + step) / zoom}rem)` }) } : {}) }) }}>
                <h2 className="desk-bar" tabIndex={0} aria-description="Arrows move, Shift and arrows resize, Enter fills the screen"
                  onKeyDown={keys(p.id)} onPointerDown={drag(p.id)} onDoubleClick={() => place(p.id, { full: !at.full })}>
                  <span>{p.title}</span>
                  {os && <button type="button" aria-label={`Minimise ${p.title}`} onClick={() => setLow((all) => [...all, p.id])}>–</button>}
                  <button type="button" aria-label={at.full ? `Restore ${p.title}` : `Fill the screen with ${p.title}`} onClick={() => place(p.id, { full: !at.full })}>{at.full ? '❐' : '▢'}</button>
                  <button type="button" aria-label={`Close ${p.title}`} className="desk-close" onClick={() => setShut((all) => [...all, p.id])}>✕</button>
                </h2>
                <div className="desk-body">{p.tabs ? <Tabs title={p.title} body={p.body} /> : p.body}</div>
                {!at.full && <span className="desk-grip" aria-hidden onPointerDown={stretch(p.id)} />}
              </article>
            )
          })}
        </div>
        <nav aria-label="Taskbar" className="desk-tasks">
          {!os && programs.map((p) => <button key={p.id} type="button" aria-pressed={!shut.includes(p.id)} onClick={() => show(p.id)}>{p.title}</button>)}
          {os && (
            <>
              <span className="desk-menu" data-own-keys={menu || undefined} onKeyDown={(e) => { if (menu && e.key === 'Escape') { e.stopPropagation(); setMenu(false); e.currentTarget.querySelector('button')!.focus() } }}
                onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setMenu(false) }}>
                <button type="button" aria-expanded={menu} onClick={() => setMenu(!menu)}>Menu</button>
                {menu && <ul>{programs.map((p) => <li key={p.id}><button type="button" onClick={() => show(p.id)}>{p.icon}{p.title}</button></li>)}</ul>}
              </span>
              {programs.filter((p) => !shut.includes(p.id)).map((p) => (
                <button key={p.id} type="button" aria-pressed={front === p.id} className="desk-task"
                  onClick={() => front === p.id ? setLow((all) => [...all, p.id]) : show(p.id)}>{p.icon}{p.title}</button>
              ))}
              <Clock />
            </>
          )}
        </nav>
      </section>
    </TextScale>
  )
}

function Clock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const tick = setInterval(() => setNow(new Date()), 15_000); return () => clearInterval(tick) }, [])
  return <time className="desk-clock">{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
}

/** The same program several times over. Tabs not in front stay running. */
function Tabs({ title, body }: { title: string; body: ReactNode }) {
  const [open, setOpen] = useState([1])
  const [at, setAt] = useState(1)
  const add = () => { const next = Math.max(...open) + 1; setOpen([...open, next]); setAt(next) }
  const drop = (n: number) => {
    const rest = open.filter((o) => o !== n)
    setOpen(rest)
    if (at === n) setAt(rest[rest.length - 1])
  }
  return (
    <>
      <div className="desk-tabs" role="group" aria-label={`${title} tabs`}>
        {open.map((n) => (
          <span key={n} className={cn(n === at && 'desk-tab-on')}>
            <button type="button" aria-pressed={n === at} onClick={() => setAt(n)}>{title} {n}</button>
            {open.length > 1 && <button type="button" aria-label={`Close ${title} ${n}`} onClick={() => drop(n)}>✕</button>}
          </span>
        ))}
        {open.length < 5 && <button type="button" aria-label={`New ${title} tab`} onClick={add}>+</button>}
      </div>
      {open.map((n) => <div key={n} className="desk-tab" hidden={n !== at}>{body}</div>)}
    </>
  )
}
