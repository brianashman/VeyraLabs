import { WritingChoice } from './Written'
import { Check, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { post, skillName, useApi, type Attempt } from '../lib/api'
import type { InvestigationList } from '../lib/investigation'
import DeleteProblem from './DeleteProblem'
import { Fold } from './disclosure'
import { Alert, Button, Difficulty, Section } from './ui'

/** The log investigations on the SOC page. Without Veyra they are shown greyed out, with how to turn them on. */
export default function Investigations({ deleted, remove, shown }:
  { deleted: string[]; remove: (id: string) => Promise<void>; shown: (i: { id: string; difficulty: number; estimatedMinutes: number }) => boolean }) {
  const { data, error } = useApi<InvestigationList>('/api/investigations')
  const [busy, setBusy] = useState('')
  const [failure, setFailure] = useState('')
  const navigate = useNavigate()
  if (!data) return <Alert>{error}</Alert>
  const offered = data.investigations.filter((i) => !deleted.includes(i.id) && shown(i))
  if (offered.length === 0) return null

  const start = async (id: string) => {
    setBusy(id)
    setFailure('')
    try {
      const attempt = await post<Attempt>('/api/investigations', { id })
      navigate(`/attempts/${attempt.id}`)
    } catch (e) {
      setFailure((e as Error).message)
      setBusy('')
    }
  }

  return (
    <Section id="investigations" title="Investigations" aside="Read the logs, work out what happened. No VM needed.">
      {!data.available && (
        <p className="note mb-4 text-sm [--note:var(--warn)]">
          Investigations need Veyra, which this copy of Veyra Labs was built without. Put a Veyra checkout in a folder named
          <code> Veyra</code> next to the Veyra Labs folder, then restart with <code>start.ps1</code>.
        </p>
      )}
      {data.available && <div className="mb-4"><WritingChoice /></div>}
      <Alert>{failure}</Alert>
      <ul className="divide-y divide-line">
        {offered.map((i) => (
          <li key={i.id} id={i.id} className={data.available ? 'py-5 first:pt-0 last:pb-0' : 'py-5 opacity-55 first:pt-0 last:pb-0'}>
            <h3 className="font-serif text-xl leading-snug font-semibold">{i.title}</h3>
            <p className="mt-1 flex flex-wrap items-center gap-x-4 text-sm text-muted">
              <Difficulty level={i.difficulty} />
              <span>About {i.estimatedMinutes} minutes</span>
              {i.solved && <span className="inline-flex items-center gap-1 font-semibold text-good"><Check size={14} strokeWidth={3} aria-hidden /> Solved · best {i.bestScore}</span>}
            </p>
            <Fold id={`problem.${i.id}`} title="Description" titleClassName="text-sm" className="mt-2">
              <p className="reading">{i.teaser}</p>
            </Fold>
            <p className="mt-2 text-sm text-muted"><span className="font-semibold">Skills:</span> {i.skills.map(skillName).join(', ')}</p>
            <div className="mt-3 flex flex-wrap justify-end gap-2">
              <DeleteProblem title={i.title} action={() => remove(i.id)} />
              {i.openAttemptId && <Button onClick={() => navigate(`/attempts/${i.openAttemptId}`)}>Continue</Button>}
              <Button variant={i.openAttemptId || i.solved ? 'secondary' : 'primary'} disabled={!data.available || !!busy} onClick={() => start(i.id)}>
                {busy === i.id ? <><Loader2 size={16} className="animate-spin" /> Generating the logs…</> : i.openAttemptId || i.attempts ? 'Start a new one' : 'Investigate'}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  )
}
