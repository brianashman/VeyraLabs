/**
 * A computer in a 3D place, used full size: it grows out of the middle of the view, where the player is looking, and
 * shrinks back there, so they step away to the same spot. Shared by the places; give it the windows to show.
 */
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { cn } from '../components/ui'
import './desktop.css'

export type Program = {
  id: string
  title: string
  body: ReactNode
  /** Dark like the app around it, for notes from outside the computer. The computer's own windows are light. */
  dark?: boolean
  /** A wide window at its own size, for a terminal, which measures itself and must not be zoomed. */
  wide?: boolean
}

const sizes = [0.9, 1, 1.15, 1.3, 1.5]
const SIZE = 'veyralabs.screen.size'

export function Desktop({ name, note, programs, close }: { name: string; note: string; programs: Program[]; close: () => void }) {
  const root = useRef<HTMLElement>(null)
  const [size, setSize] = useState(() => sizes.includes(Number(localStorage.getItem(SIZE))) ? Number(localStorage.getItem(SIZE)) : 1.15)
  const [shut, setShut] = useState<string[]>([])
  const [front, setFront] = useState('')
  const [moved, setMoved] = useState<Record<string, [number, number]>>({})
  const [leaving, setLeaving] = useState(false)
  useEffect(() => { root.current?.focus() }, [])
  useEffect(() => { localStorage.setItem(SIZE, String(size)) }, [size])
  const step = (by: number) => setSize(sizes[Math.min(sizes.length - 1, Math.max(0, sizes.indexOf(size) + by))])
  const leave = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? close() : setLeaving(true)

  const drag = (id: string) => (e: PointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('button')) return
    const bar = e.currentTarget, [x, y] = moved[id] ?? [0, 0], fromX = e.clientX - x, fromY = e.clientY - y
    bar.setPointerCapture(e.pointerId)
    const move = (m: globalThis.PointerEvent) => setMoved((all) => ({ ...all, [id]: [m.clientX - fromX, Math.max(-40, m.clientY - fromY)] }))
    bar.addEventListener('pointermove', move)
    bar.addEventListener('lostpointercapture', () => bar.removeEventListener('pointermove', move), { once: true })
  }
  const show = (id: string) => { setShut((all) => all.filter((s) => s !== id)); setMoved((all) => ({ ...all, [id]: [0, 0] })); setFront(id) }

  return (
    <section ref={root} tabIndex={-1} aria-label={name} className={cn('desk', leaving && 'desk-leaving')}
      onAnimationEnd={(e) => { if (leaving && e.target === e.currentTarget) close() }}>
      <header className="desk-top">
        <b>{name}</b><span>{note}</span>
        <span className="desk-size" role="group" aria-label="Text size">
          <button type="button" aria-label="Smaller text" disabled={size === sizes[0]} onClick={() => step(-1)}>A−</button>
          <button type="button" aria-label="Larger text" disabled={size === sizes[sizes.length - 1]} onClick={() => step(1)}>A+</button>
        </span>
        <button type="button" onClick={leave}>Step back <kbd>Esc</kbd></button>
      </header>
      <div className="desk-space" data-lenis-prevent>
        {programs.filter((p) => !shut.includes(p.id)).map((p) => (
          <article key={p.id} aria-label={p.title} className={cn('desk-window', p.dark && 'desk-dark', p.wide && 'desk-wide')} onPointerDown={() => setFront(p.id)}
            style={{ zoom: p.wide ? 1 : size, zIndex: front === p.id ? 2 : 1, translate: `${(moved[p.id]?.[0] ?? 0) / (p.wide ? 1 : size)}px ${(moved[p.id]?.[1] ?? 0) / (p.wide ? 1 : size)}px` }}>
            <h2 className="desk-bar" onPointerDown={drag(p.id)}>{p.title}
              <button type="button" aria-label={`Close ${p.title}`} onClick={() => setShut((all) => [...all, p.id])}>✕</button>
            </h2>
            <div className="desk-body">{p.body}</div>
          </article>
        ))}
      </div>
      <nav aria-label="Taskbar" className="desk-tasks">
        {programs.map((p) => <button key={p.id} type="button" aria-pressed={!shut.includes(p.id)} onClick={() => show(p.id)}>{p.title}</button>)}
      </nav>
    </section>
  )
}
