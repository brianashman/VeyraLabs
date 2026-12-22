import { Link } from 'react-router'
import RestoreButton from '../components/RestoreButton'
import { Badge, Card, Difficulty, Loading, Page, cn } from '../components/ui'
import { useApi, when, type Attempt } from '../lib/api'

export default function HistoryPage() {
  const { data, error, reload } = useApi<Attempt[]>('/api/attempts')
  if (!data) return <Loading error={error} />
  return (
    <Page title="History" subtitle="Every attempt, kept on this computer.">
      {data.length === 0 && <p className="text-muted">No attempts yet.</p>}
      <ul className="space-y-3">
        {data.map((a) => (
          <li key={a.id} style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 84px' }}>
            <Card className="flex flex-wrap items-center gap-4 py-4">
              <Difficulty level={a.difficulty} />
              <div className="min-w-0 flex-1">
                <Link to={`/attempts/${a.id}`} className="font-semibold hover:text-accent">{a.title}</Link>
                <p className="text-xs text-muted">{when(a.startedAt)} · {a.environment} · {a.hints.length} hints</p>
              </div>
              {a.debrief ? (
                <Badge className={cn(a.debrief.card.resolved ? 'bg-good/15 text-good' : 'bg-warn/15 text-warn')}>
                  {a.debrief.card.resolved ? 'Resolved' : 'Unresolved'} · {a.debrief.card.score}
                </Badge>
              ) : <Badge>{a.status}</Badge>}
              {a.needsRestore && <RestoreButton attempt={a} onRestored={reload} />}
            </Card>
          </li>
        ))}
      </ul>
    </Page>
  )
}
