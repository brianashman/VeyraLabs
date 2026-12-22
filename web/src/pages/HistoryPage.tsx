import { Link } from 'react-router'
import AttemptDetails from '../components/AttemptDetails'
import RestoreButton from '../components/RestoreButton'
import SaveControls from '../components/SaveControls'
import SessionControls from '../components/SessionControls'
import { Difficulty, Loading, Page, Section, cn } from '../components/ui'
import { useApi, type Attempt } from '../lib/api'

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
const statusLabel = { preparing: 'Setting up', active: 'In progress', paused: 'Saved', completed: 'Checked', abandoned: 'Given up', failed: 'Setup failed' }
const time = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { timeStyle: 'short' })

export default function HistoryPage() {
  const { data, error, reload } = useApi<Attempt[]>('/api/attempts')
  if (!data) return <Loading error={error} />
  // A logbook: entries stay in the order the server sends them, gathered under their day.
  const days = [...new Set(data.map((a) => day(a.startedAt)))]
  return (
    <Page title="History" subtitle="Every attempt, kept on this computer.">
      {data.length === 0 && <p className="text-muted">No attempts yet. <Link to="/problems" className="link">Take your first ticket</Link>.</p>}
      <div>
      {days.map((date) => (
        <Section key={date} title={date} fold={{
          id: `history.${date}`, defaultOpen: date === days[0],
          summary: `${data.filter((a) => day(a.startedAt) === date).length} attempts: ${[...new Set(data.filter((a) => day(a.startedAt) === date).map((a) => a.title))].join(', ')}`,
        }}>
          <ul className="divide-y divide-line">
            {data.filter((a) => day(a.startedAt) === date).map((a) => (
              <li key={a.id} style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 64px' }} className="grid gap-x-4 gap-y-1 py-3 first:pt-0 sm:grid-cols-[4.5rem_minmax(0,1fr)_auto]">
                <time dateTime={a.startedAt} className="font-mono text-sm leading-6 text-muted">{time(a.startedAt)}</time>
                <div className="min-w-0">
                  <Link to={`/attempts/${a.id}`} className="font-serif text-lg leading-6 font-semibold hover:underline">{a.title}</Link>
                  <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted">
                    <Difficulty level={a.difficulty} /><span>{a.environment}</span><span>{a.hints.length} hints</span>
                  </p>
                </div>
                <div className="flex flex-wrap items-start gap-3 sm:justify-end">
                  {a.debrief ? (
                    <span className={cn('font-semibold whitespace-nowrap', a.debrief.card.resolved ? 'text-good' : 'text-warn')}>
                      {a.debrief.card.resolved ? 'Resolved' : 'Unresolved'} · <span className="tabular-nums">{a.debrief.card.score}</span>
                    </span>
                  ) : <span className={cn('whitespace-nowrap', a.status === 'failed' ? 'font-semibold text-bad' : 'text-muted')}>{statusLabel[a.status]}</span>}
                  {a.needsRestore && <RestoreButton attempt={a} onRestored={reload} />}
                  <SaveControls attempt={a} onChanged={reload} size="sm" />
                  <SessionControls attempt={a} onChanged={reload} size="sm" />
                </div>
                {a.status === 'failed' && (
                  <p className="text-sm sm:col-span-2 sm:col-start-2">
                    <b>VeyraLabs could not set up this exercise.</b> {a.failure || 'The reason was not recorded.'}{' '}
                    <span className="text-muted">This does not count against your skills or XP.</span>
                  </p>
                )}
                <AttemptDetails attempt={a} />
              </li>
            ))}
          </ul>
        </Section>
      ))}
      </div>
    </Page>
  )
}
