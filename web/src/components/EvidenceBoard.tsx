import { Check, Minus, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { post } from '../lib/api'
import { stamp, type LogEvent } from '../lib/investigation'
import { Alert, Button, cn } from './ui'

export interface Pin { record: string; time: string; host: string; summary: string; stage: string }
interface BoardCheck { pins: { record: string; verdict: 'right' | 'other' | 'notPart'; shows: string }[]; missed: string[]; steps: number }

// Every case offers every stage, so the list says nothing about what happened in this one.
const stages = [
  ['reach', 'Got through from outside'], ['guess', 'Guessed passwords'], ['signin', 'Signed in'], ['look', 'Looked around'],
  ['callhome', 'Called out'], ['persist', 'Left a way back in'], ['cover', 'Covered their tracks'],
] as const

/** The records a learner has pinned, kept in this browser like their unsent answers. */
export function useBoard(attemptId: string) {
  const key = `veyralabs.board.${attemptId}`
  const [pins, setPins] = useState<Pin[]>(() => {
    try { return JSON.parse(localStorage.getItem(key) ?? '[]') } catch { return [] }
  })
  const change = (next: (current: Pin[]) => Pin[]) => setPins((current) => {
    const value = next(current)
    localStorage.setItem(key, JSON.stringify(value))
    return value
  })
  return {
    pins,
    has: (id: string) => pins.some((p) => p.record === id),
    pin: (e: LogEvent) => change((current) => [...current, { record: e.id, time: e.time, host: e.host, summary: e.summary, stage: '' }]
      .sort((a, b) => a.time.localeCompare(b.time))),
    label: (id: string, stage: string) => change((current) => current.map((p) => p.record === id ? { ...p, stage } : p)),
    remove: (id: string) => change((current) => current.filter((p) => p.record !== id)),
  }
}

type Board = ReturnType<typeof useBoard>

/** The pinned records as a timeline, each with what the learner says it shows. */
export function BoardEditor({ board }: { board: Board }) {
  if (board.pins.length === 0)
    return <p className="font-serif text-muted italic">Nothing pinned yet. Open a record in the logs and choose “Add to board”.</p>
  return (
    <ol className="border-l-2 border-line">
      {board.pins.map((p, i) => (
        <li key={p.record} className="appear relative mb-3 pl-4">
          <span aria-hidden className="absolute top-1.5 -left-[5px] size-2 bg-accent" />
          <p className="font-mono text-xs text-muted">{stamp(p.time)} · {p.host}</p>
          <p className="break-words">{p.summary}</p>
          <div className="mt-1 flex items-center gap-2">
            <select aria-label={`What record ${i + 1} shows`} className="min-w-0 flex-1" value={p.stage} onChange={(e) => board.label(p.record, e.target.value)}>
              <option value="">This shows…</option>
              {stages.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
            </select>
            <Button size="sm" variant="ghost" className="px-1" aria-label={`Remove record ${i + 1}`} onClick={() => board.remove(p.record)}>Remove</Button>
          </div>
        </li>
      ))}
    </ol>
  )
}

const marks = {
  right: { Icon: Check, tone: 'text-good', name: 'Matches' },
  other: { Icon: Minus, tone: 'text-warn', name: 'Part of it, shows something else' },
  notPart: { Icon: X, tone: 'text-bad', name: 'Not part of the intrusion' },
}

/** After submitting: each pin against the record of what happened, and the steps the board leaves out. */
export function BoardResult({ attemptId, board }: { attemptId: string; board: Board }) {
  const [check, setCheck] = useState<BoardCheck>()
  const [error, setError] = useState('')
  useEffect(() => {
    post<BoardCheck>(`/api/attempts/${attemptId}/board`, { pins: board.pins.map((p) => ({ record: p.record, stage: p.stage })) })
      .then(setCheck, (e: Error) => setError(e.message))
    // The board is fixed once the work is submitted.
  }, [attemptId]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!check) return <Alert>{error}</Alert>
  return (
    <section aria-label="Your evidence board" className="appear mt-7">
      <h3 className="font-serif text-lg font-semibold">Your evidence board</h3>
      <p className="text-muted">
        {board.pins.length === 0 ? 'You pinned no records. ' : ''}
        Your board shows {check.steps - check.missed.length} of {check.steps} steps of the intrusion. It does not change your score.
      </p>
      <ol className="mt-2">
        {board.pins.map((p) => {
          const found = check.pins.find((c) => c.record === p.record)
          if (!found) return null
          const { Icon, tone, name } = marks[found.verdict]
          return (
            <li key={p.record} className="flex gap-2.5 border-b border-line py-2">
              <Icon size={18} strokeWidth={3} aria-label={name} className={cn('mt-0.5 shrink-0', tone)} />
              <div className="min-w-0 break-words">
                <p className="font-mono text-xs text-muted">{stamp(p.time)} · {p.host}</p>
                <p>{p.summary}</p>
                <p className="text-sm text-muted">You: {stages.find(([id]) => id === p.stage)?.[1] ?? 'no label'}</p>
                {found.verdict !== 'right' && <p className="text-sm">{found.shows ? <>It shows: <b>{found.shows}</b></> : name}</p>}
              </div>
            </li>
          )
        })}
      </ol>
      {check.missed.length > 0 && <p className="mt-2 text-sm">Not on your board: <b>{check.missed.join(', ')}</b>.</p>}
    </section>
  )
}
