import { useLeaving } from '../lib/useLeaving'
import { keyName, keyOf, roomKeys, takeMouse } from './feel'
import { PlaceMenu, type Extra, type Pane } from './Menu'
import type { Levels } from './sound'
/**
 * What every place shows over its 3D room, so moving between places feels the same: the title corner, the two buttons,
 * the dot and prompt, the sheets, and one set of keys. W A S D or the arrows walk, E uses, Tab opens the notebook,
 * Esc steps back.
 */
import { X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button, cn } from '../components/ui'

export function Hud({ title, sub, prompt, locked, open, notebook, book, bookName, actions, notices, task }:
  { title: string; sub: ReactNode; prompt?: ReactNode; locked: boolean; open: boolean; notebook: () => void; actions?: ReactNode; sound?: (next: Levels) => void; notices?: ReactNode; task?: Task; book?: Book; bookName?: string }) {
  const room = useRoomMenu({ title, open, locked, task, book, bookName, notebook })
  return (
    <>
      {/* Notices stack under the title, on the side that has no controls, so they never cover one. */}
      {!room.up && (
        <Corner notices={<>{task && !open && <TaskCard task={task} full={() => room.show('task')} />}{notices}</>}>
          <h1 className="font-serif text-lg font-semibold">{title}</h1>
          <div className="text-sm text-muted">{sub}</div>
        </Corner>
      )}
      {!open && !room.up && (
        <>
          <span aria-hidden className="crosshair pointer-events-none absolute top-1/2 left-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80" />
          {typeof prompt === 'string' ? <PromptLine>{prompt}</PromptLine> : prompt}
          {!locked && <p className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 bg-surface/80 px-3 py-1 text-sm whitespace-nowrap text-muted">Click to look around</p>}
          <div className="absolute top-4 right-4 flex gap-2">
            {actions}
            {room.button}
          </div>
        </>
      )}
      {room.menu}
    </>
  )
}

/** A notebook drawn as a page of the menu: whether it is the page being looked at, what is on it, and how to put it away. */
export type Book = { shown: boolean; page: ReactNode; close: () => void }

type Room = {
  title: string; open: boolean; locked: boolean; task?: Task
  /** The notebook as a page of the menu, or, for a place that draws its own, only how to open it. */
  book?: Book; bookName?: string; notebook?: () => void
  extra?: Extra; here?: ReactNode
  /** Instead of only taking the mouse again, for a place with more to put away. */
  onResume?: () => void
}

/** The menu of a place: the button that opens it, the menu itself while it is up, and a way to open a page of it. */
export function useRoomMenu({ title, open, locked, task, book, bookName, notebook, extra, here, onResume }: Room) {
  const { menu, show, resume } = useMenu(open, locked)
  const [pane, leaving] = useLeaving<Pane>(book?.shown ? 'notebook' : menu)
  const back = () => {
    book?.close()
    // The keyboard goes back to the room itself.
    const view = document.querySelector<HTMLCanvasElement>('main canvas')
    if (view) { view.tabIndex = -1; view.style.outline = 'none'; view.focus({ preventScroll: true }) }
    if (!onResume) return resume()
    show(undefined)
    onResume()
  }
  return {
    up: !!(menu || book?.shown),
    show,
    button: <Button size="sm" variant="secondary" className="bg-surface" onClick={() => show('settings')}>Menu <kbd>Esc</kbd></Button>,
    menu: pane && <PlaceMenu leaving={leaving} title={title} pane={pane} task={task} book={book?.page} bookName={bookName} extra={extra} here={here}
      onPane={(next) => { book?.close(); show(next) }} onResume={back} onNotebook={notebook && (() => { show(undefined); notebook() })} />,
  }
}

/** The same, for where a hook cannot be: a part of a place that is only there some of the time. */
export function RoomMenu(room: Room) {
  const { up, button, menu } = useRoomMenu(room)
  return <>{!room.open && !up && <div className="absolute top-4 right-4 flex gap-2">{button}</div>}{menu}</>
}

/**
 * The menu comes up on Escape, and when the browser gives the mouse back with nothing else open. Resume takes the
 * mouse again.
 */
export function useMenu(open: boolean, locked: boolean) {
  const [menu, show] = useState<Pane>()
  const was = useRef(locked)
  useEffect(() => {
    if (was.current && !locked && !open) show('task')
    was.current = locked
  }, [locked, open])
  useEffect(() => { if (open) show(undefined) }, [open])
  // Listening from the start, and before the page does: the Escape that closes a sheet must not also open this.
  const up = useRef(open), closed = useRef(0)
  if (up.current && !open) closed.current = performance.now()
  up.current = open
  useEffect(() => roomKeys((e) => {
    if ((e.key !== 'Escape' && e.key !== '?') || up.current || e.repeat || closed.current >= e.timeStamp) return
    show(e.key === '?' ? 'keys' : 'task')
  }, true), [])
  const resume = () => {
    show(undefined)
    const view = document.querySelector<HTMLCanvasElement>('main canvas')
    if (view) void takeMouse(view).catch(() => {})
  }
  return { menu, show, resume }
}

/** What E would do just now; nothing without words. */
export function PromptLine({ children }: { children: ReactNode }) {
  return children ? <p className="pointer-events-none absolute bottom-12 left-1/2 -translate-x-1/2 border border-line bg-surface/92 px-3 py-1.5 text-sm font-semibold whitespace-nowrap"><kbd>{keyName('e')}</kbd> {children}</p> : null
}

/** What the player is doing, in words that do not depend on having heard anybody say it. */
export type Task = {
  goal: string
  /** The next thing to find out or get done, never the command that does it. */
  next: ReactNode
  happened?: string
  careful?: string
  items?: { name: string; ok: boolean }[]
  /** Calls that rang out, oldest first: who rang, about what, and a way to ring back. */
  missed?: { from: string; why: string; back: () => void }[]
}

/** The goal and the next step, always on screen. J shows the rest. */
export function TaskCard({ task, full: openFull }: { task: Task; full?: () => void }) {
  const [shown, setFull] = useState(false)
  const full = shown && !openFull
  const [walkedOn, setWalkedOn] = useState('')
  const folded = !!openFull && walkedOn === task.goal
  const [goalShown, goalGoing] = useLeaving(folded ? undefined : task.goal)
  const more = openFull ?? (() => setFull((was) => !was))
  const latest = useRef(more)
  latest.current = more
  const goal = useRef(task.goal)
  goal.current = task.goal
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement
      if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && keyOf(e) === 'j') latest.current()
      if (!typing && ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(keyOf(e))) setWalkedOn(goal.current)
    }
    return roomKeys(press)
  }, [])
  return (
    <section aria-label="Your task" className="pointer-events-auto flex max-h-[55vh] flex-col gap-1 overflow-y-auto border border-line bg-surface/92 px-3 py-2 text-sm" data-lenis-prevent>
      {goalShown && <p className={goalGoing ? 'sink' : ''}><b>Goal:</b> {goalShown}</p>}
      <p key={goalShown ? 'whole' : 'folded'} className="turn"><b className="text-accent">Next:</b> {task.next}</p>
      {!!task.missed?.length && <MissedCalls missed={task.missed} />}
      {full && (
        <>
          {task.happened && <p><b>What happened:</b> {task.happened}</p>}
          {task.careful && <p><b>Be careful:</b> {task.careful}</p>}
          {task.items && <ul aria-label="Done and left">{task.items.map((i) => <li key={i.name} className={i.ok ? 'text-good' : ''}>{i.ok ? '✓' : '○'} {i.name}</li>)}</ul>}
        </>
      )}
      <button type="button" aria-expanded={full} onClick={more} className="link cursor-pointer self-start">{full ? 'Show less' : 'Full task'} <kbd>{keyName('j')}</kbd></button>
    </section>
  )
}

/** One line however many calls were missed. It opens one entry for each caller, with their newest reason. */
function MissedCalls({ missed }: { missed: NonNullable<Task['missed']> }) {
  const [open, setOpen] = useState(false)
  const callers = [...new Map(missed.map((m) => [m.from, m])).values()]
  return (
    <>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="cursor-pointer border border-warn px-2 py-1 text-left">
        {callers.length === 1 ? '1 missed call' : `${callers.length} missed calls`} <b>{open ? 'Hide' : 'Show'}</b>
      </button>
      {open && <ul aria-label="Missed calls" className="flex flex-col gap-1">{callers.map((m) => (
        <li key={m.from}><button type="button" onClick={() => { setOpen(false); m.back() }} className="w-full cursor-pointer border border-line px-2 py-1 text-left">
          <b>{m.from}.</b> <span className="line-clamp-2 text-muted">{m.why}</span><b className="text-accent">Call back</b>
        </button></li>
      ))}</ul>}
    </>
  )
}

/** The top left corner: the title, and whatever wants attention under it. */
export function Corner({ children, notices }: { children: ReactNode; notices?: ReactNode }) {
  return (
    <div className="pointer-events-none absolute top-4 left-4 flex max-w-[min(22rem,48%)] flex-col items-start gap-2 [&_button]:pointer-events-auto">
      <header className="border-l-3 border-warn bg-surface/85 py-2 pr-4 pl-3">{children}</header>
      {notices}
    </div>
  )
}

/** A panel over the room. `wide` fills the view, for long records. */
export function Sheet({ label, title, size = 'narrow', close, children }: { label: string; title?: ReactNode; size?: 'narrow' | 'broad' | 'wide'; close?: () => void; children: ReactNode }) {
  return (
    <section aria-label={label} className={cn('night-hud place-window pressable rise absolute z-20 flex flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-2xl',
      size === 'wide' ? 'inset-4' : 'top-1/2 left-1/2 max-h-[88%] -translate-x-1/2 -translate-y-1/2',
      size === 'narrow' && 'w-[min(36rem,92%)]', size === 'broad' && 'w-[min(48rem,94%)]')}>
      <header className="flex shrink-0 items-center justify-between gap-3 bg-sunk px-4 py-2 text-sm font-semibold">
        <span>{label}</span>
        {close && <button type="button" onClick={close} aria-label="Close" className="cursor-pointer p-1"><X size={16} aria-hidden /></button>}
      </header>
      <div className={cn('flex min-h-0 flex-1 flex-col gap-3 p-5 text-base', size === 'wide' ? 'overflow-hidden' : 'overflow-y-auto sm:px-7')} data-lenis-prevent>
        {title && <h2 className="font-serif text-2xl font-semibold">{title}</h2>}
        {children}
      </div>
    </section>
  )
}

/** Esc steps back, Tab opens the notebook, and E also puts down whatever is only being read. */
export function useRoomKeys(open: boolean, reading: boolean, close: () => void, notebook: () => void) {
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement
      if (e.key === 'Escape') close()
      else if (e.key === 'Tab' && !open) { e.preventDefault(); notebook() }
      else if (keyOf(e) === 'e' && reading && !typing) { e.stopImmediatePropagation(); close() }
    }
    return roomKeys(press, true)
  }, [open, reading, close, notebook])
}
