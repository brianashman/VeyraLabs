import { WhatIsChecked } from '../components/Written'
import { preloaded } from '../lib/preload'
import { Check, Loader2, X } from 'lucide-react'
import { Suspense, useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { realMachines, suits } from '../night/rackList'
import { jobs, rockyJobs } from '../cases/datacenter/jobs'
import { openedFrom, remember } from '../lib/openedFrom'
import { places } from '../places/list'
import Recovered from '../components/Recovered'
import { Score, reveal } from '../components/visuals'
import SkillsLearned from '../components/SkillsLearned'
import { Alert, Badge, Button, Difficulty, Loading, cn, KeepOptions } from '../components/ui'
import { post, useApi, when, type Attempt } from '../lib/api'
import RestoreButton from '../components/RestoreButton'
import SaveControls from '../components/SaveControls'
import SessionControls from '../components/SessionControls'
import { Fold, Hint } from '../components/disclosure'
import { ExplanationReview, TutorChat } from '../components/Debrief'
import ProjectBrief from '../components/ProjectBrief'
import NextStepAfter from '../components/NextStep'
import TicketPeople from '../components/TicketPeople'
import RelatedLessons from '../components/RelatedLessons'
import Walkthrough, { WalkNext } from '../components/Walkthrough'
import ConfirmButton from '../components/ConfirmButton'
import { usePrefs } from '../lib/prefs'
import InvestigationPage from './InvestigationPage'
import ShiftPage from './ShiftPage'

export const worksheetWidths = {
  narrow: 'lg:w-[22rem] xl:w-[26rem]',
  standard: 'lg:w-[27rem] xl:w-[32rem]',
  wide: 'lg:w-[32rem] xl:w-[42rem]',
}

// Only exercises with a machine need the terminal, so investigations never download it.
const Terminal = preloaded(() => import('../components/Terminal'))
const LinuxDesktop = preloaded(() => import('../cases/desktop/linux/LinuxDesktop'))

export default function AttemptPage() {
  const { id } = useParams()
  const { data: attempt, error, setData, reload } = useApi<Attempt>(`/api/attempts/${id}`)
  // Unfinished writing is kept in this browser, so leaving the page does not lose it.
  const [hypothesis, setHypothesis] = useState('')
  const [explanation, setExplanation] = useState(() => localStorage.getItem(`veyralabs.draft.${id}`) ?? '')
  const [busy, setBusy] = useState('')
  const [failure, setFailure] = useState('')
  // Set when the result on screen was earned just now, so it is brought into view.
  const [graded, setGraded] = useState(false)
  const [desktop, setDesktop] = useState(false)
  const navigate = useNavigate()
  const { prefs } = usePrefs()
  // Which attempt the learner has taken over from the walkthrough, remembered in this browser.
  const [took, setTook] = useState(() => localStorage.getItem(`veyralabs.took.${id}`) === 'yes')
  const takeOver = (on: boolean) => { setTook(on); localStorage.setItem(`veyralabs.took.${id}`, on ? 'yes' : '') }

  useEffect(() => setHypothesis(attempt?.hypothesis ?? ''), [attempt?.hypothesis])
  if (!attempt) return <Loading error={error} />
  if (attempt.exerciseId === 'soc.shift') return <ShiftPage key={attempt.id} attempt={attempt} onChanged={setData} reload={reload} />
  if (attempt.investigation) return <InvestigationPage key={attempt.id} attempt={attempt} onChanged={setData} reload={reload} />

  const free = !!attempt.writingOptional
  const act = async (name: string, url: string, body: unknown = {}) => {
    setBusy(name)
    setFailure('')
    try {
      const next = await post<Attempt>(`/api/attempts/${attempt.id}/${url}`, body)
      setData(next)
      if (name === 'submit') {
        setGraded(true)
      }
    } catch (e) {
      setFailure((e as Error).message)
    } finally {
      setBusy('')
    }
  }
  const active = attempt.status === 'active'
  const from = openedFrom(attempt.id)
  const host = from?.server ?? [...jobs, ...rockyJobs].find((j) => j.id === attempt.exerciseId)?.server
  // A hall or basement job does not belong to the office, even though an office server could have the same fault.
  const inOffice = from ? from.path === '/night' : !places.some((p) => p.id !== 'office' && p.jobs.some((j) => j.id === attempt.exerciseId))
  const rack = inOffice && !attempt.labId ? realMachines.find((m) => suits(m, attempt.exerciseId)) : undefined
  // Simulated servers can be rebuilt at once; a real VM goes through restore and approval first.
  const replay = async (seed: number | null) => {
    setBusy('replay')
    setFailure('')
    try {
      const next = await post<Attempt>('/api/attempts', { exerciseId: attempt.exerciseId, seed })
      if (from) remember(next.id, from)
      navigate(`/attempts/${next.id}`)
    } catch (e) {
      setFailure((e as Error).message)
      setBusy('')
    }
  }
  const card = attempt.debrief?.card
  const project = attempt.project
  const walked = attempt.events.some((e) => e.action === 'Walkthrough started')
  const walking = active && walked && !took
  const walk = async () => {
    await post(`/api/attempts/${attempt.id}/walk`)
    takeOver(false)
    reload()
  }

  return (
    <main id="main" className="flex flex-col lg:h-[calc(100vh-var(--masthead)-1px)] lg:min-h-[600px] lg:flex-row">
      <section aria-label="Worksheet" className={cn('relative min-h-0 bg-surface px-5 py-6 sm:px-7 lg:shrink-0 lg:overflow-y-auto lg:border-line',
        worksheetWidths[prefs.worksheetWidth], prefs.worksheetSide === 'right' ? 'lg:order-last lg:border-l' : 'lg:border-r')}>
        {from && <Link to={from.path} className="link mb-3 inline-block text-sm">Back to {from.name}</Link>}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <Difficulty level={attempt.difficulty} />
          <span className="inline-flex items-center">
            <Badge className={attempt.labId ? 'border-good/60 text-good' : 'border-warn/60 text-warn'}>{attempt.environment}</Badge>
            {!attempt.labId && <Hint about="a simulated server">A practice machine built into Veyra Labs. It supports a limited set of commands; type help in the terminal.</Hint>}
            {rack && prefs.tabPlaces && <Link to="/night" className="link text-sm" onClick={() => localStorage.setItem(`veyralabs.night.${rack.name}`, attempt.id)}>See it in the office</Link>}
            {attempt.exerciseId.startsWith('win-') && prefs.tabPlaces && <Link to={`/case/${attempt.exerciseId}`} className="link text-sm">Investigate it in the clinic</Link>}
          </span>
          {active ? prefs.showTimer && <Timer since={attempt.startedAt} /> : <Badge className="ml-auto capitalize">{attempt.status === 'completed' ? 'Submitted' : attempt.status}</Badge>}
        </div>
        <h1 className="mt-3 font-serif text-2xl leading-tight font-semibold">{attempt.title}</h1>
        <div className="mt-4 border-y border-ink py-4">
          <p className="label mb-1">{project ? 'The brief' : 'The ticket'}</p>
          <p className="reading">{attempt.ticket}</p>
        </div>
        {project && <ProjectBrief key={attempt.id} attempt={attempt} checkable={active} />}
        {active && !project && <TicketPeople key={attempt.id} attempt={attempt.id} />}

        {attempt.debrief && card && (
          <div ref={graded ? reveal : undefined} className="fade-in">
            {attempt.status === 'walked' ? (
              <>
                <h2 className="mt-6 font-serif text-xl font-semibold">Walked through</h2>
                <p className="text-muted">{card.resolved ? 'The machine passes every check.' : 'The crosses below show what is still wrong.'} This counts as practice, not as solved.</p>
                <WalkNext attempt={attempt} />
              </>
            ) : <>
            <div className="mt-6 flex items-end justify-between gap-4">
              <div>
                <h2 className={cn('font-serif text-xl font-semibold', card.resolved ? 'text-good' : 'text-warn')}>{project ? card.resolved ? 'Completed' : 'Not complete yet' : card.resolved ? 'Resolved' : 'Not resolved yet'}</h2>
                <p className="text-muted">{card.xp > 0 ? `+${card.xp} XP` : 'No XP this time. It will be worth another try.'}</p>
              </div>
              <Score value={card.score} fresh={graded} />
            </div>
            {card.resolved && <Recovered checks={card.checks} fresh={graded} project={!!project} />}
            {card.resolved ? <NextStepAfter current={attempt.exerciseId} /> : (
              <p className="note mt-6 [--note:var(--warn)]">
                The crosses below show what is still wrong. Read what was wrong, then{' '}
                {attempt.labId ? 'take the ticket again from Problems.' : <><button type="button" className="link cursor-pointer" disabled={!!busy} onClick={() => replay(attempt.seed)}>try this one again</button>.</>}
              </p>
            )}
            </>}

            <h3 className="label mt-6 border-b border-line pb-1">Checked on the machine<Hint about="must still hold">Checks marked “must still hold” already passed when you started. They show your work broke nothing.</Hint></h3>
            <ul>
              {card.checks.map((c, i) => (
                <li key={c.id} style={{ animationDelay: `${100 + i * 60}ms` }} className="fade-in flex gap-2.5 border-b border-line py-2">
                  {c.passed ? <Check size={18} strokeWidth={3} aria-hidden className="mt-0.5 shrink-0 text-good" /> : <X size={18} strokeWidth={3} aria-hidden className="mt-0.5 shrink-0 text-bad" />}
                  <span>{c.label}<span className="sr-only">{c.passed ? ': passed' : ': failed'}</span>{c.collateral && <span className="text-muted"> · must still hold</span>}</span>
                </li>
              ))}
            </ul>
            {attempt.status !== 'walked' && (
              <dl className="mt-3 text-sm">
                {card.breakdown.map((b) => (
                  <div key={b.label} className="flex justify-between gap-3 py-0.5"><dt className="text-muted">{b.label}</dt><dd className="tabular-nums">{b.points > 0 ? '+' : ''}{b.points}</dd></div>
                ))}
              </dl>
            )}

            <h3 className="mt-7 font-serif text-lg font-semibold">{project ? 'One way to build it' : 'What was wrong'}</h3>
            <p className="reading mt-1"><KeepOptions text={attempt.debrief.rootCause} /></p>
            <RelatedLessons exerciseId={attempt.exerciseId} />
            {attempt.explanation && (
              <>
                <h3 className="mt-6 font-serif text-lg font-semibold">Your explanation</h3>
                <blockquote className="reading mt-1 border-l-3 border-line pl-4 whitespace-pre-wrap text-muted">{attempt.explanation}</blockquote>
              </>
            )}
            {attempt.status !== 'walked' && <SkillsLearned attempt={attempt} />}
          </div>
        )}

        {attempt.debrief && (
          <>
            {attempt.explanation && <ExplanationReview attempt={attempt} onReviewed={(review) => setData({ ...attempt, review })} />}
            <TutorChat attempt={attempt} onAnswered={reload} />
          </>
        )}

        {walking && (
          <Walkthrough key={attempt.events.filter((e) => e.action === 'Started over').length} attempt={attempt}
            onRan={reload} onTakeOver={() => takeOver(true)} onFinished={(next) => { setData(next); setGraded(true) }} />
        )}

        {active && !walking && !project && !attempt.labId && (
          <p className="mt-4 text-sm">
            {walked ? <><button type="button" className="link cursor-pointer" onClick={() => takeOver(false)}>Back to the walkthrough</button><span className="text-muted"> · this attempt counts as practice</span></>
              : <ConfirmButton size="sm" variant="ghost" title="Walk through this problem?" confirm="Walk me through it" action={walk}
                  description="The app plays the tested solution on your simulated server, one step at a time, and says why. This attempt then counts as practice, not as solved.">
                  Walk me through it
                </ConfirmButton>}
          </p>
        )}

        {active && !walking && (
          <ol className="mt-6">
            <li className="mb-5"><WhatIsChecked what="the state of the machine" /></li>
            <Step number={1} done={!!attempt.hypothesis} title={project ? 'Plan it' : 'Form a hypothesis'} htmlFor="hypothesis"
              help={(project ? 'What will you make, and in what order?' : 'What do you suspect, and why?') + (free ? ' Optional.' : ' Required before the first hint.')}>
              <Saved id={`attempt.${attempt.id}.hypothesis`} saved={attempt.hypothesis}>
                <textarea id="hypothesis" rows={3} value={hypothesis} onChange={(e) => setHypothesis(e.target.value)} placeholder={project ? 'First I will … then … and check it by …' : 'I think the problem is … because …'} />
                <p className="text-sm text-muted">{free ? 'At least 20 characters if you save one.' : toGo(hypothesis)}</p>
                <Button size="sm" variant="secondary" className="mt-2" disabled={!!busy || hypothesis.trim().length < 20 || hypothesis === attempt.hypothesis}
                  onClick={() => act('hypothesis', 'hypothesis', { text: hypothesis })}>
                  {attempt.hypothesis && hypothesis === attempt.hypothesis ? 'Saved' : project ? 'Save plan' : 'Save hypothesis'}
                </Button>
              </Saved>
            </Step>

            <Step number={2} title={project ? 'Build it' : 'Investigate and repair'} help="Work in the terminal. A hint is there if you stall.">
                {attempt.hints.map((h) => (
                  <p key={h.level} className="unroll note mb-2 reading-face [--note:var(--accent)]">
                    <b className="font-sans text-sm text-accent">Hint {h.level}.</b> {h.text}
                  </p>
                ))}
              <div className="flex flex-wrap items-center gap-3">
                <Button size="sm" variant="secondary" disabled={!!busy || (!free && !attempt.hypothesis) || attempt.hints.length >= attempt.hintCount}
                  onClick={() => act('hint', 'hints')}>
                  Get a hint
                </Button>
                <span className="text-sm text-muted">{!free && !attempt.hypothesis ? `Save your ${project ? 'plan' : 'hypothesis'} in step 1 to unlock hints.` : `${attempt.hints.length} of ${attempt.hintCount} used · −10 points each`}</span>
              </div>
            </Step>

            <Step number={3} title={project ? 'Explain and submit' : 'Explain and check'} htmlFor="explanation" help={project ? 'Say what you built and why it is set up that way.' : 'Explain the cause and what you changed.'} last>
              <textarea id="explanation" rows={5} value={explanation} onChange={(e) => { setExplanation(e.target.value); localStorage.setItem(`veyralabs.draft.${attempt.id}`, e.target.value) }} placeholder={project ? 'I made … I chose … because … I checked it with …' : 'The cause was … I fixed it by … I checked it with …'} />
              <p className="text-sm text-muted">{walked ? 'Optional after a walkthrough.' : free ? 'Optional.' : toGo(explanation)}</p>
              <div className="mt-2">
                <Button disabled={!!busy || (!walked && !free && explanation.trim().length < 20)} onClick={() => act('submit', 'submit', { text: explanation })}>
                  {busy === 'submit' ? <><Loader2 size={16} className="animate-spin" /> Checking…</> : project ? 'Submit project' : 'Check my work'}
                </Button>
              </div>
            </Step>
          </ol>
        )}

        <div className="mt-6 space-y-3 empty:hidden">
          <Alert>{failure}</Alert>
          {attempt.status === 'failed' && (
            <Alert>Veyra Labs could not set up this exercise. {attempt.failure || 'The reason was not recorded.'} This does not count against your skills or XP.</Alert>
          )}
          {attempt.status === 'paused' && (
            <p className="note [--note:var(--accent)]">Saved and waiting. Resume it to load it back onto the VM.</p>
          )}
          {active && (
            <p className="text-sm text-muted">
              {!attempt.labId ? 'This simulated server saves itself as you work.'
                : attempt.boxed ? 'Your work saves itself, in its own container.'
                : attempt.savedAt ? `Last saved ${when(attempt.savedAt)}.` : 'Not saved yet. The VM keeps your work until it is restored.'}
            </p>
          )}
          <div className="flex flex-wrap gap-2 empty:hidden">
            <SaveControls attempt={attempt} onChanged={setData} />
            <SessionControls attempt={attempt} onChanged={setData} />
            {attempt.labId && attempt.needsRestore && <RestoreButton attempt={attempt} onRestored={setData} />}
          </div>
          {!active && attempt.status !== 'paused' && (
            <div className="flex flex-wrap gap-2">
              {!attempt.labId && (
                <>
                  <Button disabled={!!busy} onClick={() => replay(null)}>New variation</Button>
                  <Button variant="secondary" disabled={!!busy} onClick={() => replay(attempt.seed)}>Replay this one</Button>
                </>
              )}
              <Button asChild variant="ghost"><Link to={from?.path ?? (project ? '/projects' : '/problems')}>Back to {from?.name ?? (project ? 'projects' : 'problems')}</Link></Button>
            </div>
          )}
        </div>
      </section>

      <section aria-label="Terminal" className="flex h-[30rem] min-w-0 flex-col lg:h-auto lg:flex-1">
        {attempt.environmentAvailable && !attempt.labId && !walking && !attempt.exerciseId.startsWith('win-') && (
          <div className="flex justify-end border-b border-line px-3 py-1">
            <Button size="sm" variant="ghost" onClick={() => setDesktop(true)}>Desktop</Button>
          </div>
        )}
        {desktop && attempt.environmentAvailable && <Suspense fallback={null}><LinuxDesktop attempt={attempt.id} restarts={attempt.events.filter((e) => e.action === 'Started over').length} close={() => setDesktop(false)} /></Suspense>}
        <div className="min-h-0 flex-1">
        {attempt.environmentAvailable ? <Suspense fallback={<p className="delayed p-4 font-serif text-muted italic">Opening the terminal…</p>}><Terminal key={`${attempt.savedAt}-${attempt.events.filter((e) => e.action === 'Started over').length}`} attemptId={attempt.id} host={host} /></Suspense> : (
          <div className="grid h-full place-items-center bg-sunk p-6 text-center font-serif text-muted italic">{attempt.status === 'paused' ? 'Saved. Resume to get your terminal back.' : 'This environment has ended.'}</div>
        )}
        </div>
      </section>

    </main>
  )
}

/** Why the button is still off, in numbers. */
function toGo(text: string) {
  const left = 20 - text.trim().length
  return left === 20 ? 'At least 20 characters.' : left > 0 ? `${left} more ${left === 1 ? 'character' : 'characters'} needed.` : 'Long enough.'
}

/** Writing that has been saved folds to one line, so the next step is what stands out. */
export function Saved({ id, saved, children }: { id: string; saved: string; children: ReactNode }) {
  return saved
    ? <Fold id={id} title="Saved" titleClassName="text-sm" note={saved}>{children}</Fold>
    : <>{children}</>
}

/** One stage of an exercise, numbered down the margin like a worksheet. */
export function Step({ number, title, help, htmlFor, done, last, children }:
  { number: number; title: string; help: string; htmlFor?: string; done?: boolean; last?: boolean; children: ReactNode }) {
  const Title = htmlFor ? 'label' : 'p'
  return (
    <li className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3">
      <div aria-hidden className="flex flex-col items-center">
        <span className={cn('grid h-8 w-8 shrink-0 place-items-center border font-serif font-semibold', done ? 'border-accent bg-accent text-on-accent' : 'border-ink')}>
          {done ? <Check size={16} strokeWidth={3} className="pop" /> : number}
        </span>
        {!last && <span className="w-px flex-1 bg-line" />}
      </div>
      <div className="min-w-0 pb-7">
        <Title htmlFor={htmlFor} className="block font-serif text-lg leading-8 font-semibold">{title}{done && <span className="sr-only"> (done)</span>}</Title>
        <p className="mb-2 text-sm text-muted">{help}</p>
        {children}
      </div>
    </li>
  )
}

export function Timer({ since }: { since: string }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.floor((now - Date.parse(since)) / 1000))
  return <span className="ml-auto font-mono text-sm text-muted tabular-nums"><span className="sr-only">Time on this problem </span>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>
}
