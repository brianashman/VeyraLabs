import { Loader2, Square } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import CopyButton from './CopyButton'
import { Fold } from './disclosure'
import { post, type Attempt, type Review } from '../lib/api'
import { Alert, Button, cn } from './ui'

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
    <section aria-label="AI feedback on your explanation" className="mt-5 border-t border-ink pt-2">
      <Fold id="debrief.review" title="AI feedback on your explanation" titleClassName="font-serif text-lg" note={review?.verdict ?? 'Optional'} defaultOpen={!!review}>
      {!review && !busy && <p className="text-sm text-muted">Graded by your local model. It never changes your score.</p>}
      {review && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-2 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <b>{review.verdict}</b>
            <span className="flex items-center gap-2 text-sm text-muted tabular-nums">
              <span className="flex gap-0.5" aria-hidden>{[1, 2, 3, 4].map((i) => <span key={i} className={cn('h-2.5 w-5 bg-line', i <= review.causeScore && 'bg-accent')} />)}</span>
              {review.causeScore}/4<span className="sr-only"> for the cause</span>
            </span>
          </div>
          {review.strengths && <p className="note reading-face [--note:var(--good)]"><b className="font-sans text-good">Good.</b> {review.strengths}</p>}
          {review.gaps && <p className="note reading-face [--note:var(--warn)]"><b className="font-sans text-warn">Missing.</b> {review.gaps}</p>}
          {review.nextStep && <p className="note reading-face [--note:var(--accent)]"><b className="font-sans text-accent">Try next.</b> {review.nextStep}</p>}
          <p className="text-sm text-muted">{review.model}. A model can be wrong: check it against the root cause.</p>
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
      </Fold>
    </section>
  )
}

// A span rather than a div, because it sits inside the paragraph of the answer.
const CodeBlock = ({ code }: { code: string }) => (
  <span className="my-1 flex items-start gap-1 bg-sunk p-2">
    <code className="block min-w-0 flex-1 overflow-x-auto font-mono text-xs whitespace-pre">{code}</code>
    <CopyButton text={code} what="code" />
  </span>
)

// Models often answer in Markdown. Only code and bold are styled; everything else stays as written, never as HTML.
const formatted = (text: string) => text.split(/(```[\s\S]*?```|`[^`\n]+`|\*\*[^*\n]+\*\*)/).map((part, i) =>
  part.startsWith('```') && part.length >= 6 ? <CodeBlock key={i} code={part.replace(/^```\w*\n?|\n?```$/g, '')} />
    : part.startsWith('`') && part.endsWith('`') && part.length > 2 ? <code key={i} className="bg-sunk px-1">{part.slice(1, -1)}</code>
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
    <section aria-label="Ask the tutor" className="border-t border-line pt-2">
      <Fold id="debrief.tutor" title="Ask the tutor" titleClassName="font-serif text-lg" note={attempt.tutor.length ? `${attempt.tutor.length} messages` : 'Follow-up questions'} defaultOpen={attempt.tutor.length > 0}>
      <div ref={log} className="mt-2 max-h-96 space-y-4 overflow-y-auto empty:hidden" aria-live="polite">
        {messages.map((m, i) => (
          <div key={i} className={cn('appear border-l-3 pl-3', m.role === 'user' ? 'border-line' : 'border-accent')}>
            <p className="label">{m.role === 'user' ? 'You' : 'Tutor'}</p>
            <p className={cn('whitespace-pre-wrap', m.role !== 'user' && 'reading-face')}>{m.role === 'user' ? m.content : formatted(m.content)}</p>
          </div>
        ))}
      </div>
      <Alert>{failure}</Alert>
      <form onSubmit={ask} className="mt-3 flex gap-2">
        <input aria-label="Question for the tutor" placeholder="Why did that fix work?" maxLength={2000} value={question} onChange={(e) => setQuestion(e.target.value)} />
        {pending
          ? <Button type="button" variant="secondary" onClick={() => request.current?.abort()}><Square size={12} /> Stop</Button>
          : <Button type="submit" variant="secondary" disabled={!question.trim()}>Ask</Button>}
      </form>
      </Fold>
    </section>
  )
}
