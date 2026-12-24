import { Check, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { cn } from '../components/ui'
import { post, request, type Attempt } from '../lib/api'
import { useKeys } from './hudKeys'
import type { Server } from './useServer'

const capital = (text: string) => text[0].toUpperCase() + text.slice(1)

/** What to do next with a server. */
function next(server: Server) {
  const { name, attempt, healthy, real } = server
  if (!attempt) return `Use the ${name} rack to open its terminal.`
  if (attempt.status !== 'active') return 'Written up and scored.'
  return healthy ? `It is ${real.well} again. Write up the cause to have it scored.` : `Find the fault and fix it in ${name}'s terminal.`
}

/**
 * The current ticket at the top left. T opens it, H reveals a hint and C checks the fix, without leaving the view.
 * After a while with nothing new it shrinks to one line.
 */
export default function HudTicket({ servers, current, onPick, covered, allWell }: {
  servers: Server[]; current: Server; onPick: (name: string) => void; covered: boolean; allWell: string
}) {
  const [open, setOpen] = useState(false)
  const [settled, setSettled] = useState(false)
  const [note, setNote] = useState('')
  const [armed, setArmed] = useState(false)
  // What came back from asking for a hint, by attempt: the rack's own copy does not hear of it.
  const [asked, setAsked] = useState<Record<string, Attempt>>({})
  const down = servers.filter((s) => !s.healthy).length
  const { name, attempt, healthy, real } = current
  const hinted = asked[attempt?.id ?? ''] ?? attempt
  const hints = hinted?.hints ?? []
  const left = attempt?.status === 'active' ? attempt.hintCount - hints.length : 0

  useEffect(() => { setNote(''); setArmed(false) }, [name, attempt?.id])
  useEffect(() => {
    setSettled(false)
    const later = setTimeout(() => setSettled(true), 12000)
    return () => clearTimeout(later)
  }, [name, healthy, attempt?.id, open, note])

  const check = async () => {
    setArmed(false)
    if (!attempt) return setNote(`There is nothing to check yet. Open ${name}'s terminal first.`)
    setNote(`Checking ${name}…`)
    try {
      const found = await request<{ healthy: boolean }>(`/api/attempts/${attempt.id}/health`)
      setNote(found.healthy ? `${name} passes: it is ${real.well}.` : `Not yet: ${name} is still ${real.trouble}.`)
    } catch (e) {
      setNote((e as Error).message)
    }
  }
  const hint = async () => {
    setOpen(true)
    if (!attempt) return setNote(`Open ${name}'s terminal first.`)
    if (left <= 0) return setNote('There are no more hints.')
    // It costs points, so one key press only asks whether to.
    if (!armed) {
      setArmed(true)
      return setNote(`Press H again for hint ${hints.length + 1} of ${attempt.hintCount}. It takes 10 points off.`)
    }
    setArmed(false)
    try {
      const found = await post<Attempt>(`/api/attempts/${attempt.id}/hints`)
      setAsked((all) => ({ ...all, [attempt.id]: found }))
      setNote('')
    } catch (e) {
      setNote((e as Error).message)
    }
  }

  useKeys((key) => {
    // An open screen shows all this itself.
    if (covered) return
    if (key === 't') { setOpen(!open); setArmed(false); setNote('') }
    else if (key === 'escape') { setOpen(false); setArmed(false); setNote('') }
    else if (key === 'h') void hint()
    else if (key === 'c') void check()
    else if (open && servers[Number(key) - 1]) onPick(servers[Number(key) - 1].name)
  })

  const small = settled && !open && !note
  const action = 'flex cursor-pointer items-center gap-1.5 py-0.5 text-muted hover:text-ink'
  if (covered) return null
  if (down === 0 && !open && !note) {
    return (
      <div className={cn('night-hud pointer-events-none absolute top-4 left-4 flex max-w-sm items-center gap-2 border border-l-3 border-line border-l-good bg-surface/90 px-3 py-1.5 text-sm night-fade sm:left-6', settled && 'opacity-55')}>
        <Check size={14} strokeWidth={3} aria-hidden className="text-good" /> {allWell}
      </div>
    )
  }
  return (
    // A click here leaves the keys with the view, so walking carries on.
    <section aria-label="Current ticket" onMouseDown={(e) => e.preventDefault()} className={cn('night-hud absolute top-4 left-4 max-h-[calc(100%-9rem)] w-[min(24rem,calc(100%-2rem))] overflow-y-auto border border-l-3 border-line bg-surface/90 px-3 py-1.5 text-sm sm:left-6', healthy ? 'border-l-good' : 'border-l-warn', small && 'w-auto')}>
      <p className="flex items-center gap-1.5 font-semibold">
        {healthy ? <Check size={14} strokeWidth={3} aria-hidden className="text-good" /> : <TriangleAlert size={14} aria-hidden className="text-warn" />}
        <span className="font-mono">{name}</span>
        <span className="font-normal">{healthy ? real.well : real.trouble}</span>
        {small && <span className="ml-2 font-normal text-muted"><kbd>T</kbd> ticket{down > 1 && ` · ${down} open`}</span>}
      </p>
      {!small && (
        <>
          <h2 className="mt-0.5 font-serif text-lg leading-snug font-semibold">{attempt?.title ?? `${capital(real.thing)} on ${name}`}</h2>
          {open && attempt && <p className="mt-1 leading-snug">{attempt.ticket}</p>}
          <p className="text-muted">{next(current)}</p>
          {open && hints.length > 0 && (
            <ol aria-label="Hints" className="mt-2 flex flex-col gap-1 border-t border-line pt-2">
              {hints.map((h) => <li key={h.level}><span className="font-semibold">Hint {h.level}.</span> {h.text}</li>)}
            </ol>
          )}
          <p role="status" className={note ? 'mt-2 border-t border-line pt-2 font-semibold' : 'sr-only'}>{note}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-1">
            <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={action}><kbd>T</kbd> {open ? 'Less' : 'Ticket'}</button>
            {left > 0 && <button type="button" onClick={() => void hint()} className={action}><kbd>H</kbd> Hint {hints.length + 1}/{attempt!.hintCount}</button>}
            {attempt?.status === 'active' && <button type="button" onClick={() => void check()} className={action}><kbd>C</kbd> Check my fix</button>}
          </div>
          {open && (
            <div role="group" aria-label="Servers" className="mt-1 flex flex-wrap gap-1">
              {servers.map((s, i) => (
                <button key={s.name} type="button" aria-pressed={s.name === name} onClick={() => onPick(s.name)}
                  className={cn('flex cursor-pointer items-center gap-1 border px-1.5 py-0.5', s.name === name ? 'border-accent' : 'border-line text-muted hover:text-ink')}>
                  <kbd>{i + 1}</kbd> <span className="font-mono">{s.name}</span>
                  {!s.healthy && <TriangleAlert size={12} aria-label="needs you" className="text-warn" />}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  )
}
