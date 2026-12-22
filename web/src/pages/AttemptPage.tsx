import { CheckCircle2, Lightbulb, Loader2, XCircle } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import Terminal from '../components/Terminal'
import { Celebration, Ring } from '../components/visuals'
import { Alert, Badge, Button, Card, Difficulty, Loading, Modal, cn } from '../components/ui'
import { post, skillName, useApi, type Attempt } from '../lib/api'
import RestoreButton from '../components/RestoreButton'
import { ExplanationReview, TutorChat } from '../components/Debrief'

export default function AttemptPage() {
  const { id } = useParams()
  const { data: attempt, error, setData, reload } = useApi<Attempt>(`/api/attempts/${id}`)
  const [hypothesis, setHypothesis] = useState('')
  const [explanation, setExplanation] = useState('')
  const [busy, setBusy] = useState('')
  const [failure, setFailure] = useState('')
  const [celebrate, setCelebrate] = useState(false)
  const [abandoning, setAbandoning] = useState(false)
  const navigate = useNavigate()

  useEffect(() => setHypothesis(attempt?.hypothesis ?? ''), [attempt?.hypothesis])
  if (!attempt) return <Loading error={error} />

  const act = async (name: string, url: string, body: unknown = {}) => {
    setBusy(name)
    setFailure('')
    try {
      const next = await post<Attempt>(`/api/attempts/${attempt.id}/${url}`, body)
      setData(next)
      if (name === 'submit' && next.debrief?.card.resolved) setCelebrate(true)
    } catch (e) {
      setFailure((e as Error).message)
    } finally {
      setBusy('')
    }
  }
  const active = attempt.status === 'active'
  // Simulated servers can be rebuilt at once; a real VM goes through restore and approval first.
  const replay = async (seed: number | null) => {
    setBusy('replay')
    setFailure('')
    try {
      const next = await post<Attempt>('/api/attempts', { exerciseId: attempt.exerciseId, seed })
      navigate(`/attempts/${next.id}`)
    } catch (e) {
      setFailure((e as Error).message)
      setBusy('')
    }
  }
  const card = attempt.debrief?.card

  return (
    <main className="flex h-screen min-h-[640px] flex-col gap-4 p-4 lg:flex-row">
      {celebrate && <Celebration />}
      <section className="flex min-h-0 flex-col gap-3 overflow-y-auto pr-1 lg:w-[360px] lg:shrink-0 xl:w-[430px]">
        <Card>
          <div className="flex flex-wrap items-center gap-2">
            <Difficulty level={attempt.difficulty} />
            <Badge className={attempt.labId ? 'bg-good/15 text-good' : 'bg-warn/15 text-warn'}>{attempt.environment}</Badge>
            {active ? <Timer since={attempt.startedAt} /> : <Badge>{attempt.status}</Badge>}
          </div>
          <h1 className="mt-3 text-xl font-bold">{attempt.title}</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">{attempt.ticket}</p>
        </Card>

        {attempt.debrief && card && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <Card className={cn(card.resolved ? 'border-good/50' : 'border-warn/50')}>
              <div className="flex items-center gap-4">
                <Ring value={card.score / 100} size={104} label={String(card.score)} caption="score" />
                <div>
                  <h2 className="text-lg font-bold">{card.resolved ? 'Resolved' : 'Not resolved yet'}</h2>
                  <p className="text-sm text-muted">{card.xp > 0 ? `+${card.xp} XP` : 'No XP this time. It will be worth another try.'}</p>
                </div>
              </div>
              <ul className="mt-4 space-y-2">
                {card.checks.map((c, i) => (
                  <motion.li key={c.id} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.08 }} className="flex gap-2 text-sm">
                    {c.passed ? <CheckCircle2 size={18} className="shrink-0 text-good" /> : <XCircle size={18} className="shrink-0 text-bad" />}
                    <span>{c.label}<span className="sr-only">{c.passed ? ': passed' : ': failed'}</span>{c.collateral && <span className="text-muted"> · side effect</span>}</span>
                  </motion.li>
                ))}
              </ul>
              <dl className="mt-4 space-y-1 border-t border-line pt-3 text-sm">
                {card.breakdown.map((b) => (
                  <div key={b.label} className="flex justify-between gap-3"><dt className="text-muted">{b.label}</dt><dd className="tabular-nums">{b.points > 0 ? '+' : ''}{b.points}</dd></div>
                ))}
              </dl>
              <h3 className="mt-4 text-sm font-bold">Root cause</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">{attempt.debrief.rootCause}</p>
              <h3 className="mt-4 text-sm font-bold">Your explanation</h3>
              <p className="mt-1 text-sm whitespace-pre-wrap text-muted">{attempt.explanation}</p>
              <h3 className="mt-4 text-sm font-bold">What this trained</h3>
              <ul className="mt-1 list-disc pl-5 text-sm text-muted">{attempt.debrief.learningObjectives.map((o) => <li key={o}>{o}</li>)}</ul>
              <div className="mt-3 flex flex-wrap gap-2">{attempt.debrief.skills.map((s) => <Badge key={s}>{skillName(s)}</Badge>)}</div>
            </Card>
          </motion.div>
        )}

        {attempt.debrief && (
          <>
            <ExplanationReview attempt={attempt} onReviewed={(review) => setData({ ...attempt, review })} />
            <TutorChat attempt={attempt} onAnswered={reload} />
          </>
        )}

        {active && (
          <>
            <Card>
              <label className="text-sm font-bold" htmlFor="hypothesis">Your hypothesis</label>
              <p className="text-xs text-muted">What do you suspect, and why? Required before the first hint.</p>
              <textarea id="hypothesis" className="mt-2" rows={3} value={hypothesis} onChange={(e) => setHypothesis(e.target.value)} />
              <Button size="sm" variant="secondary" className="mt-2" disabled={!!busy || hypothesis.trim().length < 20 || hypothesis === attempt.hypothesis}
                onClick={() => act('hypothesis', 'hypothesis', { text: hypothesis })}>
                {attempt.hypothesis && hypothesis === attempt.hypothesis ? 'Saved' : 'Save hypothesis'}
              </Button>
            </Card>

            <Card>
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">Hints <span className="font-normal text-muted">{attempt.hints.length}/{attempt.hintCount} · −10 points each</span></h2>
                <Button size="sm" variant="secondary" disabled={!!busy || !attempt.hypothesis || attempt.hints.length >= attempt.hintCount}
                  onClick={() => act('hint', 'hints')}>
                  <Lightbulb size={14} /> Get a hint
                </Button>
              </div>
              <AnimatePresence>
                {attempt.hints.map((h) => (
                  <motion.p key={h.level} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="mt-3 rounded-xl bg-raised p-3 text-sm">
                    <b className="text-accent">Hint {h.level}.</b> {h.text}
                  </motion.p>
                ))}
              </AnimatePresence>
            </Card>

            <Card>
              <label className="text-sm font-bold" htmlFor="explanation">Submit your fix</label>
              <p className="text-xs text-muted">Explain the cause and what you changed. The machine is then checked.</p>
              <textarea id="explanation" className="mt-2" rows={4} value={explanation} onChange={(e) => setExplanation(e.target.value)} />
              <div className="mt-2 flex gap-2">
                <Button disabled={!!busy || explanation.trim().length < 20} onClick={() => act('submit', 'submit', { text: explanation })}>
                  {busy === 'submit' ? <><Loader2 size={16} className="animate-spin" /> Checking…</> : 'Check my work'}
                </Button>
                <Button variant="ghost" disabled={!!busy} onClick={() => setAbandoning(true)}>Give up</Button>
              </div>
            </Card>
          </>
        )}

        <Alert>{failure}</Alert>
        {attempt.needsRestore && <RestoreButton attempt={attempt} onRestored={setData} />}
        {!active && !attempt.labId && (
          <div className="grid grid-cols-2 gap-2">
            <Button disabled={!!busy} onClick={() => replay(null)}>New variation</Button>
            <Button variant="secondary" disabled={!!busy} onClick={() => replay(attempt.seed)}>Replay this one</Button>
          </div>
        )}
        {!active && <Button asChild variant="secondary"><Link to="/problems">Back to problems</Link></Button>}
      </section>

      <section className="min-h-[360px] flex-1">
        {attempt.environmentAvailable ? <Terminal attemptId={attempt.id} /> : (
          <Card className="grid h-full place-items-center text-center text-muted">This environment has ended.</Card>
        )}
      </section>

      <Modal open={abandoning} onClose={() => setAbandoning(false)} title="Give up on this attempt?"
        description={attempt.labId ? 'The VM stays as it is until you restore it.' : 'The simulated server is discarded.'}>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setAbandoning(false)}>Keep trying</Button>
          <Button variant="danger" onClick={() => { setAbandoning(false); void act('abandon', 'abandon') }}>Give up</Button>
        </div>
      </Modal>
    </main>
  )
}

function Timer({ since }: { since: string }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.floor((now - Date.parse(since)) / 1000))
  return <Badge className="ml-auto tabular-nums">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</Badge>
}
