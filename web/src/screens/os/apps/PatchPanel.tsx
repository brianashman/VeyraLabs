/** Patch Panel, a small game of our own: turn the cables until every socket is wired to the server. */
import { useState } from 'react'
import { DOWN, LEFT, RIGHT, UP, puzzle, serverAt, turn, wired } from './cables'
import './apps.css'

const sizes = [['Small', 4], ['Medium', 5], ['Large', 7]] as const

export function PatchPanel() {
  const [wide, setWide] = useState(5)
  const [cables, setCables] = useState(() => puzzle(5))
  const [turns, setTurns] = useState(0)
  const lit = wired(cables, wide)
  const done = lit.size === cables.length
  const start = (size: number) => { setWide(size); setCables(puzzle(size)); setTurns(0) }
  return (
    <div className="ax-app ax-game">
      <div className="os-toolbar">
        {sizes.map(([name, size]) => <button key={name} type="button" className="os-btn" aria-pressed={size === wide} onClick={() => start(size)}>{name}</button>)}
        <button type="button" className="os-btn ax-end" onClick={() => start(wide)}>New puzzle</button>
      </div>
      <div className="ax-board" style={{ gridTemplateColumns: `repeat(${wide}, 1fr)`, width: `min(100%, ${wide * 3.4}em)` }}>
        {cables.map((cable, i) => {
          const sides = [[UP, 'up', 20, 0], [RIGHT, 'right', 40, 20], [DOWN, 'down', 20, 40], [LEFT, 'left', 0, 20]] as const
          const on = sides.filter(([side]) => cable & side)
          const server = i === serverAt(wide)
          return (
            <button key={i} type="button" className={lit.has(i) ? 'ax-lit' : undefined} disabled={done}
              aria-label={`Row ${Math.floor(i / wide) + 1}, column ${(i % wide) + 1}: ${server ? 'server, ' : ''}cable ${on.map(([, name]) => name).join(' and ')}, ${lit.has(i) ? 'wired' : 'not wired'}`}
              onClick={() => { setCables(cables.map((c, n) => n === i ? turn(c) : c)); setTurns(turns + 1) }}>
              <svg viewBox="0 0 40 40" aria-hidden>
                {on.map(([side, , x, y]) => <line key={side} x1="20" y1="20" x2={x} y2={y} />)}
                {server ? <rect x="11" y="11" width="18" height="18" rx="3" /> : on.length === 1 && <circle cx="20" cy="20" r="7" />}
              </svg>
            </button>
          )
        })}
      </div>
      <p className="os-status" role="status">{done ? `All wired, in ${turns} turns.` : `${lit.size} of ${cables.length} wired · ${turns} turns`}</p>
    </div>
  )
}
