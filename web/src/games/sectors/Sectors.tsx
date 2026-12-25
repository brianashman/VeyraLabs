/**
 * The Bad Sectors game. It fills whatever room it is given, takes its colours from the desktop's variables and
 * stops while it cannot be seen. It knows nothing of windows, rooms or the server.
 */
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { browserScores, type Scores } from '../scores'
import { useShown } from '../useShown'
import { blank, flag, LEVELS, scan, unmarked, type Disk, type Level } from './rules'
import './sectors.css'

type Saved = { disk: Disk; ms: number; at: number; round: number }
/** A game in progress stays while the player steps away from the computer. */
const kept = new Map<string, Saved>()
const fresh = (level: Level, round: number): Saved => ({ disk: blank(level), ms: 0, at: 0, round })

const clock = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
const say = {
  new: 'Scan any sector. Your first scan is always safe.',
  playing: 'A number counts the bad sectors that touch it.',
  won: 'Disk mapped. You found every good sector.',
  lost: 'That sector was bad. Try again.',
}

const Flag = () => <svg viewBox="0 0 16 16" aria-hidden><path className="sectors-pole" d="M5 2v12M3 14h6" /><path className="sectors-pennant" d="M5.5 2.5 13 5l-7.5 3z" /></svg>
const Bad = () => <svg viewBox="0 0 16 16" aria-hidden><rect x="3" y="3" width="10" height="10" rx="2.5" /><path d="M8 .8 6.9 6l2.6 2-2 2.6L8 15.2" /></svg>

export default function Sectors({ id = 'desktop', scores = browserScores }: { id?: string; scores?: Scores }) {
  const [game, setGame] = useState<Saved>(() => kept.get(id) ?? fresh('small', 0))
  const [best, setBest] = useState(() => scores.read(`sectors.${game.disk.level}`))
  const [marking, setMarking] = useState(false)
  const [record, setRecord] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const board = useRef<HTMLDivElement>(null)
  const shown = useShown(root)
  const { disk, ms, at, round } = game
  const { width, height, bad } = LEVELS[disk.level]
  const running = shown && disk.state === 'playing'
  useEffect(() => { kept.set(id, game) }, [id, game])

  // The clock counts only while the game can be seen.
  const since = useRef(0)
  useEffect(() => {
    if (!running) return
    since.current = performance.now()
    const add = () => { const now = performance.now(), passed = now - since.current; since.current = now; setGame((g) => ({ ...g, ms: g.ms + passed })) }
    const tick = setInterval(add, 250)
    return () => { clearInterval(tick); add() }
  }, [running])

  const restart = (level: Level = disk.level) => {
    setGame({ ...fresh(level, round + 1), at: level === disk.level ? at : 0 })
    setBest(scores.read(`sectors.${level}`))
    setRecord(false)
    setMarking(false)
  }

  const act = (i: number, mark: boolean) => {
    const next = mark && !disk.sectors[i].open ? flag(disk, i) : scan(disk, i)
    // The part of a tick that has not been counted yet belongs to this game's time.
    const time = running ? ms + performance.now() - since.current : ms
    if (next.state === 'won' && disk.state !== 'won' && (best === undefined || time < best)) {
      scores.write(`sectors.${disk.level}`, Math.round(time))
      setBest(time)
      setRecord(true)
    }
    setGame((g) => ({ ...g, disk: next, at: i }))
  }

  const move = (to: number) => {
    setGame((g) => ({ ...g, at: to }))
    board.current?.querySelector<HTMLElement>(`[data-at="${to}"]`)?.focus()
  }
  const keys = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    const key = e.key.toLowerCase()
    if (key === 'n') { e.preventDefault(); return restart() }
    if (!(e.target as HTMLElement).dataset.at) return
    const x = at % width, y = Math.floor(at / width)
    const to = { arrowleft: x ? at - 1 : at, arrowright: x < width - 1 ? at + 1 : at, arrowup: y ? at - width : at, arrowdown: y < height - 1 ? at + width : at, home: at - x, end: at - x + width - 1 }[key]
    if (to !== undefined) { e.preventDefault(); e.stopPropagation(); move(to) }
    else if (key === 'f') { e.preventDefault(); act(at, true) }
  }

  const left = unmarked(disk)
  return (
    <div ref={root} className={`sectors sectors-${disk.state}`} data-own-keys onKeyDown={keys}>
      <div className="sectors-top">
        <label>Disk
          <select value={disk.level} onChange={(e) => restart(e.target.value as Level)}>
            {Object.entries(LEVELS).map(([level, l]) => <option key={level} value={level}>{l.name}</option>)}
          </select>
        </label>
        <button type="button" className="sectors-new" title="New game (N)" onClick={() => restart()}>New game</button>
        <button type="button" aria-pressed={marking} title="Clicks place flags while this is on" onClick={() => setMarking(!marking)}><Flag />Flag mode</button>
        <span className="sectors-counts">
          <span>Bad sectors left <b>{disk.state === 'won' ? 0 : left}</b></span>
          <span>Time <b>{clock(ms)}</b></span>
          <span>Best <b>{best === undefined ? '–' : clock(best)}</b></span>
        </span>
      </div>
      <div className="sectors-room">
        <div key={round} ref={board} role="grid" aria-label={`Disk with ${bad} bad sectors`} className="sectors-board" style={{ '--width': width, '--height': height } as CSSProperties}>
          {Array.from({ length: height }, (_, y) => (
            <div role="row" key={y}>
              {disk.sectors.slice(y * width, (y + 1) * width).map((s, x) => {
                const i = y * width + x, revealed = disk.state === 'lost' && s.bad && !s.flag, wrong = disk.state === 'lost' && s.flag && !s.bad
                const what = revealed ? 'bad' : wrong ? 'wrong flag' : s.flag ? 'flag' : !s.open ? 'not scanned' : s.near ? `${s.near} bad nearby` : 'clear'
                const style = { '--delay': `${revealed ? Math.min(600, Math.hypot(x - (disk.hit! % width), y - Math.floor(disk.hit! / width)) * 45) : s.step * 22}ms`, '--wave': `${(x + y) * 25}ms` } as CSSProperties
                return (
                  <button key={x} type="button" role="gridcell" data-at={i} tabIndex={i === at ? 0 : -1} style={style}
                    aria-label={`Row ${y + 1}, column ${x + 1}: ${what}`}
                    className={[s.open && 'open', s.near && s.open && `n${s.near}`, s.flag && 'flag', revealed && 'bad', wrong && 'wrong', disk.hit === i && 'hit'].filter(Boolean).join(' ')}
                    onClick={() => act(i, marking)} onFocus={() => setGame((g) => (g.at === i ? g : { ...g, at: i }))}
                    onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); act(i, true) }}>
                    {revealed ? <Bad /> : s.flag ? <Flag /> : s.open && s.near ? s.near : null}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      </div>
      <p className="sectors-status" role="status">{record ? 'Disk mapped. New best time.' : say[disk.state]}</p>
      <p className="sectors-help">Click to scan. Right-click or F to flag. Arrows move, Enter scans, N starts a new game.</p>
    </div>
  )
}
