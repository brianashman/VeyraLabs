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
 * The current ticket at the top left, one line until T opens it. H reveals a hint and C checks the fix, without
 * leaving the view.
 */
export default function HudTicket({ servers, current, onPick, open, setOpen, covered, allWell }: {
  servers: Server[]; current: Server; onPick: (name: string) => void; open: boolean; setOpen: (open: boolean) => void
  covered: boolean; allWell: string
}) {
  // Second tickets: a server taken down, or one that came back broken.
  const tickets = servers.flatMap((s) => (s.ticket ? [{ name: s.name, ticket: s.ticket }] : []))
  const [note, setNote] = useState('')
  const [armed, setArmed] = useState(false)
  // What came back from asking for a hint, by attempt: the rack's own copy does not hear of it.
  const [asked, setAsked] = useState<Record<string, Attempt>>({})
  const { name, attempt, healthy, real } = current
  const hints = (asked[attempt?.id ?? ''] ?? attempt)?.hints ?? []
  const left = attempt?.status === 'active' ? attempt.hintCount - hints.length : 0
  const shut = () => { setOpen(false); setArmed(false); setNote('') }

  useEffect(() => { setNote(''); setArmed(false) }, [name, attempt?.id])
  // Beside the one line, an answer is only there for a while.
  useEffect(() => {
    if (open || !note) return
    const away = setTimeout(() => setNote(''), 8000)
    return () => clearTimeout(away)
  }, [open, note])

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
    if (key === 't') { if (open) shut(); else setOpen(true) }
    else if (key === 'escape') shut()
    else if (key === 'h') void hint()
    else if (key === 'c') void check()
    else if (open && servers[Number(key) - 1]) onPick(servers[Number(key) - 1].name)
  })

  if (covered) return null
  const mark = healthy
    ? <Check size={15} strokeWidth={3} aria-hidden className="shrink-0 text-good" />
    : <TriangleAlert size={15} aria-hidden className="shrink-0 text-warn" />
  const action = 'flex cursor-pointer items-center gap-1.5 text-muted hover:text-ink'
  const place = 'night-hud absolute top-5 left-6'
  // A click here leaves the keys with the view, so walking carries on.
  const hold = (e: React.MouseEvent) => e.preventDefault()

  if (!open) {
    const well = servers.every((s) => s.healthy)
    return (
      <section aria-label="Current ticket" onMouseDown={hold} className={cn(place, 'flex max-w-[min(40rem,calc(100%-3rem))] flex-col items-start gap-3')}>
        <button type="button" aria-expanded={false} onClick={() => setOpen(true)} className="hud-veil flex max-w-full cursor-pointer items-center gap-2 text-left whitespace-nowrap">
          {well ? <><Check size={15} strokeWidth={3} aria-hidden className="text-good" /> <span className="truncate">{allWell}</span></> : (
            <>
              {mark}
              <span className="font-mono font-semibold">{name}</span>
              <span className="truncate font-semibold">{healthy ? 'Fixed: write it up' : attempt?.title ?? capital(real.trouble)}</span>
              <kbd>T</kbd>
            </>
          )}
        </button>
        <p role="status" className={note ? 'hud-veil' : 'sr-only'}>{note}</p>
        <ul aria-label="New tickets" aria-live="polite" className={tickets.length ? 'hud-veil hud-small flex flex-col gap-1' : 'sr-only'}>
          {tickets.map((t) => <li key={t.name} className="flex items-center gap-2"><TriangleAlert size={13} aria-hidden className="text-warn" /> {t.ticket}</li>)}
        </ul>
      </section>
    )
  }
  return (
    <section aria-label="Current ticket" onMouseDown={hold} className={cn(place, 'flex max-h-[calc(100%-8rem)] w-[min(32rem,calc(100%-3rem))] flex-col gap-4 overflow-y-auto rounded-lg bg-surface/96 px-6 py-5 shadow-[0_8px_40px_rgb(0_0_0/0.55)]')}>
      <div>
        <p className="hud-small flex items-center gap-2 text-muted">{mark} <span className="font-mono font-semibold text-ink">{name}</span> {healthy ? real.well : real.trouble}</p>
        <h2 className="hud-title mt-1">{attempt?.title ?? `${capital(real.thing)} on ${name}`}</h2>
      </div>
      {current.ticket && <p className="font-semibold text-warn">{current.ticket}</p>}
      {attempt && <p className="leading-relaxed">{attempt.ticket}</p>}
      <p className="text-muted">{next(current)}</p>
      {hints.length > 0 && (
        <ol aria-label="Hints" className="flex flex-col gap-2">
          {hints.map((h) => <li key={h.level}><span className="font-semibold text-accent">Hint {h.level}.</span> {h.text}</li>)}
        </ol>
      )}
      <p role="status" className={note ? 'font-semibold' : 'sr-only'}>{note}</p>
      <div className="hud-small flex flex-wrap items-center gap-x-5 gap-y-2">
        <button type="button" aria-expanded onClick={shut} className={action}><kbd>T</kbd> Close</button>
        {left > 0 && <button type="button" onClick={() => void hint()} className={action}><kbd>H</kbd> Hint {hints.length + 1} of {attempt!.hintCount}</button>}
        {attempt?.status === 'active' && <button type="button" onClick={() => void check()} className={action}><kbd>C</kbd> Check my fix</button>}
      </div>
      <div role="group" aria-label="Servers" className="hud-small flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-3">
        {servers.map((s, i) => (
          <button key={s.name} type="button" aria-pressed={s.name === name} onClick={() => onPick(s.name)}
            className={cn('flex cursor-pointer items-center gap-1.5 border-b-2 pb-0.5', s.name === name ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink')}>
            <span aria-hidden className="text-muted">{i + 1}</span> <span className="font-mono">{s.name}</span>
            {!s.healthy && <span role="img" aria-label="needs you" className="h-1.5 w-1.5 rounded-full bg-warn" />}
          </button>
        ))}
      </div>
    </section>
  )
}
