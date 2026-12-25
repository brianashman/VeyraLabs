/** Several of one program in a window: tabs, and two side by side. Each keeps its own state while it is open. */
import { useState, type ReactNode } from 'react'
import './apps.css'

const MOST = 4

export function Tabbed({ name, make, tools }: {
  /** What one is called, such as "Shell". */
  name: string
  make: (key: number) => ReactNode
  /** More for the bar, such as a choice of colours. */
  tools?: ReactNode
}) {
  const [open, setOpen] = useState([1])
  const [front, setFront] = useState(1)
  const [beside, setBeside] = useState<number>()
  const next = Math.max(...open) + 1
  const shown = [front, ...beside && beside !== front ? [beside] : []]

  const add = () => { setOpen([...open, next]); setFront(next) }
  const split = () => {
    if (beside) return setBeside(undefined)
    const other = open.find((n) => n !== front) ?? next
    if (other === next) setOpen([...open, next])
    setBeside(other)
  }
  const shut = (n: number) => {
    const rest = open.filter((o) => o !== n)
    setOpen(rest)
    if (beside === n || (front === n && rest.length < 2)) setBeside(undefined)
    if (front === n) setFront(rest.find((o) => o !== beside) ?? rest[0])
  }

  return (
    <div className="ax-app ax-tabbed">
      <div className="os-toolbar">
        {open.map((n) => (
          <span key={n} className={shown.includes(n) ? 'ax-tab ax-tab-on' : 'ax-tab'}>
            <button type="button" aria-pressed={n === front} onClick={() => { if (n === beside) setBeside(front); setFront(n) }}>{name} {n}</button>
            {open.length > 1 && <button type="button" aria-label={`Close ${name} ${n}`} onClick={() => shut(n)}>×</button>}
          </span>
        ))}
        <button type="button" className="os-btn" disabled={open.length >= MOST} onClick={add}>New tab</button>
        <button type="button" className="os-btn" aria-pressed={!!beside} onClick={split}>Split</button>
        <span className="ax-end">{tools}</span>
      </div>
      <div className="ax-panes">
        {/* All stay mounted, so a hidden one keeps its session; the order on screen is set by the style. */}
        {open.map((n) => <div key={n} hidden={!shown.includes(n)} style={{ order: n === front ? 0 : 1 }}>{make(n)}</div>)}
      </div>
    </div>
  )
}
