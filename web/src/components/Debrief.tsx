import { Loader2, Send, Sparkles, Square } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { post, type Attempt, type Review } from '../lib/api'
import { Alert, Button, Card, Meter } from './ui'

/** The model's view of the written explanation. The machine checks above stay authoritative. */
export function ExplanationReview({ attempt, onReviewed }: { attempt: Attempt; onReviewed: (review: Review) => void }) {
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const request = useRef<AbortController>(null)
  useEffect(() => () => request.current?.abort(), [])

  const run = async () => {
    const controller = (request.current = new AbortController())
    setBusy(true)
    setFailure('')
    try {
      onReviewed(await post<Review>(`/api/attempts/${attempt.id}/review`, {}, controller.signal))
    } catch (e) {
      if (!controller.signal.aborted) setFailure((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const review = attempt.review

  return (
    <Card>
      <h2 className="flex items-center gap-2 text-sm font-bold"><Sparkles size={16} className="text-accent" /> AI feedback on your explanation</h2>
      {!review && !busy && <p className="mt-1 text-xs text-muted">Graded by your local model. It never changes your score.</p>}
      {review && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-3 space-y-2 text-sm">
          <div className="flex items-center justify-between"><b>{review.verdict}</b><span className="text-muted tabular-nums">{review.causeScore}/4</span></div>
          <Meter value={review.causeScore * 25} />
          {review.strengths && <p><b className="text-good">Good.</b> {review.strengths}</p>}
          {review.gaps && <p><b className="text-warn">Missing.</b> {review.gaps}</p>}
          {review.nextStep && <p><b className="text-accent">Try next.</b> {review.nextStep}</p>}
          <p className="text-xs text-muted">{review.model}. A model can be wrong: check it against the root cause.</p>
        </motion.div>
      )}
      <Alert>{failure}</Alert>
      <div className="mt-3 flex gap-2">
        {busy ? (
          <>
            <Button size="sm" variant="secondary" disabled><Loader2 size={14} className="animate-spin" /> Thinking…</Button>
            <Button size="sm" variant="ghost" onClick={() => request.current?.abort()}>Cancel</Button>
          </>
        ) : <Button size="sm" variant="secondary" onClick={run}>{review ? 'Grade again' : 'Grade my explanation'}</Button>}
      </div>
    </Card>
  )
}

// Models often answer in Markdown. Only code and bold are styled; everything else stays as written, never as HTML.
const formatted = (text: string) => text.split(/(```[\s\S]*?```|`[^`\n]+`|\*\*[^*\n]+\*\*)/).map((part, i) =>
  part.startsWith('```') && part.length >= 6 ? <code key={i} className="my-1 block overflow-x-auto rounded-lg bg-bg p-2 font-mono text-xs">{part.replace(/^```\w*\n?|\n?```$/g, '')}</code>
    : part.startsWith('`') && part.endsWith('`') && part.length > 2 ? <code key={i} className="rounded bg-bg px-1 text-[0.85em]">{part.slice(1, -1)}</code>
    : part.startsWith('**') && part.endsWith('**') && part.length > 4 ? <b key={i}>{part.slice(2, -2)}</b> : part)

/** Follow-up questions after submission, streamed as the model writes. */
export function TutorChat({ attempt, onAnswered }: { attempt: Attempt; onAnswered: () => void }) {
  const [question, setQuestion] = useState('')
  const [pending, setPending] = useState<{ question: string; answer: string }>()
  const [failure, setFailure] = useState('')
  const request = useRef<AbortController>(null)
  useEffect(() => () => request.current?.abort(), [])

  const ask = async (event: FormEvent) => {
    event.preventDefault()
    const text = question.trim()
    if (!text || pending) return
    const controller = (request.current = new AbortController())
    setQuestion('')
    setFailure('')
    setPending({ question: text, answer: '' })
    try {
      const response = await fetch(`/api/attempts/${attempt.id}/chat`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }), signal: controller.signal,
      })
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.error ?? `The request failed (${response.status}).`)
      const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
      for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
        const piece = chunk.value
        setPending((p) => p && { ...p, answer: p.answer + piece })
      }
    } catch (e) {
      if (!controller.signal.aborted) {
        setFailure((e as Error).message)
        setQuestion(text)
      }
    } finally {
      // The server saves partial answers too, so reload rather than guess.
      setTimeout(() => { onAnswered(); setPending(undefined) }, controller.signal.aborted ? 400 : 0)
    }
  }

  const log = useRef<HTMLDivElement>(null)
  // Follow the newest text as it streams in.
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }) }, [attempt.tutor.length, pending?.answer, pending?.question])

  const messages = [
    ...attempt.tutor,
    ...(pending ? [{ role: 'user', content: pending.question }, { role: 'assistant', content: pending.answer || '…' }] : []),
  ]
  return (
    <Card>
      <h2 className="text-sm font-bold">Ask the tutor</h2>
      <div ref={log} className="mt-2 max-h-80 space-y-2 overflow-y-auto" aria-live="polite">
        {messages.map((m, i) => (
          <p key={i} className={m.role === 'user' ? 'ml-8 rounded-xl bg-accent/15 p-3 text-sm' : 'mr-4 rounded-xl bg-raised p-3 text-sm whitespace-pre-wrap'}>
            {m.role === 'user' ? m.content : formatted(m.content)}
          </p>
        ))}
      </div>
      <Alert>{failure}</Alert>
      <form onSubmit={ask} className="mt-2 flex gap-2">
        <input aria-label="Question for the tutor" placeholder="Why did that fix work?" maxLength={2000} value={question} onChange={(e) => setQuestion(e.target.value)} />
        {pending
          ? <Button type="button" variant="secondary" onClick={() => request.current?.abort()} aria-label="Stop"><Square size={14} /></Button>
          : <Button type="submit" disabled={!question.trim()} aria-label="Send"><Send size={14} /></Button>}
      </form>
    </Card>
  )
}
