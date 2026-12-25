import { keyName, keyOf, walkNames, roomKeys } from './feel'
import { SoundLevels } from './SoundLevels'
import type { Levels } from './sound'
/**
 * What every place shows over its 3D room, so moving between places feels the same: the title corner, the two buttons,
 * the dot and prompt, the sheets, and one set of keys. W A S D or the arrows walk, E uses, Tab opens the notebook,
 * Esc steps back.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { Button, cn } from '../components/ui'

export function Hud({ title, sub, prompt, locked, open, notebook, actions, sound, notices, task }:
  { title: string; sub: ReactNode; prompt?: ReactNode; locked: boolean; open: boolean; notebook: () => void; actions?: ReactNode; sound?: (next: Levels) => void; notices?: ReactNode; task?: Task }) {
  const navigate = useNavigate()
  return (
    <>
      {/* Notices stack under the title, on the side that has no controls, so they never cover one. */}
      <Corner notices={<>{task && <TaskCard task={task} />}{notices}</>}>
        <h1 className="font-serif text-lg font-semibold">{title}</h1>
        <div className="text-sm text-muted">{sub}</div>
      </Corner>
      {!open && (
        <>
          <span aria-hidden className="crosshair pointer-events-none absolute top-1/2 left-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80" />
          {typeof prompt === 'string' ? <PromptLine>{prompt}</PromptLine> : prompt}
          <p className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 bg-surface/80 px-3 py-1 text-sm whitespace-nowrap text-muted">
            {locked ? walkNames() + ' walk' + ' · ' + keyName('e') + ' use · Tab notebook · Esc free the mouse' : 'Click to look around · Tab opens the notebook'}
          </p>
          <div className="absolute top-4 right-4 flex max-w-[48%] flex-wrap justify-end gap-2 [&>button.border-rule]:bg-surface [&>button.border-rule:hover]:bg-sunk">
            <Button size="sm" variant="secondary" onClick={() => navigate('/places')}>All places</Button>
            <Button size="sm" variant="secondary" onClick={notebook}>Notebook</Button>
            {actions}
            {sound && <SoundLevels change={sound} />}
          </div>
        </>
      )}
    </>
  )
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
export function TaskCard({ task }: { task: Task }) {
  const [full, setFull] = useState(false)
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement
      if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && keyOf(e) === 'j') setFull((was) => !was)
    }
    return roomKeys(press)
  }, [])
  return (
    <section aria-label="Your task" className="pointer-events-auto flex max-h-[55vh] flex-col gap-1 overflow-y-auto border border-line bg-surface/92 px-3 py-2 text-sm" data-lenis-prevent>
      <p><b>Goal:</b> {task.goal}</p>
      <p><b className="text-accent">Next:</b> {task.next}</p>
      {!!task.missed?.length && <MissedCalls missed={task.missed} />}
      {full && (
        <>
          {task.happened && <p><b>What happened:</b> {task.happened}</p>}
          {task.careful && <p><b>Be careful:</b> {task.careful}</p>}
          {task.items && <ul aria-label="Done and left">{task.items.map((i) => <li key={i.name} className={i.ok ? 'text-good' : ''}>{i.ok ? '✓' : '○'} {i.name}</li>)}</ul>}
        </>
      )}
      <button type="button" aria-expanded={full} onClick={() => setFull(!full)} className="link cursor-pointer self-start">{full ? 'Show less' : 'Full task'} <kbd>{keyName('j')}</kbd></button>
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
export function Sheet({ label, title, size = 'narrow', children }: { label: string; title?: ReactNode; size?: 'narrow' | 'broad' | 'wide'; children: ReactNode }) {
  return (
    <section aria-label={label} className={cn('absolute flex flex-col gap-3 border border-line bg-surface',
      size === 'wide' ? 'inset-4 overflow-hidden p-4' : 'top-1/2 left-1/2 max-h-[88%] -translate-x-1/2 -translate-y-1/2 overflow-y-auto p-5',
      size === 'narrow' && 'w-[min(34rem,92%)]', size === 'broad' && 'w-[min(46rem,94%)]')}>
      {title && <h2 className="font-serif text-xl font-semibold">{title}</h2>}
      {children}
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
