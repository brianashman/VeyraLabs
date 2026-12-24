import { useState } from 'react'
import { Link } from 'react-router'
import AnsweredQuestions from '../components/AnsweredQuestions'
import AttemptDetails from '../components/AttemptDetails'
import RestoreButton from '../components/RestoreButton'
import SaveControls from '../components/SaveControls'
import SectionTabs from '../components/SectionTabs'
import SessionControls from '../components/SessionControls'
import { Button, Difficulty, Loading, Page, Section, cn, ShowMore } from '../components/ui'
import { useApi, type Attempt } from '../lib/api'

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
const statusLabel = { preparing: 'Setting up', active: 'In progress', paused: 'Saved', completed: 'Checked', abandoned: 'Given up', failed: 'Setup failed', walked: 'Walked through' }
const time = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { timeStyle: 'short' })

/** Midnight at the start of the day this many days before today, so "7 days" means whole days. */
const since = (days: number) => new Date().setHours(0, 0, 0, 0) - days * 86_400_000
const ranges = [{ value: '', label: 'Any time' }, { value: '0', label: 'Today' }, { value: '6', label: 'Last 7 days' }, { value: '29', label: 'Last 30 days' }]

export default function HistoryPage() {
  const { data: all, error, reload } = useApi<Attempt[]>('/api/attempts')
  const [range, setRange] = useState('')
  // A long history is drawn a page at a time: thousands of entries at once took the browser over a minute.
  const [limit, setLimit] = useState(100)
  if (!all) return <Loading error={error} />
  const data = range ? all.filter((a) => new Date(a.startedAt).getTime() >= since(Number(range))) : all
  // A logbook: entries stay in the order the server sends them, gathered under their day.
  const byDay = new Map<string, Attempt[]>()
  for (const a of data) { const d = day(a.startedAt); if (!byDay.has(d)) byDay.set(d, []); byDay.get(d)!.push(a) }
  const days = [...new Set(data.slice(0, limit).map((a) => day(a.startedAt)))]
  const drawn = new Set(data.slice(0, limit))
  return (
    <Page title="History" subtitle="Every attempt, kept on this computer."
      actions={all.length > 0 && (
        <label className="flex items-center gap-2 text-sm font-semibold text-muted">
          When
          <select className="w-40" value={range} onChange={(e) => setRange(e.target.value)}>
            {ranges.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </label>
      )}>
      <SectionTabs set="Progress" />
      {all.length === 0 && <p className="text-muted">No attempts yet. <Link to="/problems" className="link">Take your first ticket</Link>.</p>}
      {all.length > 0 && data.length === 0 && (
        <p className="text-muted" role="status">Nothing in that time. <Button variant="ghost" size="sm" onClick={() => setRange('')}>Show everything</Button></p>
      )}
      <div>
      {days.map((date) => (
        <Section key={date} title={date} fold={{
          id: `history.${date}`, defaultOpen: date === days[0],
          summary: `${byDay.get(date)!.length} attempts: ${[...new Set(byDay.get(date)!.map((a) => a.title))].slice(0, 8).join(', ')}`,
        }}>
          <ul className="divide-y divide-line">
            {byDay.get(date)!.filter((a) => drawn.has(a)).map((a) => (
              <li key={a.id} style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 64px' }} className="grid gap-x-4 gap-y-1 py-3 first:pt-0 sm:grid-cols-[4.5rem_minmax(0,1fr)_auto]">
                <time dateTime={a.startedAt} className="font-mono text-sm leading-6 text-muted">{time(a.startedAt)}</time>
                <div className="min-w-0">
                  <Link to={`/attempts/${a.id}`} className="font-serif text-lg leading-6 font-semibold hover:underline">{a.title}</Link>
                  <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted">
                    <Difficulty level={a.difficulty} /><span>{a.environment}</span>{a.hints.length > 0 && <span>{a.hints.length} {a.hints.length === 1 ? 'hint' : 'hints'}</span>}
                  </p>
                </div>
                <div className="flex flex-wrap items-start gap-3 sm:justify-end">
                  {a.debrief && a.status !== 'walked' ? (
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
                    <b>Veyra Labs could not set up this exercise.</b> {a.failure || 'The reason was not recorded.'}{' '}
                    <span className="text-muted">This does not count against your skills or XP. If it names a VM, check that VM in <Link to="/settings" className="link">Settings</Link>, then start the exercise again.</span>
                  </p>
                )}
                <AttemptDetails attempt={a} />
              </li>
            ))}
          </ul>
        </Section>
      ))}
      <ShowMore shown={drawn.size} total={data.length} onMore={() => setLimit(limit + 200)} />
      <AnsweredQuestions after={range ? since(Number(range)) : 0} />
      </div>
    </Page>
  )
}
