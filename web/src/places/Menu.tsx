/**
 * The one menu of the 3D places. It is drawn like the computer screens and the end report, and everything in it is
 * reached with Tab and Enter. A change to a setting is felt in the room behind it at once.
 */
import { X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Button, cn } from '../components/ui'
import { usePrefs, type Prefs } from '../lib/prefs'
import { settings } from '../lib/settings'
import { inUse } from './inUse'
import { places } from './list'
import { KeyControls } from './SoundLevels'
import type { Task } from './ui'
import '../night/hud.css'

export type Pane = 'task' | 'settings' | 'places'

const groups: { name: string; ids: (keyof Prefs)[] }[] = [
  { name: 'Picture', ids: ['nightQuality', 'brightness', 'fieldOfView', 'placeShadows', 'crosshair', 'aimOutline', 'nightFps'] },
  { name: 'Sound', ids: ['nightSound', 'nightVolume', 'roomVolume', 'callVolume', 'nightMusic', 'nightMusicVolume'] },
  { name: 'Controls', ids: ['nightLook', 'invertLook', 'nightWalk', 'pauseHidden'] },
  { name: 'Text', ids: ['textSize', 'highContrast', 'reduceMotion'] },
  { name: 'Difficulty', ids: ['incidentPace', 'placeHints', 'jobEnds'] },
]

export function PlaceMenu({ title, start, task, onResume, onNotebook, extra }: {
  title: string; start: Pane; task?: Task; onResume: () => void; onNotebook?: () => void
  /** What only this place has, under the settings group it names. */
  extra?: { group: string; rows: ReactNode }[]
}) {
  const [pane, setPane] = useState<Pane>(start)
  const item = (id: Pane, name: string) => (
    <button type="button" aria-current={pane === id ? 'page' : undefined} onClick={() => setPane(id)}
      className={cn('cursor-pointer border-l-3 px-3 py-2 text-left text-base', pane === id ? 'border-accent bg-sunk font-semibold' : 'border-transparent hover:bg-sunk')}>{name}</button>
  )
  return (
    // Keys pressed in here are the menu's own: the room does not walk on them.
    <div data-own-keys data-lenis-prevent className="night-hud place-window absolute inset-0 z-30 flex items-center justify-center bg-[#070b12]/70 p-3 sm:p-8"
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onResume() } }}>
      <section role="dialog" aria-label="Menu" className="flex h-full max-h-[40rem] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-2xl">
        <header className="flex items-center justify-between gap-3 bg-sunk px-4 py-2 text-sm font-semibold">
          <span>{title}</span>
          <button type="button" onClick={onResume} aria-label="Close the menu" className="cursor-pointer p-1"><X size={16} aria-hidden /></button>
        </header>
        <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
          <nav aria-label="Menu" className="flex shrink-0 flex-wrap gap-1 border-b border-line p-3 sm:w-48 sm:flex-col sm:border-r sm:border-b-0">
            <Button autoFocus onClick={onResume} className="mb-2 justify-center">Resume</Button>
            {task && item('task', 'Task')}
            {onNotebook && <button type="button" onClick={onNotebook} className="cursor-pointer border-l-3 border-transparent px-3 py-2 text-left text-base hover:bg-sunk">Notebook <kbd>Tab</kbd></button>}
            {item('settings', 'Settings')}
            {item('places', 'Places')}
            <Link to="/" className="border-l-3 border-transparent px-3 py-2 text-base hover:bg-sunk sm:mt-auto">Leave the room</Link>
          </nav>
          <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-7">
            {pane === 'task' && task && <TaskPane task={task} />}
            {pane === 'settings' && <Settings extra={extra} />}
            {pane === 'places' && <Places />}
          </div>
        </div>
        <p className="border-t border-line px-4 py-2 text-sm text-muted">Tab moves, Enter chooses, Esc goes back to the room.</p>
      </section>
    </div>
  )
}

function TaskPane({ task }: { task: Task }) {
  const part = (name: string, text?: string) => text && <div><h3 className="font-semibold text-muted">{name}</h3><p className="mt-0.5 text-base">{text}</p></div>
  return (
    <div className="flex max-w-xl flex-col gap-4">
      <h2 className="font-serif text-2xl font-semibold">Task</h2>
      {part('Goal', task.goal)}
      {part('Next', task.next)}
      {part('What happened', task.happened)}
      {part('Be careful', task.careful)}
      {task.items && <div><h3 className="font-semibold text-muted">Done and left</h3><ul className="mt-1">{task.items.map((i) => <li key={i.name} className={i.ok ? 'text-good' : ''}>{i.ok ? '✓' : '○'} {i.name}</li>)}</ul></div>}
    </div>
  )
}

function Settings({ extra }: { extra?: { group: string; rows: ReactNode }[] }) {
  const [group, setGroup] = useState(groups[0].name)
  const { prefs } = usePrefs()
  const chosen = groups.find((g) => g.name === group)!
  return (
    <div className="flex max-w-xl flex-col gap-3">
      <h2 className="font-serif text-2xl font-semibold">Settings</h2>
      <div role="group" aria-label="Kind of setting" className="flex flex-wrap gap-x-1 border-b border-line">
        {groups.map((g) => (
          <button key={g.name} type="button" aria-pressed={g.name === group} onClick={() => setGroup(g.name)}
            className={cn('-mb-px cursor-pointer border-b-2 px-3 py-1.5', g.name === group ? 'border-accent font-semibold' : 'border-transparent text-muted hover:text-ink')}>{g.name}</button>
        ))}
      </div>
      <div>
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
function Row({ id }: { id: keyof Prefs }) {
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
          <input type="range" className="w-40" min={s.min} max={s.max} step={s.step} value={Number(value)} onChange={(e) => put(Number(e.target.value))} />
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

function Places() {
  return (
    <div className="flex max-w-xl flex-col gap-2">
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
