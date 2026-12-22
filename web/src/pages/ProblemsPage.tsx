import { CheckCircle2, Clock, Loader2, Play } from 'lucide-react'
import { motion } from 'motion/react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Alert, Badge, Button, Card, Difficulty, Loading, Modal, Page } from '../components/ui'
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

  return (
    <Page title="Problems" subtitle="Realistic tickets. Find the cause, fix it, explain it."
      actions={
        <label className="flex items-center gap-2 text-sm text-muted">
          Difficulty
          <select className="w-40" value={level} onChange={(e) => setLevel(Number(e.target.value))}>
            <option value={0}>All</option>
            {levels.map((l) => <option key={l} value={l}>{difficultyName(l)}</option>)}
          </select>
        </label>
      }>
      <div className="grid gap-4 md:grid-cols-2">
        {data.filter((e) => !level || e.difficulty === level).map((exercise, i) => (
          <motion.div key={exercise.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} whileHover={{ y: -4 }}>
            <Card className="flex h-full flex-col transition-colors hover:border-accent/60">
              <div className="flex items-center gap-3">
                <Badge>{exercise.category}</Badge>
                <Difficulty level={exercise.difficulty} />
                <span className="flex items-center gap-1 text-xs text-muted"><Clock size={12} /> {exercise.estimatedMinutes} min</span>
                {exercise.solved && <Badge className="ml-auto bg-good/15 text-good"><CheckCircle2 size={12} /> Solved · best {exercise.bestScore}</Badge>}
              </div>
              <h2 className="mt-3 text-xl font-bold">{exercise.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">{exercise.ticket}</p>
              <p className="mt-3 text-xs text-muted">You should know: {exercise.prerequisites.join(', ')}</p>
              <Button className="mt-5 self-start" onClick={() => open(exercise)}>
                <Play size={16} /> {exercise.attempts ? 'Try again' : 'Start'}
              </Button>
            </Card>
          </motion.div>
        ))}
      </div>

      <Modal open={!!chosen} onClose={() => !busy && setChosen(undefined)} title={chosen?.title ?? ''} description="Choose where to work.">
        <div className="space-y-4">
          <label className="block text-sm font-medium">
            Environment
            <select className="mt-1" value={labId} onChange={(e) => { setLabId(e.target.value); setApproved(false) }} disabled={busy}>
              <option value="">Simulated server (no VM needed)</option>
              {labs?.map((l) => <option key={l.id} value={l.id}>Real VM: {l.name} ({l.host})</option>)}
            </select>
          </label>
          {!lab && (
            <p className="text-sm text-muted">
              A built-in simulation of an Ubuntu server with a limited command set. To practice on a real machine,{' '}
              <Link to="/settings" className="text-accent underline">register a lab VM</Link>.
            </p>
          )}
          {lab && (
            <label className="flex gap-3 rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm">
              <input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} disabled={busy} />
              <span>
                I approve changing <b>{lab.name}</b>. VeyraLabs will install a practice service and deliberately break it.
                Restoring later reverts the whole VM to its <code>veyralab-baseline</code> snapshot.
              </span>
            </label>
          )}
          <Alert>{failure}</Alert>
          <Button size="lg" className="w-full" onClick={start} disabled={busy || (!!lab && !approved)}>
            {busy ? <><Loader2 size={18} className="animate-spin" /> Preparing the environment…</> : 'Start exercise'}
          </Button>
        </div>
      </Modal>
    </Page>
  )
}
