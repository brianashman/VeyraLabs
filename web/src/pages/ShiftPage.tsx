import { Loader2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import AskModel from '../components/AskModel'
import CaseDebrief from '../components/CaseDebrief'
import LogExplorer from '../components/LogExplorer'
import SessionControls from '../components/SessionControls'
import { Alert, Badge, Button, Difficulty, Loading, cn } from '../components/ui'
import { Celebration } from '../components/visuals'
import { post, request, useApi, type Attempt } from '../lib/api'
import { stamp, type LogEvent } from '../lib/investigation'
import { usePrefs } from '../lib/prefs'
import { optionsOf, saved, workOf, type CaseSheet, type Alert as QueueAlert, type Sheet, type Shift, type Verdict, type Work } from '../lib/soc'
import { Timer, worksheetWidths } from './AttemptPage'

const said: Record<Verdict, string> = { '': 'Open', escalate: 'Escalated', close: 'Closed' }

/** A shift on the alert queue: the queue and the learner's notes beside the logs of the alert being worked. */
/** The most records one company's timeline keeps, as the server does. */
const MOST_PINS = 40

export default function ShiftPage({ attempt, onChanged, reload }: { attempt: Attempt; onChanged: (next: Attempt) => void; reload: () => void }) {
  // A stopped shift's files are deleted, so there is nothing to ask for.
  if (attempt.status === 'abandoned') {
    return (
      <main id="main" className="mx-auto max-w-3xl p-8">
        <h1 className="font-serif text-2xl font-semibold">{attempt.title}</h1>
        <p className="mt-2 text-muted">You stopped this shift, and its logs were deleted.</p>
        <Button asChild className="mt-4"><Link to="/soc">Back to the alert queue</Link></Button>
      </main>
    )
  }
  return <Loaded attempt={attempt} onChanged={onChanged} reload={reload} />
}

function Loaded(props: { attempt: Attempt; onChanged: (next: Attempt) => void; reload: () => void }) {
  const { data, error } = useApi<Shift>(`/api/soc/shifts/${props.attempt.id}`)
  if (!data) return <Loading error={error} />
  return <Open shift={data} {...props} />
}

function Open({ shift: loaded, attempt, onChanged, reload }:
  { shift: Shift; attempt: Attempt; onChanged: (next: Attempt) => void; reload: () => void }) {
  // Replaced when a hint is taken. The learner's own work is held separately.
  const [shift, setShift] = useState(loaded)
  const url = `/api/soc/shifts/${attempt.id}`
  const active = attempt.status === 'active'
  const [work, setWork] = useState<Work>(() => workOf(shift))
  const [selected, setSelected] = useState(() => shift.alerts.find((a) => !a.verdict)?.id ?? shift.alerts[0].id)
  // Counts the times an alert's records were asked for, so the log search starts again from them.
  const [shown, setShown] = useState(0)
  const [explanation, setExplanation] = useState(() => localStorage.getItem(`veyralabs.draft.${attempt.id}`) ?? '')
  const [busy, setBusy] = useState('')
  const [failure, setFailure] = useState('')
  const [celebrate, setCelebrate] = useState(false)
  const [graded, setGraded] = useState(false)
  const navigate = useNavigate()
  const { prefs } = usePrefs()
  const free = !!attempt.writingOptional

  // Work is saved shortly after each change, and at once when the page is left.
  const pending = useRef<Work | null>(null)
  const timer = useRef(0)
  const saving = useRef(Promise.resolve())
  const flush = () => {
    clearTimeout(timer.current)
    const next = pending.current
    pending.current = null
    // One save at a time, so an older one cannot land after a newer one.
    if (next) saving.current = saving.current.then(() => request(url, 'PUT', saved(next))).then(
      () => setFailure(''), (e: Error) => { pending.current ??= next; setFailure(`Not saved. ${e.message}`) })
    return saving.current
  }
  const leave = useRef(flush)
  leave.current = flush
  useEffect(() => () => { void leave.current() }, [])
  const change = (update: (current: Work) => Work) => setWork((current) => {
    const next = update(current)
    pending.current = next
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => void leave.current(), 600)
    return next
  })

  const alert = shift.alerts.find((a) => a.id === selected)!
  const company = shift.cases.find((c) => c.id === alert.caseId)!
  const decision = work.decisions[alert.id]
  const sheet = work.sheets[company.id]
  const escalated = shift.alerts.some((a) => a.caseId === company.id && work.decisions[a.id].verdict === 'escalate')
  const open = shift.alerts.filter((a) => !work.decisions[a.id].verdict).length

  const decide = (next: Partial<Work['decisions'][string]>) =>
    change((w) => ({ ...w, decisions: { ...w.decisions, [alert.id]: { ...w.decisions[alert.id], ...next } } }))
  const fill = (next: (sheet: Sheet) => Partial<Sheet>) =>
    change((w) => ({ ...w, sheets: { ...w.sheets, [company.id]: { ...w.sheets[company.id], ...next(w.sheets[company.id]) } } }))
  const pin = (event: LogEvent) => fill((s) => ({
    timeline: [...s.timeline, { pin: { record: event.id, note: '' }, event }].sort((a, b) => a.event.time.localeCompare(b.event.time)),
  }))
  const unpin = (record: string) => fill((s) => ({ timeline: s.timeline.filter((p) => p.pin.record !== record) }))

  const run = async (name: string, action: () => Promise<void>) => {
    setBusy(name)
    setFailure('')
    try { await action() }
    catch (e) { setFailure((e as Error).message) }
    finally { setBusy('') }
  }
  const hint = () => run('hint', async () => {
    await flush()
    setShift(await post<Shift>(`${url}/hints`, { alertId: alert.id }))
    reload()
  })
  const submit = () => run('submit', async () => {
    await flush()
    if (pending.current) throw new Error('Your work could not be saved, so nothing was submitted.')
    const next = await post<Attempt>(`${url}/submit`, { explanation })
    onChanged(next)
    setGraded(true)
    if (next.debrief?.card.resolved) setCelebrate(true)
  })
  const again = () => run('again', async () => {
    const next = await post<Attempt>('/api/soc/shifts', { options: optionsOf(prefs) })
    navigate(`/attempts/${next.id}`)
  })

  return (
    <main id="main" className="flex flex-col lg:h-[calc(100vh-var(--masthead)-1px)] lg:min-h-[600px] lg:flex-row">
      {celebrate && <Celebration />}
      <section aria-label="Worksheet" className={cn('relative min-h-0 bg-surface px-5 py-6 sm:px-7 lg:shrink-0 lg:overflow-y-auto lg:border-line',
        worksheetWidths[prefs.worksheetWidth], prefs.worksheetSide === 'right' ? 'lg:order-last lg:border-l' : 'lg:border-r')}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <Difficulty level={attempt.difficulty} />
          <Badge>SOC shift</Badge>
          {active ? prefs.showTimer && <Timer since={attempt.startedAt} /> : <Badge className="ml-auto capitalize">{attempt.status === 'completed' ? 'Submitted' : attempt.status}</Badge>}
        </div>
        <h1 className="mt-3 font-serif text-2xl leading-tight font-semibold">{attempt.title}</h1>
        {active && (
          <p className="reading mt-3 border-y border-ink py-3">
            You look after {shift.cases.length} companies. For each alert, read the logs and either close it as a false alarm or
            escalate it. Report on whatever you escalate. All of it is made up.
          </p>
        )}

        {shift.story && <p className="reading mt-3 text-muted italic">{shift.story}</p>}

        <CaseDebrief attempt={attempt} fresh={graded} onChanged={onChanged} reload={reload} />

        <h2 className="mt-6 flex items-baseline justify-between border-b border-ink pb-1 font-serif text-lg font-semibold">
          Alert queue <span className="font-sans text-sm font-normal text-muted">{open ? `${open} of ${shift.alerts.length} open` : 'All decided'}</span>
        </h2>
        <ul>
          {shift.alerts.map((a) => (
            <QueueRow key={a.id} alert={a} organization={shift.cases.find((c) => c.id === a.caseId)!.organization}
              verdict={work.decisions[a.id].verdict} selected={a.id === selected} choose={() => { setSelected(a.id); setShown((n) => n + 1) }} />
          ))}
        </ul>

        <section aria-label={`Alert ${alert.id}`} className="mt-5">
          <h2 className="font-serif text-lg leading-snug font-semibold">{alert.id}. {alert.title}</h2>
          <p className="mt-1 text-sm text-muted">{alert.severity} severity · {company.organization} ({company.domain}) · {alert.host} · {stamp(alert.time)} UTC</p>
          <p className="reading mt-2">{alert.summary}</p>
          {alert.looks && <p className="mt-1 text-sm text-muted">The rule looks for: {alert.looks}</p>}
          {alert.search && <Button size="sm" variant="ghost" className="px-0" onClick={() => setShown((n) => n + 1)}>Show these records in the logs</Button>}
          {alert.hints.map((h) => <p key={h} className="note appear mt-1.5 text-sm [--note:var(--accent)]">{h}</p>)}
          {active && alert.hints.length < alert.hintCount && (
            <div>
              <Button size="sm" variant="ghost" className="px-0" disabled={!!busy} onClick={hint}>{alert.hints.length ? 'Another hint' : 'Hint'} (10 points)</Button>
            </div>
          )}
          {active && prefs.socAi && <AskModel key={alert.id} url={`${url}/alerts/${alert.id}/explain`} label="Explain this kind of alert" />}
          {active && (
            <>
              <div role="group" aria-label="Verdict" className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" aria-pressed={decision.verdict === 'escalate'} variant={decision.verdict === 'escalate' ? 'primary' : 'secondary'}
                  onClick={() => decide({ verdict: 'escalate' })}>Escalate</Button>
                <Button size="sm" aria-pressed={decision.verdict === 'close'} variant={decision.verdict === 'close' ? 'primary' : 'secondary'}
                  onClick={() => decide({ verdict: 'close' })}>Close as false alarm</Button>
              </div>
              <label className="mt-3 block text-sm font-semibold" htmlFor="reason">Why</label>
              <input id="reason" maxLength={500} value={decision.note} placeholder="What in the logs decided it"
                onChange={(e) => decide({ note: e.target.value })} />
            </>
          )}
          {!active && decision.note && <p className="mt-1 text-sm text-muted">Your reason: {decision.note}</p>}
        </section>

        <Timeline company={company} sheet={sheet} editable={active} fill={fill} unpin={unpin} />

        {escalated && (
          <Report company={company} sheet={sheet} editable={active} fill={fill} />
        )}

        {active && (
          <section aria-label="Hand over" className="mt-7 border-t border-ink pt-4">
            <label htmlFor="explanation" className="block font-serif text-lg font-semibold">Hand over the shift</label>
            <p className="text-sm text-muted">What should the next analyst know? Say what happened, to whom, and what you would do about it.</p>
            <textarea id="explanation" rows={5} className="mt-2" value={explanation} placeholder="At which company, what happened, and what to do now"
              onChange={(e) => { setExplanation(e.target.value); localStorage.setItem(`veyralabs.draft.${attempt.id}`, e.target.value) }} />
            <p className="text-sm text-muted">
              {open ? `Decide the ${open} open ${open === 1 ? 'alert' : 'alerts'} first.` : free ? 'Optional, and still good practice: a clear handover is part of the job.' : 'At least 20 characters.'}
            </p>
            {prefs.socAi && (!free || !!explanation.trim()) && <AskModel url={`${url}/report-check`} body={() => { void flush(); return { explanation } }} label="Ask my model to review the handover" />}
            <Button className="mt-2" disabled={!!busy || open > 0 || (!free && explanation.trim().length < 20)} onClick={submit}>
              {busy === 'submit' ? <><Loader2 size={16} className="animate-spin" /> Grading…</> : 'Submit the shift'}
            </Button>
          </section>
        )}

        <div className="mt-6 space-y-3 empty:hidden">
          <Alert>{failure}</Alert>
          {active && <p className="text-sm text-muted">Your verdicts, timelines and reports are saved on this computer as you go.</p>}
          <div className="flex flex-wrap gap-2">
            <SessionControls attempt={attempt} onChanged={onChanged} />
            {!active && (
              <>
                <Button disabled={!!busy} onClick={again}>{busy === 'again' ? <><Loader2 size={16} className="animate-spin" /> Generating the logs…</> : 'New shift'}</Button>
                <Button asChild variant="ghost"><Link to="/soc">Back to the alert queue</Link></Button>
              </>
            )}
          </div>
        </div>
      </section>

      <section aria-label="Logs" className="flex h-[36rem] min-w-0 flex-col bg-surface lg:h-auto lg:flex-1">
        <p className="border-b border-line px-3 py-1.5 text-sm text-muted">
          Logs of <b className="text-ink">{company.organization}</b>: {company.records.toLocaleString()} records over {company.days} days
          from {stamp(company.windowStart)} UTC. Business hours are {company.timeZone}.
        </p>
        <div className="min-h-0 flex-1">
          <LogExplorer key={`${alert.id}.${shown}`} url={`${url}/cases/${company.id}/logs`} sources={company.sources} hosts={company.hosts}
            explain={{ attemptId: attempt.id, caseId: company.id }}
            initial={alert.search ? { eventId: alert.search.eventId ? String(alert.search.eventId) : '', text: alert.search.text } : undefined}
            actions={active ? (event) => sheet.timeline.some((p) => p.pin.record === event.id)
              ? <Button size="sm" variant="secondary" className="mt-2" onClick={() => unpin(event.id)}>Remove from the timeline</Button>
              : sheet.timeline.length >= MOST_PINS
                ? <p className="mt-2 text-sm text-muted">This timeline is full at {MOST_PINS} records. Remove one to add another.</p>
                : <Button size="sm" variant="secondary" className="mt-2" onClick={() => pin(event)}>Add to the timeline</Button>
              : undefined} />
        </div>
      </section>
    </main>
  )
}

function QueueRow({ alert, organization, verdict, selected, choose }:
  { alert: QueueAlert; organization: string; verdict: Verdict; selected: boolean; choose: () => void }) {
  return (
    <li className="border-b border-line">
      <button type="button" aria-current={selected || undefined} onClick={choose}
        className={cn('grid w-full cursor-pointer grid-cols-[1.5rem_minmax(0,1fr)_auto] gap-2 border-l-3 py-2 pl-2 text-left hover:bg-sunk',
          selected ? 'border-accent bg-sunk' : 'border-transparent')}>
        <span className="tabular-nums text-muted">{alert.id}</span>
        <span className="min-w-0">
          <span className="block leading-snug font-semibold">{alert.title}</span>
          <span className="block truncate text-sm text-muted">{alert.severity} · {organization}</span>
        </span>
        <span className={cn('pr-2 text-sm', verdict ? 'font-semibold' : 'text-muted')}>{said[verdict]}</span>
      </button>
    </li>
  )
}

function Timeline({ company, sheet, editable, fill, unpin }: {
  company: CaseSheet; sheet: Sheet; editable: boolean; fill: (next: (s: Sheet) => Partial<Sheet>) => void; unpin: (record: string) => void
}) {
  return (
    <section aria-label="Timeline" className="mt-6">
      <h3 className="label border-b border-line pb-1">Timeline for {company.organization}</h3>
      {sheet.timeline.length === 0 && (
        <p className="mt-2 text-sm text-muted">{editable ? 'Open a record in the logs and add it here. Records stay in time order.' : 'You added no records.'}</p>
      )}
      <ol>
        {sheet.timeline.map((p) => (
          <li key={p.pin.record} className="border-b border-line py-2">
            <div className="flex items-start gap-2">
              <p className="min-w-0 flex-1 text-sm break-words">
                <span className="font-mono text-xs text-muted">{stamp(p.event.time)}</span> {p.event.host}: {p.event.summary}
              </p>
              {editable && (
                <button type="button" aria-label="Remove from the timeline" className="cursor-pointer text-muted hover:text-ink" onClick={() => unpin(p.pin.record)}>
                  <X size={15} aria-hidden />
                </button>
              )}
            </div>
            {editable ? (
              <input aria-label={`Note on the record at ${stamp(p.event.time)}`} className="mt-1" maxLength={300} placeholder="What this shows" value={p.pin.note}
                onChange={(e) => fill((s) => ({ timeline: s.timeline.map((q) => q.pin.record === p.pin.record ? { ...q, pin: { ...q.pin, note: e.target.value } } : q) }))} />
            ) : p.pin.note && <p className="text-sm text-muted">{p.pin.note}</p>}
          </li>
        ))}
      </ol>
    </section>
  )
}

const fields = [
  { key: 'address', label: 'Where the intruder came from', example: 'IP address' },
  { key: 'account', label: 'Account they used', example: 'Account name' },
  { key: 'host', label: 'Computer affected', example: 'Computer name' },
] as const

function Report({ company, sheet, editable, fill }:
  { company: CaseSheet; sheet: Sheet; editable: boolean; fill: (next: (s: Sheet) => Partial<Sheet>) => void }) {
  return (
    <section aria-label="Incident report" className="mt-6">
      <h3 className="label border-b border-line pb-1">Incident report for {company.organization}</h3>
      {fields.map((f) => (
        <div key={f.key} className="mt-2">
          <label htmlFor={f.key} className="block text-sm font-semibold">{f.label}</label>
          <input id={f.key} maxLength={100} placeholder={f.example} disabled={!editable} value={sheet[f.key]}
            onChange={(e) => fill(() => ({ [f.key]: e.target.value }))} />
        </div>
      ))}
    </section>
  )
}
