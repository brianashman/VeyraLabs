import { Check, Loader2, X } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Fold } from '../components/disclosure'
import { ExplanationReview, TutorChat } from '../components/Debrief'
import LogExplorer from '../components/LogExplorer'
import SessionControls from '../components/SessionControls'
import { Celebration, Score, reveal } from '../components/visuals'
import { Alert, Badge, Button, Difficulty, Loading, Meter, cn } from '../components/ui'
import { post, skillName, useApi, type Attempt } from '../lib/api'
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
        <Button asChild className="mt-4"><Link to="/problems">Back to problems</Link></Button>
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
  const [hypothesis, setHypothesis] = useState(attempt.hypothesis)
  const [explanation, setExplanation] = useState(() => localStorage.getItem(`veyralabs.draft.${attempt.id}`) ?? '')
  const [busy, setBusy] = useState('')
  const [failure, setFailure] = useState('')
  const [celebrate, setCelebrate] = useState(false)
  const [graded, setGraded] = useState(false)
  const navigate = useNavigate()
  const { prefs } = usePrefs()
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
  const card = attempt.debrief?.card
  const answered = data.questions.filter((q) => answers[q.id]?.trim()).length

  return (
    <main id="main" className="flex flex-col lg:h-[calc(100vh-var(--masthead)-1px)] lg:min-h-[600px] lg:flex-row">
      {celebrate && <Celebration />}
      <section aria-label="Worksheet" className={cn('relative min-h-0 bg-surface px-5 py-6 sm:px-7 lg:shrink-0 lg:overflow-y-auto lg:border-line',
        worksheetWidths[prefs.worksheetWidth], prefs.worksheetSide === 'right' ? 'lg:order-last lg:border-l' : 'lg:border-r')}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <Difficulty level={attempt.difficulty} />
          <Badge>Investigation</Badge>
          {active ? prefs.showTimer && <Timer since={attempt.startedAt} /> : <Badge className="ml-auto capitalize">{attempt.status}</Badge>}
        </div>
        <h1 className="mt-3 font-serif text-2xl leading-tight font-semibold">{attempt.title}</h1>
        <div className="mt-4 border-y border-ink py-4">
          <p className="label mb-1">The request</p>
          <p className="reading">{data.briefing}</p>
          <Fold id="investigation.about" title="About these logs" titleClassName="text-sm" note={`${data.records.toLocaleString()} records, ${data.days} days`} className="mt-2">
            <p className="text-sm text-muted">
              {data.organization} ({data.domain}). {data.records.toLocaleString()} records over {data.days} days from {stamp(data.windowStart)} UTC.
              Business hours are {data.timeZone}. All of it is made up.
            </p>
          </Fold>
        </div>

        {attempt.debrief && card && (
          <>
            <div ref={graded ? reveal : undefined} className="appear mt-6 flex items-end justify-between gap-4">
              <div>
                <h2 className={cn('font-serif text-xl font-semibold', card.resolved ? 'text-good' : 'text-warn')}>{card.resolved ? 'Solved' : 'Not solved yet'}</h2>
                <p className="text-muted">{card.xp > 0 ? `+${card.xp} XP` : 'No XP this time. It will be worth another try.'}</p>
              </div>
              <Score value={card.score} fresh={graded} />
            </div>
            <dl className="mt-3 text-sm">
              {card.breakdown.map((b) => (
                <div key={b.label} className="flex justify-between gap-3 py-0.5"><dt className="text-muted">{b.label}</dt><dd className="tabular-nums">{b.points > 0 ? '+' : ''}{b.points}</dd></div>
              ))}
            </dl>

            <h3 className="label mt-6 border-b border-line pb-1">Against the record</h3>
            <ol>
              {attempt.debrief.questions?.map((r, i) => (
                <li key={r.id} className="flex gap-2.5 border-b border-line py-2">
                  {r.correct ? <Check size={18} strokeWidth={3} aria-label="Right" className="mt-0.5 shrink-0 text-good" /> : <X size={18} strokeWidth={3} aria-label="Wrong" className="mt-0.5 shrink-0 text-bad" />}
                  <div className="min-w-0 break-words">
                    <p>{i + 1}. {r.prompt}</p>
                    <p className="text-sm text-muted">You: {r.given || 'no answer'}</p>
                    {!r.correct && <p className="text-sm">The record: <b>{r.answer}</b></p>}
                    {(r.explanation || r.evidence.length > 0) && (
                      <Fold id={`investigation.${attempt.id}.${r.id}`} title="Why, and the evidence" titleClassName="text-sm">
                        {r.explanation && <p className="text-sm">{r.explanation}</p>}
                        {r.evidence.map((e) => <p key={e.id} className="font-mono text-xs text-muted">{stamp(e.time)} {e.host}: {e.summary}</p>)}
                      </Fold>
                    )}
                  </div>
                </li>
              ))}
            </ol>

            <h3 className="mt-7 font-serif text-lg font-semibold">What happened</h3>
            <p className="reading mt-1 whitespace-pre-line">{attempt.debrief.rootCause}</p>
            <Fold id="debrief.explanation" title="Your explanation" titleClassName="font-serif text-lg" className="mt-4 border-t border-line pt-2">
              <blockquote className="reading border-l-3 border-line pl-4 whitespace-pre-wrap text-muted">{attempt.explanation}</blockquote>
            </Fold>
            <Fold id="debrief.trained" title="What this trained" titleClassName="font-serif text-lg" note={`${attempt.debrief.skills.length} skills`} className="border-t border-line pt-2">
              <ul className="list-disc pl-5">{attempt.debrief.learningObjectives.map((o) => <li key={o}>{o}</li>)}</ul>
              <div className="mt-3 flex flex-wrap gap-1.5">{attempt.debrief.skills.map((s) => <Badge key={s}>{skillName(s)}</Badge>)}</div>
            </Fold>
            <ExplanationReview attempt={attempt} onReviewed={(review) => onChanged({ ...attempt, review })} />
            <TutorChat attempt={attempt} onAnswered={reload} />
          </>
        )}

        {active && (
          <ol className="mt-6">
            <Step number={1} done={!!attempt.hypothesis} title="Form a hypothesis" htmlFor="hypothesis"
              help="After a first look, what do you suspect? Required before the first hint.">
              <Saved id={`attempt.${attempt.id}.hypothesis`} saved={attempt.hypothesis}>
              <textarea id="hypothesis" rows={3} value={hypothesis} onChange={(e) => setHypothesis(e.target.value)} placeholder="I think … happened, because the logs show …" />
              <p className="text-sm text-muted">At least 20 characters.</p>
              <Button size="sm" variant="secondary" className="mt-2" disabled={!!busy || hypothesis.trim().length < 20 || hypothesis === attempt.hypothesis}
                onClick={() => run('hypothesis', async () => onChanged(await post<Attempt>(`/api/attempts/${attempt.id}/hypothesis`, { text: hypothesis })))}>
                {attempt.hypothesis && hypothesis === attempt.hypothesis ? 'Saved' : 'Save hypothesis'}
              </Button>
              </Saved>
            </Step>

            <Step number={2} done={answered === data.questions.length} title="Answer from the evidence" help={`${answered} of ${data.questions.length} answered. Each hint takes 10 points off.`}>
              <Meter value={(answered / data.questions.length) * 100} label="Questions answered" className="mb-4" />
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
                      <Button size="sm" variant="ghost" className="px-0" disabled={!!busy || !attempt.hypothesis} onClick={() => hint(q)}
                        title={attempt.hypothesis ? undefined : 'Save a hypothesis first'}>
                        {q.hints.length ? 'Another hint' : 'Hint'}
                      </Button>
                    )}
                  </li>
                ))}
              </ol>
            </Step>

            <Step number={3} title="Explain and submit" htmlFor="explanation" help="What happened, and which records show it?" last>
              <textarea id="explanation" rows={5} value={explanation} onChange={(e) => { setExplanation(e.target.value); localStorage.setItem(`veyralabs.draft.${attempt.id}`, e.target.value) }} placeholder="What happened, in what order, and which records show it" />
              <p className="text-sm text-muted">At least 20 characters.</p>
              <Button className="mt-2" disabled={!!busy || explanation.trim().length < 20} onClick={submit}>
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
                <Button asChild variant="ghost"><Link to="/problems">Back to problems</Link></Button>
              </>
            )}
          </div>
        </div>
      </section>

      <section aria-label="Logs" className="h-[36rem] min-w-0 bg-surface lg:h-auto lg:flex-1">
        <LogExplorer attemptId={attempt.id} sources={data.sources} hosts={data.hosts} picks={picks} onPick={answer} />
      </section>
    </main>
  )
}
