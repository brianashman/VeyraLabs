import { Loader2, Pause, Play, Square } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { post, request, difficultyName, type Attempt } from '../lib/api'
import { Alert, Button, cn } from './ui'
import { formatted } from './Debrief'
import { ModelNeeded } from './ModelPicker'
import { useAiReady } from '../lib/models'

type Step = { kind: 'look' | 'change' | 'confirm'; command: string; why: string; ran: boolean; output: string; reading: string }
type Next = { exerciseId: string; title: string; difficulty: number; estimatedMinutes: number }
type View = { unavailable: string; started: boolean; done: number; total: number; steps: Step[]; next: Next | null }
type Said = { text: string; by: string; note: string }

const kinds = { look: 'Look', change: 'Change', confirm: 'Look again' }

// What has been said is kept for this tab, so a reload does not ask the model again or change what was read.
function kept(key: string): Record<string, Said> {
  try { return JSON.parse(sessionStorage.getItem(key) ?? '{}') } catch { return {} }
}

/** The tested solution played one step at a time on the learner's own simulated server. */
export default function Walkthrough({ attempt, onRan, onTakeOver, onFinished }:
  { attempt: Attempt; onRan: () => void; onTakeOver: () => void; onFinished: (attempt: Attempt) => void }) {
  const url = `/api/attempts/${attempt.id}/walk`
  const store = `veyralabs.walk.${attempt.id}.${attempt.events.filter((e) => e.action === 'Started over').length}`
  const [view, setView] = useState<View>()
  const [said, setSaid] = useState(() => kept(store))
  const [playing, setPlaying] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const asked = useRef(new Set<string>())
  const current = useRef<HTMLLIElement>(null)

  useEffect(() => {
    request<View>(url).then(setView, (e: Error) => setFailure(e.message))
  }, [url])
  useEffect(() => sessionStorage.setItem(store, JSON.stringify(said)), [store, said])

  const say = useCallback((step: number, after: boolean) => {
    const key = `${step}:${after ? 'after' : 'before'}`
    if (asked.current.has(key) || kept(store)[key]) return
    asked.current.add(key)
    post<Said>(`${url}/say`, { step, after }).then(
      (answer) => setSaid((all) => ({ ...all, [key]: answer })),
      () => asked.current.delete(key))
  }, [url, store])

  // What the last command showed is explained first, then what the next one is for.
  const done = view?.done ?? 0
  const total = view?.total ?? 0
  const readingLast = done === 0 || !!said[`${done - 1}:after`]
  useEffect(() => {
    if (!view?.started) return
    if (done > 0) say(done - 1, true)
    if (done < total && readingLast) say(done, false)
  }, [view?.started, done, total, readingLast, say])

  useEffect(() => { current.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [done, readingLast])

  const run = useCallback(async () => {
    setBusy(true)
    setFailure('')
    try {
      setView(await post<View>(`${url}/run`, { step: done }))
      onRan()
    } catch (e) {
      setPlaying(false)
      setFailure((e as Error).message)
    } finally {
      setBusy(false)
    }
  }, [url, done, onRan])

  // Playing moves on only once both texts are on screen, and leaves time to read them.
  const next = said[`${done}:before`]
  const last = said[`${done - 1}:after`]
  useEffect(() => {
    if (!playing || busy || done >= total || !next) return
    const words = `${last?.text ?? ''} ${next.text}`.split(/\s+/).length
    const timer = setTimeout(run, Math.min(20000, 2500 + words * 220))
    return () => clearTimeout(timer)
  }, [playing, busy, done, total, next, last, run])

  if (!view) return <><p className="delayed mt-6 font-serif text-muted italic">Laying out the steps…</p><Alert>{failure}</Alert></>
  if (view.unavailable) return <p className="note mt-6 [--note:var(--warn)]">{view.unavailable}</p>
  const finished = done >= total

  const finish = async () => {
    setBusy(true)
    setFailure('')
    try {
      onFinished(await post<Attempt>(`/api/attempts/${attempt.id}/submit`, { text: '' }))
    } catch (e) {
      setFailure((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="walk-title" className="mt-6">
      <div className="flex items-baseline justify-between gap-3 border-b border-ink pb-1">
        <h2 id="walk-title" className="font-serif text-lg font-semibold">Walkthrough</h2>
        <span className="text-sm text-muted tabular-nums">{finished ? `All ${total} steps run` : `Step ${done + 1} of ${total}`}</span>
      </div>
      <div className="h-0.5 bg-line" role="progressbar" aria-label="Steps run" aria-valuenow={done} aria-valuemin={0} aria-valuemax={total}>
        <div className="h-full bg-accent transition-[width]" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
      </div>
      <p className="mt-2 text-sm text-muted">The commands are this problem's tested solution, plus looks that change nothing. This attempt counts as practice.</p>

      <ol aria-live="polite">
        {view.steps.map((step, i) => {
          const before = said[`${i}:before`]
          const after = said[`${i}:after`]
          const here = i === done
          return (
            <li key={i} ref={here || (finished && i === done - 1) ? current : undefined} className={cn('appear border-b border-line py-3', here && !readingLast && 'opacity-50')}>
              <p className="label">{i + 1}. {kinds[step.kind]}</p>
              {(before || here) && (before
                ? <p className="reading-face mt-1">{before.text}</p>
                : <p className="delayed mt-1 font-serif text-muted italic">Thinking about why…</p>)}
              <pre className={cn('mt-2 border-l-3 py-1 pl-3 font-mono text-sm break-all whitespace-pre-wrap', here ? 'border-accent' : 'border-line')}>{step.command}</pre>
              {here && before && <Source said={before} />}
              {step.ran && (
                <>
                  <p className="label mt-3">What it showed</p>
                  {after ? <p className="reading-face mt-1">{after.text}</p>
                    : i === done - 1 ? <p className="delayed mt-1 font-serif text-muted italic">Reading the output…</p>
                    : <p className="reading-face mt-1">{step.reading}</p>}
                  {after && i === done - 1 && <Source said={after} />}
                </>
              )}
            </li>
          )
        })}
      </ol>

      <Alert>{failure}</Alert>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {finished ? (
          <Button onClick={finish} disabled={busy}>{busy ? <><Loader2 size={16} className="animate-spin" /> Checking…</> : 'Check the machine'}</Button>
        ) : (
          <>
            <Button onClick={() => { setPlaying(false); run() }} disabled={busy || !readingLast}>
              {busy && <Loader2 size={16} className="animate-spin" />} Run this step
            </Button>
            <Button variant="secondary" onClick={() => setPlaying(!playing)}>
              {playing ? <><Pause size={14} /> Pause</> : <><Play size={14} /> Play</>}
            </Button>
          </>
        )}
        <Button variant="ghost" onClick={() => { setPlaying(false); onTakeOver() }}>Take over</Button>
      </div>

      <AskStep key={finished ? done - 1 : done} url={url} step={finished ? done - 1 : done} onAsk={() => setPlaying(false)} />
    </section>
  )
}

/** Says who wrote the paragraph above, because a model can be wrong. */
function Source({ said }: { said: Said }) {
  const text = said.by ? `Written by ${said.by}, which can be wrong. The terminal is what happened.` : said.note
  return text ? <p className="mt-1 text-xs text-muted">{text}</p> : null
}

function AskStep({ url, step, onAsk }: { url: string; step: number; onAsk: () => void }) {
  const ai = useAiReady()
  const [question, setQuestion] = useState('')
  const [asked, setAsked] = useState<{ question: string; answer: string }[]>([])
  const [streaming, setStreaming] = useState(false)
  const [failure, setFailure] = useState('')
  const control = useRef<AbortController>(null)
  useEffect(() => () => control.current?.abort(), [])

  const ask = async (event: FormEvent) => {
    event.preventDefault()
    const text = question.trim()
    if (!text || streaming || !ai.ready) return
    onAsk()
    const controller = (control.current = new AbortController())
    setQuestion('')
    setFailure('')
    setStreaming(true)
    setAsked((all) => [...all, { question: text, answer: '' }])
    const add = (piece: string) => setAsked((all) => [...all.slice(0, -1), { question: text, answer: all[all.length - 1].answer + piece }])
    try {
      const response = await fetch(`${url}/ask`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ step, text }), signal: controller.signal,
      })
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.error ?? `The request failed (${response.status}).`)
      const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
      for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) add(chunk.value)
    } catch (e) {
      if (!controller.signal.aborted) setFailure((e as Error).message)
    } finally {
      setStreaming(false)
    }
  }

  return (
    <div className="mt-4">
      {asked.map((a, i) => (
        <div key={i} className="appear mb-3 border-l-3 border-accent pl-3">
          <p className="label">You asked: <span className="normal-case">{a.question}</span></p>
          <p className="reading-face whitespace-pre-wrap">{a.answer ? formatted(a.answer) : '…'}</p>
        </div>
      ))}
      <Alert>{failure}</Alert>
      <form onSubmit={ask} className="flex gap-2">
        <input aria-label="Question about this step" placeholder="Ask about this step" maxLength={500} value={question} onChange={(e) => setQuestion(e.target.value)} />
        {streaming
          ? <Button type="button" variant="secondary" onClick={() => control.current?.abort()}><Square size={12} /> Stop</Button>
          : <Button type="submit" variant="secondary" disabled={!question.trim() || !ai.ready}>Ask</Button>}
      </form>
      <ModelNeeded placement="above" />
    </div>
  )
}

/** After a walkthrough: another problem on the same subject, to do without it. */
export function WalkNext({ attempt }: { attempt: Attempt }) {
  const navigate = useNavigate()
  const [next, setNext] = useState<Next | null>()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  useEffect(() => {
    request<View>(`/api/attempts/${attempt.id}/walk`).then((v) => setNext(v.next), (e: Error) => setFailure(e.message))
  }, [attempt.id])

  if (!next) return <Alert>{failure}</Alert>
  const start = async () => {
    setBusy(true)
    setFailure('')
    try {
      const started = await post<Attempt>('/api/attempts', { exerciseId: next.exerciseId })
      navigate(`/attempts/${started.id}`)
    } catch (e) {
      setFailure((e as Error).message)
      setBusy(false)
    }
  }
  return (
    <div className="mt-6 border-y border-ink py-4">
      <p className="label">Now one on your own</p>
      <p className="mt-1 font-serif text-lg font-semibold">{next.title}</p>
      <p className="text-sm text-muted">{difficultyName(next.difficulty)} · about {next.estimatedMinutes} minutes · same kind of problem</p>
      <Button className="mt-3" onClick={start} disabled={busy}>{busy && <Loader2 size={16} className="animate-spin" />} Try it alone</Button>
      <Alert>{failure}</Alert>
    </div>
  )
}
