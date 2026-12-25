/**
 * The one menu of the 3D places. It is drawn like the computer screens and the end report, and everything in it is
 * reached with Tab and Enter. A change to a setting is felt in the room behind it at once.
 */
import { X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Link } from 'react-router'
import { Button, cn } from '../components/ui'
import { keepTab } from '../lib/keepTab'
import { usePrefs, type Prefs } from '../lib/prefs'
import { settings } from '../lib/settings'
import { pause } from './feel'
import { inUse } from './inUse'
import { places } from './list'
import { recordAsked } from './record'
import { KeyControls } from './SoundLevels'
import type { Task } from './ui'
import '../night/hud.css'

/** `keys` is the settings, open at the keys. */
export type Pane = 'task' | 'notebook' | 'settings' | 'keys' | 'places'
/** What only one place has: rows under a kind of setting. */
export type Extra = { group: string; rows: ReactNode }[]

const groups: { name: string; ids: (keyof Prefs)[] }[] = [
  { name: 'Picture', ids: ['nightQuality', 'brightness', 'fieldOfView', 'placeShadows', 'crosshair', 'aimOutline', 'nightFps'] },
  { name: 'Sound', ids: ['nightSound', 'nightVolume', 'roomVolume', 'callVolume', 'nightMusic', 'nightMusicVolume'] },
  { name: 'Controls', ids: ['nightLook', 'invertLook', 'nightWalk', 'pauseHidden'] },
  { name: 'Text', ids: ['textSize', 'highContrast', 'reduceMotion'] },
  { name: 'Difficulty', ids: ['incidentPace', 'placeHints', 'jobEnds'] },
]

/** Where the mark beside or under the chosen entry goes: it is one element, moved, so the move can be seen. */
function useMarker(list: RefObject<HTMLElement | null>, chosen: string, side: 'left' | 'bottom') {
  const mark = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const place = () => {
      const at = list.current?.querySelector<HTMLElement>('[aria-current], [aria-pressed="true"]')
      if (!at || !mark.current) return
      // The mark is one pixel long and stretched, so that nothing is laid out again while it moves.
      mark.current.style.transform = side === 'left'
        ? `translate(${at.offsetLeft}px, ${at.offsetTop}px) scaleY(${at.offsetHeight})`
        : `translate(${at.offsetLeft}px, ${at.offsetTop + at.offsetHeight - 2}px) scaleX(${at.offsetWidth})`
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [list, chosen, side])
  return <span ref={mark} aria-hidden className={cn('marker bg-accent', side === 'left' ? 'h-px w-[3px]' : 'h-0.5 w-px')} />
}

export function PlaceMenu({ title, pane, onPane, task, book, onResume, onNotebook, bookName = 'Notebook', extra, here, leaving = false }: {
  /** Only there to be watched going: it takes no input and holds nothing still. */
  leaving?: boolean
  title: string; pane: Pane; onPane: (pane: Pane) => void; task?: Task; onResume: () => void
  /** The notebook as a page of the menu. A place that has none opens its own with onNotebook. */
  book?: ReactNode; onNotebook?: () => void
  bookName?: string
  extra?: Extra
  /** Where else to go within this place, above the other places. */
  here?: ReactNode
}) {
  // Looking at the menu stops the clock; writing in the notebook is part of the job, so that does not.
  const held = !leaving && pane !== 'notebook'
  useEffect(() => {
    pause.held = held
    return () => { pause.held = false }
  }, [held])
  const nav = useRef<HTMLElement>(null)
  const marker = useMarker(nav, pane, 'left')
  const entry = 'cursor-pointer px-3 py-2 text-left text-base'
  const item = (id: Pane, name: string, choose = () => onPane(id)) => (
    <button type="button" aria-current={pane === id ? 'page' : undefined} onClick={choose}
      className={cn(entry, pane === id ? 'bg-sunk font-semibold' : 'hover:bg-sunk')}>{name}</button>
  )
  return (
    // Keys pressed in here are the menu's own: the room does not walk on them.
    <div data-own-keys data-lenis-prevent inert={leaving} className={cn('night-hud place-window pressable absolute inset-0 z-40 flex items-center justify-center bg-[#070b12]/70 p-3 sm:p-8', leaving ? 'shade-out' : 'shade')}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onResume() } }}>
      <section role={leaving ? undefined : 'dialog'} aria-label="Menu" tabIndex={-1} onKeyDown={keepTab} className={cn(leaving ? 'sink' : 'rise', 'outline-none flex h-full max-h-[40rem] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-2xl')}>
        <header className="flex items-center justify-between gap-3 bg-sunk px-4 py-2 text-sm font-semibold">
          <span>{pane !== 'notebook' && 'Paused · '}{title}</span>
          <button type="button" onClick={onResume} aria-label="Close the menu" className="cursor-pointer p-1"><X size={16} aria-hidden /></button>
        </header>
        <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
          <nav ref={nav} aria-label="Menu" className="relative flex shrink-0 flex-wrap gap-1 border-b border-line p-3 sm:w-48 sm:flex-col sm:border-r sm:border-b-0">
            <Button autoFocus onClick={onResume} className="mb-2 justify-center">Resume</Button>
            {task && item('task', 'Task')}
            {onNotebook && item('notebook', bookName, onNotebook)}
            {item(pane === 'keys' ? 'keys' : 'settings', 'Settings', () => onPane('settings'))}
            {item('places', 'Places')}
            {import.meta.env.VITE_COPY && <button type="button" onClick={() => { onResume(); window.dispatchEvent(new Event(recordAsked)) }} className={cn(entry, 'hover:bg-sunk')}>Record 20 seconds</button>}
            <Link to="/" className={cn(entry, 'hover:bg-sunk sm:mt-auto')}>Leave the room</Link>
            {marker}
          </nav>
          <div key={pane} className="turn min-h-0 flex-1 overflow-y-auto p-5 sm:p-7">
            {pane === 'task' && task && <TaskPane task={task} />}
            {pane === 'notebook' && book}
            {(pane === 'settings' || pane === 'keys') && <Settings extra={extra} start={pane === 'keys' ? 'Controls' : 'Picture'} />}
            {pane === 'places' && <Places here={here} />}
          </div>
        </div>
        <p className="border-t border-line px-4 py-2 text-sm text-muted">In this menu, Tab moves to the next item and Enter chooses it. Esc goes back to the room, where Tab opens the notebook.</p>
      </section>
    </div>
  )
}

function TaskPane({ task }: { task: Task }) {
  const part = (name: string, text?: ReactNode) => text && <div><h3 className="font-semibold text-muted">{name}</h3><p className="mt-0.5 text-base">{text}</p></div>
  return (
    <div className="flex max-w-xl flex-col gap-4">
      <h2 className="font-serif text-2xl font-semibold">Task</h2>
      {part('Goal', task.goal)}
      {part('Next', task.next)}
      {part('What happened', task.happened)}
      {part('Be careful', task.careful)}
      {task.items && <div><h3 className="font-semibold text-muted">Done and left</h3><ul className="mt-1">{task.items.map((i) => <li key={i.name} className={i.ok ? 'text-good' : ''}><span aria-hidden>{i.ok ? '✓' : '○'} </span><span className="sr-only">{i.ok ? 'Done: ' : 'Left: '}</span>{i.name}</li>)}</ul></div>}
    </div>
  )
}

function Settings({ extra, start }: { extra?: Extra; start: string }) {
  const [group, setGroup] = useState(start)
  const { prefs } = usePrefs()
  const chosen = groups.find((g) => g.name === group)!
  const tabs = useRef<HTMLDivElement>(null)
  const marker = useMarker(tabs, group, 'bottom')
  return (
    <div className="flex max-w-xl flex-col gap-3">
      <h2 className="font-serif text-2xl font-semibold">Settings</h2>
      <div ref={tabs} role="group" aria-label="Kind of setting" className="relative flex flex-wrap gap-x-1 border-b border-line">
        {groups.map((g) => (
          <button key={g.name} type="button" aria-pressed={g.name === group} onClick={() => setGroup(g.name)}
            className={cn('cursor-pointer px-3 py-1.5', g.name === group ? 'font-semibold' : 'text-muted hover:text-ink')}>{g.name}</button>
        ))}
        {marker}
      </div>
      <div key={group} className="turn">
        {chosen.ids.map((id) => <Row key={id} id={id} />)}
        {group === 'Picture' && prefs.nightQuality === 'auto' && <p className="pt-2 text-sm text-muted">Drawing now: {inUse.name}{inUse.lowered && ', lowered because play was slow'}.</p>}
        {extra?.filter((e) => e.group === group).map((e, i) => <div key={i}>{e.rows}</div>)}
        {group === 'Controls' && <div className="pt-4"><KeyControls /></div>}
      </div>
      <Link to="/settings/all?q=3d" className="link self-start text-sm">All settings</Link>
    </div>
  )
}

/** One setting as settings.json describes it, so that names and ranges are written once. */
export function Row({ id }: { id: keyof Prefs }) {
  const { prefs, set } = usePrefs()
  const s = settings.find((one) => one.id === id)
  if (!s) return null
  const value = prefs[id] as string | number | boolean
  const put = (next: string | number | boolean) => set({ [id]: next } as Partial<Prefs>)
  return (
    <label className="flex min-h-12 items-center justify-between gap-4 border-b border-line py-2">
      <span className="text-base">{s.name}</span>
      {s.type === 'toggle' && <input type="checkbox" className="h-5 w-5 shrink-0" checked={!!value} onChange={(e) => put(e.target.checked)} />}
      {s.type === 'number' && (
        <span className="flex shrink-0 items-center gap-3">
          <input type="range" className="w-40" aria-valuetext={`${value}${s.unit ?? ''}`} min={s.min} max={s.max} step={s.step} value={Number(value)} onChange={(e) => put(Number(e.target.value))} />
          <span aria-hidden className="w-12 text-right font-mono text-sm">{String(value)}{s.unit}</span>
        </span>
      )}
      {s.type === 'choice' && (
        <span className="w-44 shrink-0">
          <select className="w-full border border-line bg-surface px-2 py-1" value={String(value)} onChange={(e) => put(e.target.value)}>
            {s.options!.map((o) => <option key={String(o.value)} value={String(o.value)}>{o.label}</option>)}
          </select>
        </span>
      )}
    </label>
  )
}

function Places({ here }: { here?: ReactNode }) {
  return (
    <div className="flex max-w-xl flex-col gap-2">
      {here}
      <h2 className="font-serif text-2xl font-semibold">Places</h2>
      <ul>
        {places.map((p) => (
          <li key={p.id} className="border-b border-line">
            <Link to={p.jobs.length === 1 ? p.jobs[0].to : '/places'} className="block py-2 hover:bg-sunk">
              <span className="block text-base font-semibold">{p.name}</span>
              <span className="block text-sm text-muted">{p.note}</span>
            </Link>
          </li>
        ))}
      </ul>
      <Link to="/places" className="link self-start">All places and their jobs</Link>
    </div>
  )
}
