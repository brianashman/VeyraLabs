import { Check, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import LabProgress from '../components/LabProgress'
import { Alert, Button, Difficulty, Loading, Modal, Page, Section } from '../components/ui'
import { difficultyName, post, useApi, type Attempt, type Exercise, type Lab } from '../lib/api'

export default function ProblemsPage() {
  const { data, error } = useApi<Exercise[]>('/api/exercises')
  const { data: labs } = useApi<Lab[]>('/api/labs')
  const [level, setLevel] = useState(0)
  const [chosen, setChosen] = useState<Exercise>()
  const [labId, setLabId] = useState('')
  const [approved, setApproved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const navigate = useNavigate()
  if (!data) return <Loading error={error} />

  const lab = labs?.find((l) => l.id === labId)
  const open = (exercise: Exercise) => {
    setChosen(exercise)
    setApproved(false)
    setFailure('')
  }
  const start = async () => {
    setBusy(true)
    setFailure('')
    try {
      const attempt = await post<Attempt>('/api/attempts', { exerciseId: chosen!.id, labId: labId || null, confirmed: approved })
      navigate(`/attempts/${attempt.id}`)
    } catch (e) {
      setFailure((e as Error).message)
      setBusy(false)
    }
  }
  const levels = [...new Set(data.map((e) => e.difficulty))].sort()
  const shown = levels.filter((l) => !level || l === level)
  // Numbers follow the full list, so a problem keeps its number when the list is filtered.
  const ordered = [...data].sort((a, b) => a.difficulty - b.difficulty)

  return (
    <Page title="Problems" subtitle="Realistic tickets. Find the cause, fix it, explain it."
      actions={
        <label className="flex items-center gap-2 text-sm font-semibold text-muted">
          Difficulty
          <select className="w-40" value={level} onChange={(e) => setLevel(Number(e.target.value))}>
            <option value={0}>All</option>
            {levels.map((l) => <option key={l} value={l}>{difficultyName(l)}</option>)}
          </select>
        </label>
      }>
      <div>
      {shown.map((l) => {
        const entries = ordered.filter((e) => e.difficulty === l)
        return (
          <Section key={l} title={difficultyName(l)} aside={`${entries.filter((e) => e.solved).length} of ${entries.length} solved`}>
            <ol className="divide-y divide-line">
              {entries.map((exercise) => (
                <li key={exercise.id} className="grid grid-cols-[2.25rem_minmax(0,1fr)] py-6 first:pt-0 last:pb-0">
                  <span className="font-serif text-xl text-muted tabular-nums" aria-hidden>{ordered.indexOf(exercise) + 1}</span>
                  <article>
                    <h3 className="font-serif text-xl leading-snug font-semibold">{exercise.title}</h3>
                    <p className="mt-1 flex flex-wrap items-center gap-x-4 text-sm text-muted">
                      <span>{exercise.category}</span>
                      <Difficulty level={exercise.difficulty} />
                      <span>About {exercise.estimatedMinutes} minutes</span>
                      {exercise.solved && <span className="inline-flex items-center gap-1 font-semibold text-good"><Check size={14} strokeWidth={3} aria-hidden /> Solved · best {exercise.bestScore}</span>}
                    </p>
                    <p className="reading mt-3">{exercise.ticket}</p>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-sm text-muted"><span className="font-semibold">You should know:</span> {exercise.prerequisites.join(', ')}</p>
                      <Button variant={exercise.solved ? 'secondary' : 'primary'} onClick={() => open(exercise)}>
                        {exercise.attempts ? 'Try again' : 'Take this ticket'}
                      </Button>
                    </div>
                  </article>
                </li>
              ))}
            </ol>
          </Section>
        )
      })}
      </div>

      <Modal open={!!chosen} onClose={() => !busy && setChosen(undefined)} title={chosen?.title ?? ''} description="Choose where to work.">
        <div className="space-y-4">
          <label className="block font-semibold">
            Environment
            <select className="mt-1 font-normal" value={labId} onChange={(e) => { setLabId(e.target.value); setApproved(false) }} disabled={busy}>
              <option value="">Simulated server (no VM needed)</option>
              {labs?.map((l) => <option key={l.id} value={l.id}>Real VM: {l.name} ({l.host})</option>)}
            </select>
          </label>
          {!lab && (
            <p className="text-sm text-muted">
              A built-in simulation of an Ubuntu server with a limited command set. To practice on a real machine,{' '}
              <Link to="/settings" className="link">register a lab VM</Link>.
            </p>
          )}
          {lab && (
            <label className="note flex gap-3 text-sm [--note:var(--warn)]">
              <input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} disabled={busy} />
              <span>
                I approve changing <b>{lab.name}</b>. VeyraLabs will install a practice service and deliberately break it.
                Restoring later reverts the whole VM to its <code>veyralab-baseline</code> snapshot.
              </span>
            </label>
          )}
          <LabProgress active={busy && !!lab} />
          <Alert>{failure}</Alert>
          <Button size="lg" className="w-full" onClick={start} disabled={busy || (!!lab && !approved)}>
            {busy ? <><Loader2 size={18} className="animate-spin" /> Preparing the environment…</> : 'Start exercise'}
          </Button>
        </div>
      </Modal>
    </Page>
  )
}
