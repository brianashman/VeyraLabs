import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Alert, Button, Difficulty, Loading, Page, Section, cn } from '../components/ui'
import { post, skillName, useApi, when, type Attempt } from '../lib/api'
import type { SocOverview } from '../lib/soc'

/** The security operations side: the alert queue and past shifts. */
export default function SocPage() {
  const { data, error } = useApi<SocOverview>('/api/soc')
  const { data: attempts } = useApi<Attempt[]>('/api/attempts')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const navigate = useNavigate()
  if (!data) return <Loading error={error} />

  const past = attempts?.filter((a) => a.exerciseId === 'soc.shift' && a.status === 'completed') ?? []
  const start = async () => {
    setBusy(true)
    setFailure('')
    try {
      const attempt = await post<Attempt>('/api/soc/shifts', {})
      navigate(`/attempts/${attempt.id}`)
    } catch (e) {
      setFailure((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Page title="SOC" subtitle="The daily work of a security analyst, on Windows and network logs.">
      <Section title="Alert queue" aside="No VM needed.">
        <p className="reading">
          A shift puts alerts from several companies in one queue. Some are attacks and some only look like one. Search each
          company's logs, close the false alarms, escalate the rest, then build a timeline and write up what you found.
        </p>
        <p className="mt-3 flex flex-wrap items-center gap-x-4 text-sm text-muted">
          <Difficulty level={data.difficulty} />
          <span>About {data.estimatedMinutes} minutes</span>
          {data.completed > 0 && <span>{data.completed} finished · best {data.bestScore}</span>}
        </p>
        <p className="mt-2 text-sm text-muted"><span className="font-semibold">Skills:</span> {data.skills.map(skillName).join(', ')}</p>
        <Alert>{failure}</Alert>
        {!data.available && <p className="note mt-3 text-sm [--note:var(--warn)]">The alert queue needs Veyra, which this copy of VeyraLabs was built without.</p>}
        <div className="mt-4">
          {data.openAttemptId ? (
            <Button asChild><Link to={`/attempts/${data.openAttemptId}`}>Continue your shift</Link></Button>
          ) : (
            <Button disabled={!data.available || busy} onClick={start}>
              {busy ? <><Loader2 size={16} className="animate-spin" /> Generating the logs…</> : 'Start a shift'}
            </Button>
          )}
        </div>
      </Section>

      {past.length > 0 && (
        <Section title="Past shifts">
          <ul className="divide-y divide-line">
            {past.slice(0, 10).map((a) => (
              <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2.5 first:pt-0">
                <Link to={`/attempts/${a.id}`} className="link">{when(a.startedAt)}</Link>
                <span className={cn('font-semibold', a.debrief?.card.resolved ? 'text-good' : 'text-warn')}>
                  {a.debrief?.card.resolved ? 'Solved' : 'Not solved'} · <span className="tabular-nums">{a.debrief?.card.score}</span>
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="Single cases">
        <p className="reading">
          To work through one incident question by question, with hints, take an <Link to="/problems#investigations" className="link">investigation</Link>.
        </p>
      </Section>
    </Page>
  )
}
