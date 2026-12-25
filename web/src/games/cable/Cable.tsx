/**
 * The Cable Run game. It fills whatever room it is given, takes its colours from the desktop's variables and stops
 * while it cannot be seen. It draws only while a run is going or something is still moving.
 */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { still } from '../../screens/os/motion'
import { browserScores, type Scores } from '../scores'
import { useShown } from '../useShown'
import { draw, type Colors } from './draw'
import { advance, HEIGHT, pace, start, toward, turn, WIDTH, type Run, type Way } from './rules'
import './cable.css'

type State = 'ready' | 'running' | 'paused' | 'over'
/** A run in progress stays, paused, while the player steps away from the computer. */
const kept = new Map<string, { run: Run; state: State }>()

const KEYS: Record<string, Way> = { arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right', w: 'up', s: 'down', a: 'left', d: 'right' }
const say: Record<State, string> = {
  ready: 'Press an arrow key or click to start.',
  running: 'Plug the cable into the ports.',
  paused: 'Paused. Press an arrow key or click to resume.',
  over: 'The cable got tangled. Press Enter or click to try again.',
}

export default function Cable({ id = 'desktop', scores = browserScores }: { id?: string; scores?: Scores }) {
  const [first] = useState(() => kept.get(id) ?? { run: start(), state: 'ready' as State })
  const game = useRef(first.run)
  const [state, setState] = useState<State>(first.state === 'running' ? 'paused' : first.state)
  const [score, setScore] = useState(first.run.score)
  const [best, setBest] = useState(() => scores.read('cable') ?? 0)
  const [record, setRecord] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  // Put away, it pauses; it goes on only when the player says so.
  const shown = useShown(root, () => setState((s) => (s === 'running' ? 'paused' : s)))
  /** How far the cable is on its way to the next spot, and when the last port was filled. */
  const moved = useRef(1)
  const plugged = useRef(-1e9)

  const paint = useCallback(() => {
    const el = canvas.current!, style = getComputedStyle(el)
    const read = (name: string, otherwise: string) => style.getPropertyValue(name).trim() || otherwise
    const colors: Colors = { floor: read('--field', '#fff'), line: read('--face-alt', '#eaefee'), cable: read('--accent', '#2f7f73'), ink: read('--ink-face', '#1a2422'), danger: read('--danger', '#b3362b') }
    draw(el, game.current, colors, moved.current, performance.now() - plugged.current)
  }, [])

  useEffect(() => { kept.set(id, { run: game.current, state }) })
  useEffect(() => () => { const was = kept.get(id); if (was?.state === 'running') kept.set(id, { ...was, state: 'paused' }) }, [id])

  // The canvas is as big as its box, sharp on any screen.
  useEffect(() => {
    const el = canvas.current!, box = el.parentElement!
    const size = new ResizeObserver(() => {
      const cell = Math.max(8, Math.floor(Math.min(box.clientWidth / WIDTH, box.clientHeight / HEIGHT)))
      const sharp = devicePixelRatio || 1
      el.style.width = `${cell * WIDTH}px`
      el.style.height = `${cell * HEIGHT}px`
      el.width = Math.round(cell * WIDTH * sharp)
      el.height = Math.round(cell * HEIGHT * sharp)
      paint()
    })
    size.observe(box)
    return () => size.disconnect()
  }, [paint])
  // The desktop may change its colours while the game waits.
  useEffect(() => { if (shown && state !== 'running') paint() })

  useEffect(() => {
    if (state !== 'running') return
    const calm = still()
    let frame = 0, before = performance.now()
    const tick = (now: number) => {
      // A long gap, such as a busy computer, never makes the cable jump.
      moved.current += Math.min(50, now - before) / pace(game.current.score)
      before = now
      if (moved.current >= 1) {
        const was = game.current.score
        game.current = advance(game.current)
        moved.current = game.current.over ? 1 : moved.current - 1
        if (game.current.score !== was) { plugged.current = now; setScore(game.current.score) }
        if (game.current.over) {
          const points = game.current.score
          if (points > (scores.read('cable') ?? 0)) { scores.write('cable', points); setBest(points); setRecord(true) }
          setState('over')
        }
      }
      if (calm) moved.current = game.current.over ? 1 : Math.min(moved.current, 0.999)
      paint()
      if (!game.current.over) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [state, paint, scores])

  const restart = () => {
    game.current = start()
    moved.current = 1
    plugged.current = -1e9
    setScore(0)
    setRecord(false)
    setState('ready')
    paint()
  }
  const go = (way?: Way) => {
    if (state === 'over') return
    if (way) game.current = turn(game.current, way)
    setState('running')
  }
  const keys = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    const key = e.key.toLowerCase()
    const onButton = (e.target as HTMLElement).tagName === 'BUTTON'
    if (KEYS[key]) go(KEYS[key])
    else if (key === 'n') restart()
    else if (key === 'p' || (key === ' ' && !onButton)) { if (state === 'running') setState('paused'); else go() }
    else if (key === 'enter' && !onButton) { if (state === 'over') restart(); else go() }
    else return
    e.preventDefault()
    e.stopPropagation()
  }
  const point = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return
    root.current!.focus()
    e.preventDefault()
    if (state === 'over') return restart()
    if (state !== 'running') return go()
    const box = e.currentTarget.getBoundingClientRect()
    const way = toward(game.current, { x: Math.floor(((e.clientX - box.left) / box.width) * WIDTH), y: Math.floor(((e.clientY - box.top) / box.height) * HEIGHT) })
    if (way) game.current = turn(game.current, way)
  }

  return (
    <div ref={root} tabIndex={0} aria-label="Cable Run" role="application" className="cable" data-own-keys onKeyDown={keys}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setState((s) => (s === 'running' ? 'paused' : s)) }}>
      <div className="cable-top">
        <button type="button" title="New game (N)" onClick={() => { restart(); root.current!.focus() }}>New game</button>
        <button type="button" title="Pause (P or Space)" disabled={state !== 'running' && state !== 'paused'} onClick={() => { if (state === 'running') setState('paused'); else go(); root.current!.focus() }}>
          {state === 'paused' ? 'Resume' : 'Pause'}
        </button>
        <span className="cable-counts"><span>Ports <b>{score}</b></span><span>Best <b>{best}</b></span></span>
      </div>
      <div className="cable-room"><canvas ref={canvas} onPointerDown={point} /></div>
      <p className="cable-status" role="status">{state !== 'over' ? say[state] : game.current.cable.length === WIDTH * HEIGHT ? 'Every port is plugged in. Press Enter or click to play again.' : record ? 'New best score. Press Enter or click to try again.' : say[state]}</p>
      <p className="cable-help">Arrows or W A S D steer, or click where to turn. P pauses.</p>
    </div>
  )
}
