import { WhatIsChecked } from '../components/Written'
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import CaseDebrief from '../components/CaseDebrief'
import { BoardEditor, useBoard } from '../components/EvidenceBoard'
import LogExplorer from '../components/LogExplorer'
import SessionControls from '../components/SessionControls'
import { Celebration } from '../components/visuals'
import { Alert, Badge, Button, Difficulty, Loading, Meter, cn } from '../components/ui'
import { post, useApi, type Attempt } from '../lib/api'
import { stamp, type Case, type Question } from '../lib/investigation'
import { usePrefs } from '../lib/prefs'
import { Saved, Step, Timer, worksheetWidths } from './AttemptPage'

const formats: Record<string, string> = {
  ipAddress: 'IP address, e.g. 10.0.0.5', account: 'Account name, e.g. jsmith', integer: 'A number, e.g. 12', host: 'Computer name, e.g. SRV-01', text: 'Exactly as the logs show it',
}

/** The worksheet for an investigation beside its logs. Grading compares answers with Veyra's record of the incident. */
export default function InvestigationPage({ attempt, onChanged, reload }: { attempt: Attempt; onChanged: (next: Attempt) => void; reload: () => void }) {
  // An abandoned investigation's files are deleted, so there is nothing to ask for.
  const gone = attempt.status === 'abandoned'
  if (gone) {
    return (
      <main id="main" className="mx-auto max-w-3xl p-8">
        <h1 className="font-serif text-2xl font-semibold">{attempt.title}</h1>
        <p className="mt-2 text-muted">You stopped this investigation, and its logs were deleted.</p>
        <Button asChild className="mt-4"><Link to="/soc?view=investigations">Back to investigations</Link></Button>
      </main>
    )
  }
  return <Open attempt={attempt} onChanged={onChanged} reload={reload} />
}

function Open({ attempt, onChanged, reload }: { attempt: Attempt; onChanged: (next: Attempt) => void; reload: () => void }) {
  const { data, error, setData } = useApi<Case>(`/api/investigations/${attempt.id}`)
  const draft = `veyralabs.investigation.${attempt.id}`
  const [answers, setAnswers] = useState<Record<string, string>>(() => {
    try { return JSON.parse(localStorage.getItem(draft) ?? '{}') } catch { return {} }
  })
  const free = !!attempt.writingOptional
  const [hypothesis, setHypothesis] = useState(attempt.hypothesis)
  const [explanation, setExplanation] = useState(() => localStorage.getItem(`veyralabs.draft.${attempt.id}`) ?? '')
  const [busy, setBusy] = useState('')
  const [failure, setFailure] = useState('')
  const [celebrate, setCelebrate] = useState(false)
  const [graded, setGraded] = useState(false)
  const navigate = useNavigate()
  const { prefs } = usePrefs()
  const board = useBoard(attempt.id)
  if (!data) return <Loading error={error} />

  const active = attempt.status === 'active'
  const answer = (id: string, value: string) => setAnswers((current) => {
    const next = { ...current, [id]: value }
    localStorage.setItem(draft, JSON.stringify(next))
    return next
  })
  const run = async (name: string, action: () => Promise<void>) => {
    setBusy(name)
    setFailure('')
    try { await action() }
    catch (e) { setFailure((e as Error).message) }
    finally { setBusy('') }
  }
  const submit = () => run('submit', async () => {
    const next = await post<Attempt>(`/api/investigations/${attempt.id}/submit`, { answers, explanation })
    onChanged(next)
    setGraded(true)
    if (next.debrief?.card.resolved) setCelebrate(true)
  })
  const hint = (q: Question) => run('hint', async () => {
    setData(await post<Case>(`/api/investigations/${attempt.id}/hints`, { questionId: q.id }))
    reload()
  })
  const again = () => run('again', async () => {
    const next = await post<Attempt>('/api/investigations', { id: attempt.exerciseId })
    navigate(`/attempts/${next.id}`)
  })
  const picks = active ? data.questions.map((question, i) => ({ question, number: i + 1, value: answers[question.id] ?? '' }))
    .filter((p) => p.question.type === 'recordSelection') : []
  const answered = data.questions.filter((q) => answers[q.id]?.trim()).length

  return (
    <main id="main" className="flex flex-col lg:h-[calc(100vh-var(--masthead)-1px)] lg:min-h-[600px] lg:flex-row">
      {celebrate && <Celebration />}
      <section aria-label="Worksheet" className={cn('relative min-h-0 bg-surface px-5 py-6 sm:px-7 lg:shrink-0 lg:overflow-y-auto lg:border-line',
        worksheetWidths[prefs.worksheetWidth], prefs.worksheetSide === 'right' ? 'lg:order-last lg:border-l' : 'lg:border-r')}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <Difficulty level={attempt.difficulty} />
          <Badge>Investigation</Badge>
          {active ? prefs.showTimer && <Timer since={attempt.startedAt} /> : <Badge className="ml-auto capitalize">{attempt.status === 'completed' ? 'Submitted' : attempt.status}</Badge>}
        </div>
        <h1 className="mt-3 font-serif text-2xl leading-tight font-semibold">{attempt.title}</h1>
        <div className="mt-4 border-y border-ink py-4">
          <p className="label mb-1">The request</p>
          <p className="reading">{data.briefing}</p>
          <p className="mt-2 text-sm text-muted">
            {data.organization} ({data.domain}). {data.records.toLocaleString()} records over {data.days} days from {stamp(data.windowStart)} UTC.
            Business hours are {data.timeZone}. All of it is made up.
          </p>
        </div>

        <CaseDebrief attempt={attempt} fresh={graded} onChanged={onChanged} reload={reload} board={{ pins: board.pins, stages: data.stages }} />

        {active && (
          <ol className="mt-6">
            <li className="mb-5"><WhatIsChecked what="your answers, against the record" /></li>
            <Step number={1} done={!!attempt.hypothesis} title="Form a hypothesis" htmlFor="hypothesis"
              help={'After a first look, what do you suspect?' + (free ? ' Optional.' : ' Required before the first hint.')}>
              <Saved id={`attempt.${attempt.id}.hypothesis`} saved={attempt.hypothesis}>
              <textarea id="hypothesis" rows={3} value={hypothesis} onChange={(e) => setHypothesis(e.target.value)} placeholder="I think … happened, because the logs show …" />
              <p className="text-sm text-muted">{free ? 'At least 20 characters if you save one.' : 'At least 20 characters.'}</p>
              <Button size="sm" variant="secondary" className="mt-2" disabled={!!busy || hypothesis.trim().length < 20 || hypothesis === attempt.hypothesis}
                onClick={() => run('hypothesis', async () => onChanged(await post<Attempt>(`/api/attempts/${attempt.id}/hypothesis`, { text: hypothesis })))}>
                {attempt.hypothesis && hypothesis === attempt.hypothesis ? 'Saved' : 'Save hypothesis'}
              </Button>
              </Saved>
            </Step>

            <Step number={2} done={answered === data.questions.length} title="Answer from the evidence" help={`${answered} of ${data.questions.length} answered. Each hint takes 10 points off.`}>
              <Meter value={(answered / data.questions.length) * 100} label="Questions answered" className="mb-4" />
              {!free && !attempt.hypothesis && data.questions.some((q) => q.hintCount > 0) && <p className="mb-3 text-sm text-muted">To unlock hints, save a hypothesis in step 1.</p>}
              <ol className="space-y-4">
                {data.questions.map((q, i) => (
                  <li key={q.id}>
                    <label htmlFor={q.id} className="block font-semibold">{i + 1}. {q.prompt}</label>
                    {q.options.length > 0 ? (
                      <select id={q.id} className="mt-1" value={answers[q.id] ?? ''} onChange={(e) => answer(q.id, e.target.value)}>
                        <option value="">Choose…</option>
                        {q.options.map((o) => <option key={o.id} value={o.id}>{o.text}</option>)}
                      </select>
                    ) : q.type === 'recordSelection' ? (
                      <p id={q.id} className="mt-1 text-sm text-muted">
                        {answers[q.id] ? <>Record <span className="font-mono">{answers[q.id]}</span> chosen. <button type="button" className="link cursor-pointer" onClick={() => answer(q.id, '')}>Clear</button></>
                          : 'Open a record in the logs and choose “Use as answer”.'}
                      </p>
                    ) : (
                      <input id={q.id} className="mt-1" placeholder={formats[q.type]} maxLength={500} value={answers[q.id] ?? ''} onChange={(e) => answer(q.id, e.target.value)} />
                    )}
                    {q.hints.map((h) => <p key={h} className="note appear mt-1.5 text-sm [--note:var(--accent)]">{h}</p>)}
                    {q.hints.length < q.hintCount && (
                      <Button size="sm" variant="ghost" className="px-0" disabled={!!busy || (!free && !attempt.hypothesis)} onClick={() => hint(q)}
                        title={free || attempt.hypothesis ? undefined : 'Save a hypothesis first'}>
                        {q.hints.length ? 'Another hint' : 'Hint'}
                      </Button>
                    )}
                  </li>
                ))}
              </ol>
            </Step>

            <Step number={3} done={board.pins.length > 0 && board.pins.every((p) => p.stage)} title="Pin your evidence"
              help="Pin what an intruder did and say what each record shows. If you find no intruder, leave it empty. Checked after you submit; your score stays the same.">
              <BoardEditor board={board} stages={data.stages} />
            </Step>

            <Step number={4} title="Explain and submit" htmlFor="explanation" help="What happened, and which records show it?" last>
              <textarea id="explanation" rows={5} value={explanation} onChange={(e) => { setExplanation(e.target.value); localStorage.setItem(`veyralabs.draft.${attempt.id}`, e.target.value) }} placeholder="What happened, in what order, and which records show it" />
              <p className="text-sm text-muted">{free ? 'Optional.' : 'At least 20 characters.'}</p>
              <Button className="mt-2" disabled={!!busy || (!free && explanation.trim().length < 20)} onClick={submit}>
                {busy === 'submit' ? <><Loader2 size={16} className="animate-spin" /> Grading…</> : 'Submit my conclusions'}
              </Button>
            </Step>
          </ol>
        )}

        <div className="mt-6 space-y-3 empty:hidden">
          <Alert>{failure}</Alert>
          {active && <p className="text-sm text-muted">This investigation is kept on this computer. Your unsent answers are kept in this browser.</p>}
          <div className="flex flex-wrap gap-2">
            <SessionControls attempt={attempt} onChanged={onChanged} />
            {!active && (
              <>
                <Button disabled={!!busy} onClick={again}>New variation</Button>
                <Button asChild variant="ghost"><Link to="/soc?view=investigations">Back to investigations</Link></Button>
              </>
            )}
          </div>
        </div>
      </section>

      <section aria-label="Logs" className="h-[36rem] min-w-0 bg-surface lg:h-auto lg:flex-1">
        <LogExplorer explain={{ attemptId: attempt.id }} url={`/api/investigations/${attempt.id}/logs`} sources={data.sources} hosts={data.hosts} alert={data.alert}
          actions={(event) => <>
            {active && (
              <Button size="sm" variant="secondary" className="mt-2 mr-2" disabled={board.full && !board.has(event.id)} onClick={() => board.has(event.id) ? board.remove(event.id) : board.pin(event)}>
                {board.has(event.id) ? 'Remove from board' : 'Add to board'}
              </Button>
            )}
            {picks.map((p) => (
            <Button key={p.question.id} size="sm" variant="secondary" className="mt-2 mr-2" disabled={p.value === event.id} onClick={() => answer(p.question.id, event.id)}>
              {p.value === event.id ? `Chosen for question ${p.number}` : `Use as answer ${p.number}`}
            </Button>
            ))}
          </>} />
      </section>
    </main>
  )
}
