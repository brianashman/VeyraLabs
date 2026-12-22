import { Check, Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import ConfirmButton from '../components/ConfirmButton'
import { Fold, Hint } from '../components/disclosure'
import Investigations from '../components/Investigations'
import { Alert, Button, Difficulty, Loading, Modal, Page, Section } from '../components/ui'
import { difficultyName, post, request, useApi, type Attempt, type Exercise, type Lab } from '../lib/api'

export default function ProblemsPage() {
  const { data, error, reload } = useApi<Exercise[]>('/api/exercises')
  const { data: labs } = useApi<Lab[]>('/api/labs')
  const [level, setLevel] = useState(0)
  const [chosen, setChosen] = useState<Exercise>()
  const [labId, setLabId] = useState('')
  const [approved, setApproved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const navigate = useNavigate()
  // Create links here with ?start=id to open the new exercise straight away.
  const [search, setSearch] = useSearchParams()
  const wanted = search.get('start')
  useEffect(() => {
    const exercise = data?.find((e) => e.id === wanted)
    if (!exercise) return
    setChosen(exercise)
    setSearch({}, { replace: true })
  }, [data, wanted, setSearch])
  // Whether the chosen VM gives each problem its own container. Unknown (undefined) while it is being asked.
  const [boxes, setBoxes] = useState<{ labId: string; on: boolean }>()
  useEffect(() => {
    if (!labId) return
    let current = true
    // A VM that cannot be asked is treated as having none, so starting still reports the real problem.
    request<boolean>(`/api/labs/${labId}/boxes`).then((on) => current && setBoxes({ labId, on }), () => current && setBoxes({ labId, on: false }))
    return () => { current = false }
  }, [labId])
  const boxed = boxes?.labId === labId ? boxes.on : undefined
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
      const attempt = await post<Attempt>('/api/attempts', { exerciseId: chosen!.id, labId: labId || null, confirmed: approved || !!boxed })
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
      <div key={level} className="appear">
      {shown.map((l) => {
        const entries = ordered.filter((e) => e.difficulty === l)
        return (
          <Section key={l} title={difficultyName(l)} aside={`${entries.filter((e) => e.solved).length} of ${entries.length} solved`}
            fold={{ id: `problems.${l}`, defaultOpen: true, summary: `${entries.length} ${entries.length === 1 ? 'problem' : 'problems'}` }}>
            <ol className="divide-y divide-line">
              {entries.map((exercise) => (
                <li key={exercise.id} className="grid grid-cols-[2.25rem_minmax(0,1fr)] py-4 first:pt-0 last:pb-0">
                  <span className="font-serif text-xl text-muted tabular-nums" aria-hidden>{ordered.indexOf(exercise) + 1}</span>
                  <article>
                    <h3 className="font-serif text-xl leading-snug font-semibold">{exercise.title}</h3>
                    <p className="mt-1 flex flex-wrap items-center gap-x-4 text-sm text-muted">
                      <span>{exercise.category}</span>
                      <Difficulty level={exercise.difficulty} />
                      <span>About {exercise.estimatedMinutes} minutes</span>
                      {exercise.custom && <span className="font-semibold">Made by you</span>}
                      {exercise.solved && <span className="inline-flex items-center gap-1 font-semibold text-good"><Check size={14} strokeWidth={3} aria-hidden /> Solved · best {exercise.bestScore}</span>}
                    </p>
                    <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
                      <Fold id={`ticket.${exercise.id}`} title="Read the ticket" titleClassName="text-sm" className="min-w-0 flex-1 basis-72">
                        <p className="reading">{exercise.ticket}</p>
                        <p className="mt-2 text-sm text-muted"><span className="font-semibold">You should know:</span> {exercise.prerequisites.join(', ')}</p>
                      </Fold>
                      <div className="flex flex-wrap gap-2">
                        {exercise.custom && (
                          <ConfirmButton variant="ghost" title="Remove this exercise?" confirm="Remove"
                            description="It leaves Problems. Your history with it is kept, and its Create session can put it back."
                            action={async () => { await request(`/api/exercises/${exercise.id}`, 'DELETE'); reload() }}>
                            Remove
                          </ConfirmButton>
                        )}
                        <Button variant={exercise.solved ? 'secondary' : 'primary'} onClick={() => open(exercise)}>
                          {exercise.attempts ? 'Try again' : 'Take this ticket'}
                        </Button>
                      </div>
                    </div>
                  </article>
                </li>
              ))}
            </ol>
          </Section>
        )
      })}
      {!level && <Investigations />}
      </div>

      <Modal open={!!chosen} onClose={() => !busy && setChosen(undefined)} title={chosen?.title ?? ''} description="Choose where to work.">
        <div className="space-y-4">
          <p className="reading border-l-3 border-accent pl-3">{chosen?.ticket}</p>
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
          {lab && boxed === undefined && <p className="delayed text-sm text-muted">Checking {lab.name}…</p>}
          {lab && boxed && (
            <p className="note appear text-sm [--note:var(--accent)]">
              This problem gets its own container<Hint about="a container">A walled-off space inside the VM with its own files and services. Deleting it leaves the VM untouched.</Hint> on <b>{lab.name}</b>, with its own files and services. Other problems can stay
              open, it saves itself, and the VM and its snapshots are not changed.
            </p>
          )}
          {lab && boxed === false && (
            <label className="note appear flex gap-3 text-sm [--note:var(--warn)]">
              <input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} disabled={busy} />
              <span>
                I approve changing <b>{lab.name}</b>. VeyraLabs will install a practice service and deliberately break it.
                Restoring later reverts the whole VM to its baseline snapshot.<Hint about="a baseline snapshot">A saved copy of the VM in its clean state, made from Settings. Restoring returns to it.</Hint>
              </span>
            </label>
          )}
          <Alert>{failure}</Alert>
          <Button size="lg" className="w-full" onClick={start} disabled={busy || (!!lab && !boxed && !approved)}>
            {busy ? <><Loader2 size={18} className="animate-spin" /> Preparing the environment…</> : 'Start exercise'}
          </Button>
        </div>
      </Modal>
    </Page>
  )
}
