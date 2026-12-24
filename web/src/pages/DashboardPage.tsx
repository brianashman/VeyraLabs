import { Check, RotateCcw } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import office from '../assets/office.webp'
import ConfirmButton from '../components/ConfirmButton'
import { Hint } from '../components/disclosure'
import GettingStarted from '../components/GettingStarted'
import { StepDetails, stepAction, stepLink } from '../components/NextStep'
import SessionControls from '../components/SessionControls'
import { Button, Loading, Mastery, Meter, Page, cn } from '../components/ui'
import { post, skillName, useApi, when, type Attempt, type Dashboard, type Exercise, type LabState } from '../lib/api'

const outcome = (a: Attempt) =>
  a.status === 'walked' ? 'Walked through'
    : a.debrief ? `${a.debrief.card.resolved ? 'Resolved' : 'Unresolved'} · ${a.debrief.card.score}`
    : { preparing: 'Setting up', active: 'In progress', paused: 'Saved', completed: 'Checked', abandoned: 'Given up', failed: 'Setup failed' }[a.status]

/** Solved problems worth another go: after 3 days if hints were needed, otherwise after a week. */
function dueForReview(attempts: Attempt[]) {
  const latest = new Map<string, Attempt>()
  // The list is newest first, so the first resolved attempt seen for a problem is its latest.
  for (const a of attempts) if (a.status === 'completed' && a.debrief?.card.resolved && !latest.has(a.exerciseId)) latest.set(a.exerciseId, a)
  return [...latest.values()].filter((a) => Date.now() - Date.parse(a.endedAt!) > (a.hints.length ? 3 : 7) * 86_400_000)
}

function Block({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <div className="flex items-baseline justify-between border-b border-ink pb-1">
        <h2 className="font-serif text-lg font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

export default function DashboardPage() {
  const { data, error } = useApi<Dashboard>('/api/dashboard')
  const { data: attempts, reload } = useApi<Attempt[]>('/api/attempts')
  const { data: labs, reload: reloadLabs } = useApi<LabState[]>('/api/labs/status')
  const { data: exercises } = useApi<Exercise[]>('/api/exercises')
  const { data: questions } = useApi<{ due: number }>('/api/questions/due')
  if (!data) return <Loading error={error} />

  const open = attempts?.filter((a) => a.status === 'active' || a.status === 'paused') ?? []
  const active = open[0]
  const review = dueForReview(attempts ?? [])
  const due = questions?.due ?? 0
  const step = data.path?.step
  const instead = data.path?.instead
  const exercise = exercises?.find((e) => e.id === (active?.exerciseId ?? (step?.kind === 'problem' ? step.id : undefined)))
  const record = [
    ['Problems solved', data.resolved],
    ['Day streak', data.streakDays],
    ['Minutes practiced', data.minutesPracticed],
  ]

  return (
    <Page title="Today" subtitle={data.completed === 0 ? 'Welcome. Fix something real to start your profile.' : 'Where you are, and what to work on next.'}>
      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="min-w-0 space-y-10">
          <article aria-labelledby="next-title">
            <p className="label text-accent">{active ? (active.status === 'paused' ? 'Saved for later' : 'In progress') : 'Your next step'}</p>
            <h2 id="next-title" className="mt-2 font-serif text-2xl leading-tight font-semibold">{active?.title ?? step?.title ?? (data.completed ? 'You have solved everything here' : 'No exercises available')}</h2>
            {exercise && <StepDetails exercise={exercise} />}
            {(active?.ticket ?? exercise?.ticket) && <p className="reading mt-4 border-l-3 border-accent pl-4">{active?.ticket ?? exercise?.ticket}</p>}
            <p className="mt-4 text-muted">{!active ? step?.why ?? 'Run any problem again to keep it fresh.' : active.status === 'paused' ? 'Open it to load it back onto the VM.' : 'Your environment is still set up.'}</p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button asChild size="lg">
                <Link to={active ? `/attempts/${active.id}` : step ? stepLink(step) : '/problems'}>{active ? 'Resume the investigation' : step ? stepAction(step) : 'Open problems'}</Link>
              </Button>
              {active && <SessionControls attempt={active} onChanged={() => { reload(); reloadLabs() }} />}
            </div>
            {!active && instead && (
              <p className="mt-3 text-sm text-muted">{instead.why} <Link to={stepLink(instead)} className="link">{instead.title}</Link></p>
            )}
          </article>

          <Link to="/night" className="group relative block border border-line bg-[#0a0f19]">
            <img src={office} alt="" width={1440} height={560} fetchPriority="high" className="block aspect-[18/7] w-full object-cover" />
            <span className="absolute bottom-0 left-0 border-l-3 border-accent bg-surface/90 px-4 py-2">
              <span className="block font-serif text-lg font-semibold group-hover:underline">The office at night</span>
              <span className="block text-sm text-muted">Walk round the company, find what is broken and fix it from its own screens.</span>
            </span>
          </Link>

          <GettingStarted solved={data.resolved > 0} />

          {open.length > 1 && (
            <Block title="Also open">
              <ul className="divide-y divide-line border-b border-line">
                {open.slice(1).map((a) => (
                  <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2.5">
                    <Link to={`/attempts/${a.id}`} className="link">{a.title}</Link>
                    <span className="text-sm text-muted">{a.environment} · {outcome(a)}</span>
                  </li>
                ))}
              </ul>
            </Block>
          )}

          {(review.length > 0 || due > 0) && (
            <Block title="Due for review">
              <ul className="divide-y divide-line border-b border-line">
                {due > 0 && (
                  <li className="flex flex-wrap items-baseline justify-between gap-x-4 py-2.5">
                    <Link to="/problems?view=questions" className="link">{due} {due === 1 ? 'question' : 'questions'} to review</Link>
                    <span className="text-sm text-muted">due now</span>
                  </li>
                )}
                {review.map((a) => (
                  <li key={a.exerciseId} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2.5">
                    <Link to={a.exerciseId === 'soc.shift' ? '/soc' : a.exerciseId.startsWith('veyra.') ? '/soc?view=investigations' : `/problems?start=${a.exerciseId}`} className="link">{a.title}</Link>
                    <span className="text-sm text-muted">last solved {when(a.endedAt!)}</span>
                  </li>
                ))}
              </ul>
            </Block>
          )}

          {!!labs?.length && (
            <Block title="Lab VMs">
              <ul className="divide-y divide-line border-b border-line">
                {labs.map((lab) => {
                  const here = open.filter((a) => a.labId === lab.id && a.status === 'active')
                  const held = here.find((a) => !a.boxed)
                  const boxed = here.filter((a) => a.boxed).length
                  return (
                    <li key={lab.id} className="flex flex-wrap items-center gap-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <b>{lab.name}</b>
                        <p className="text-sm text-muted">
                          {lab.problem || `${lab.running ? 'Running' : 'Off'} · ${lab.baseline ? 'baseline saved' : 'no baseline yet'}${held ? ` · working on ${held.title}` : ''}${boxed ? ` · ${boxed} in containers` : ''}`}
                        </p>
                      </div>
                      {lab.baseline && (
                        <ConfirmButton size="sm" variant="danger" title={`Restore ${lab.name}?`} confirm="Revert the VM"
                          description={`The VM reverts to its baseline snapshot. Everything changed on it since then is lost.${held && !held.savedAt ? ` "${held.title}" has no saved copy, so it ends here.` : held ? ` Changes to "${held.title}" since its last save are lost.` : ''}${boxed ? ` Open container problems on this VM (${boxed}) are removed with it and end.` : ''}`}
                          action={async () => { await post(`/api/labs/${lab.id}/restore`, { confirmed: true }); reload(); reloadLabs() }}>
                          <RotateCcw size={14} /> Restore
                        </ConfirmButton>
                      )}
                    </li>
                  )
                })}
              </ul>
            </Block>
          )}

          {!!attempts?.length && (
            <Block title="Recent work" aside={<Link to="/history" className="link text-sm">All history</Link>}>
              <ul className="divide-y divide-line border-b border-line">
                {attempts.slice(0, 5).map((a) => (
                  <li key={a.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 py-2.5">
                    <Link to={`/attempts/${a.id}`} className="link">{a.title}</Link>
                    <span className="text-sm font-semibold">{outcome(a)}</span>
                    <span className="text-sm text-muted">{when(a.startedAt)} · {a.environment}</span>
                  </li>
                ))}
              </ul>
            </Block>
          )}

          <section aria-labelledby="skills-title">
            <div className="flex items-baseline justify-between border-b border-ink pb-1">
              <h2 id="skills-title" className="font-serif text-lg font-semibold">Skills in progress</h2>
              {data.skills.length > 0 && <Link to="/skills" className="link text-sm">All skills</Link>}
            </div>
            {data.skills.length === 0 && <p className="mt-3 text-muted">Skills appear after your first submitted problem.</p>}
            <ul>
              {data.skills.slice(0, 5).map((s) => (
                <li key={s.skill} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_2rem] items-center gap-4 border-b border-line py-2.5">
                  <span>{skillName(s.skill)}</span>
                  <Mastery value={s.proficiency} label={skillName(s.skill)} />
                  <span className="text-right text-muted tabular-nums">{s.proficiency}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside aria-label="Your record" className="space-y-8 lg:border-l lg:border-line lg:pl-8">
          <section>
            <p className="label">Your record</p>
            <p className="mt-2 flex items-baseline justify-between">
              <span className="font-serif text-2xl font-semibold">Level {data.level}</span>
              <span className="text-muted tabular-nums">{data.xp} XP<Hint about="XP">Experience points. You earn them by resolving problems; higher difficulty and fewer hints earn more.</Hint></span>
            </p>
            <Meter value={(data.xpIntoLevel / data.xpForLevel) * 100} className="mt-2" label={`Progress to level ${data.level + 1}`} />
            <p className="mt-1 text-sm text-muted">{data.xpForLevel - data.xpIntoLevel} XP to level {data.level + 1}</p>
            <dl className="mt-4">
              {record.map(([label, value]) => (
                <div key={label} className="flex justify-between border-t border-line py-1.5">
                  <dt className="text-muted">{label}</dt><dd className="font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section>
            <h2 className="label">Achievements</h2>
            <ul className="mt-3 space-y-3">
              {data.achievements.map((a) => (
                <li key={a.id} className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-2.5">
                  <span aria-hidden className={cn('mt-0.5 grid h-5 w-5 place-items-center border', a.earned ? 'border-accent bg-accent text-on-accent' : 'border-dashed border-rule')}>
                    {a.earned && <Check size={13} strokeWidth={3} />}
                  </span>
                  <span>
                    <span className={cn('block leading-snug font-semibold', !a.earned && 'text-muted')}>{a.title}<span className="sr-only">{a.earned ? ' (earned)' : ' (locked)'}</span></span>
                    <span className="block text-sm leading-snug text-muted">{a.description}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </Page>
  )
}
