import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Alert, Button } from '../components/ui'
import { difficultyName, post, useApi, type Attempt } from '../lib/api'
import type { InvestigationList } from '../lib/investigation'

/** How many to put in front of someone at once. The SOC pages have them all. */
const few = 4

/**
 * Security investigations waiting on the on-call laptop: ones already open, then unsolved ones, easiest first. Each
 * opens on its own page, where it is worked and graded. Nothing starts until one is opened.
 */
export default function Security() {
  const { data, error } = useApi<InvestigationList>('/api/investigations')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const navigate = useNavigate()
  // A screen closed while its investigation is being set up must not pull the person away.
  const shown = useRef(false)
  useEffect(() => { shown.current = true; return () => { shown.current = false } }, [])
  const waiting = (data?.available ? data.investigations : [])
    .filter((i) => i.openAttemptId || !i.solved)
    .sort((a, b) => Number(!!b.openAttemptId) - Number(!!a.openAttemptId) || a.difficulty - b.difficulty)
    .slice(0, few)
  const open = (id: string) => {
    setBusy(true)
    setFailure('')
    post<Attempt>('/api/investigations', { id })
      .then((attempt) => { if (shown.current) navigate(`/attempts/${attempt.id}`) })
      .catch((e: Error) => { setFailure(e.message); setBusy(false) })
  }
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
      <Alert>{error || failure}</Alert>
      <ul className="divide-y divide-line border-b border-line">
        {waiting.map((i) => (
          <li key={i.id} className="py-3 first:pt-0">
            <h3 className="font-serif text-lg font-semibold">{i.title}</h3>
            <p className="text-sm text-muted">{difficultyName(i.difficulty)} · about {i.estimatedMinutes} min</p>
            <p className="reading mt-1">{i.teaser}</p>
            <p className="mt-2">
              {i.openAttemptId
                ? <Button asChild size="sm"><Link to={`/attempts/${i.openAttemptId}`}>Continue</Link></Button>
                : <Button size="sm" disabled={busy} onClick={() => open(i.id)}>Investigate</Button>}
            </p>
          </li>
        ))}
      </ul>
      {data && waiting.length === 0 && <p className="text-muted">{data.available ? 'Nothing is waiting.' : 'Investigations are not available in this build.'}</p>}
      <p className="mt-3 text-sm"><Link className="link" to="/soc">Everything in SOC</Link></p>
    </div>
  )
}
