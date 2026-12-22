import { Check } from 'lucide-react'
import { Link } from 'react-router'
import GettingStarted from '../components/GettingStarted'
import { Button, Difficulty, Loading, Mastery, Meter, Page, cn } from '../components/ui'
import { skillName, useApi, type Attempt, type Dashboard, type Exercise } from '../lib/api'

export default function DashboardPage() {
  const { data, error } = useApi<Dashboard>('/api/dashboard')
  const { data: attempts } = useApi<Attempt[]>('/api/attempts')
  const { data: exercises } = useApi<Exercise[]>('/api/exercises')
  if (!data) return <Loading error={error} />

  const active = attempts?.find((a) => a.status === 'active')
  const exercise = exercises?.find((e) => e.id === (active?.exerciseId ?? data.next?.exerciseId))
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
            <p className="label text-accent">{active ? 'In progress' : 'Recommended next'}</p>
            <h2 id="next-title" className="mt-2 font-serif text-2xl leading-tight font-semibold">{active?.title ?? data.next?.title ?? 'No exercises available'}</h2>
            {exercise && (
              <p className="mt-2 flex flex-wrap items-center gap-x-4 text-sm text-muted">
                <span>{exercise.category}</span><Difficulty level={exercise.difficulty} /><span>About {exercise.estimatedMinutes} minutes</span>
              </p>
            )}
            {(active?.ticket ?? exercise?.ticket) && <p className="reading mt-4 border-l-3 border-accent pl-4">{active?.ticket ?? exercise?.ticket}</p>}
            <p className="mt-4 text-muted">{active ? 'Your environment is still set up.' : data.next?.reason}</p>
            <Button asChild size="lg" className="mt-4">
              <Link to={active ? `/attempts/${active.id}` : '/problems'}>{active ? 'Resume the investigation' : 'Open problems'}</Link>
            </Button>
          </article>

          <GettingStarted solved={data.resolved > 0} />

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
              <span className="text-muted tabular-nums">{data.xp} XP</span>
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
