import { Check, Loader2, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import { post, request, skillName } from '../lib/api'
import { useAiReady } from '../lib/models'
import { ModelNeeded } from './ModelPicker'
import SourceLink from './SourceLink'
import { Alert, Button, Difficulty, Section, cn } from './ui'

type Question = { id: string; category: string; difficulty: number; prompt: string; options: string[]; reason: string; source: string; hint: string }
type QuestionSet = { categories: { id: string; count: number }[]; fromHistory: number; questions: Question[]; answered: number; correct: number; held: number; writing: boolean; every: number; due: number }
type Result = { correct: boolean; answer: string; explanation: string; skill: string; before: number; after: number; source: string }

const TOPIC = 'veyralabs.questions.topic'
const frequencies = [[5, '5 minutes'], [10, '10 minutes'], [20, '20 minutes'], [60, 'hour'], [240, '4 hours'], [1440, 'day']] as const

/** Multiple-choice review, a few at a time. The server holds the answers until one is given. */
export default function Questions() {
  const [topic, setTopic] = useState(() => new URLSearchParams(window.location.search).get('topic') ?? localStorage.getItem(TOPIC) ?? '')
  const [set, setSet] = useState<QuestionSet>()
  const [at, setAt] = useState(0)
  const [choice, setChoice] = useState('')
  const [result, setResult] = useState<Result>()
  const [right, setRight] = useState(0)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [writing, setWriting] = useState(false)
  const [note, setNote] = useState('')
  const [hinted, setHinted] = useState('')
  const { ready } = useAiReady()
  // The finder (Ctrl+K) links to one question, which is then asked first.
  const [search, setSearch] = useSearchParams()
  const wanted = search.get('id') ?? ''
  // A topic changed while loading must not be overwritten by the older reply.
  const turn = useRef(0)

  const load = useCallback((category: string, first = '') => {
    const mine = ++turn.current
    setFailure('')
    request<QuestionSet>(first ? `/api/questions?id=${encodeURIComponent(first)}` : `/api/questions?category=${encodeURIComponent(category)}`).then((next) => {
      if (mine !== turn.current) return
      setSet(next)
      setAt(0)
      setChoice('')
      setResult(undefined)
      setHinted('')
      setRight(0)
    }, (e: Error) => mine === turn.current && setFailure(e.message))
  }, [])
  useEffect(() => load(topic, wanted), [load, topic, wanted])

  const change = (next: string) => {
    localStorage.setItem(TOPIC, next)
    setNote('')
    setTopic(next)
    if (wanted) setSearch({ view: 'questions' }, { replace: true })
  }
  const check = async (event: FormEvent) => {
    event.preventDefault()
    const question = set!.questions[at]
    setBusy(true)
    setFailure('')
    try {
      const answered = await post<Result>('/api/questions/answer', { id: question.id, choice, hinted: hinted === question.id })
      setResult(answered)
      if (answered.correct) setRight((n) => n + 1)
    } catch (e) {
      setFailure((e as Error).message)
    }
    setBusy(false)
  }
  const write = async () => {
    setWriting(true)
    setFailure('')
    setNote('')
    try {
      const made = await post<{ added: number; dropped: number }>('/api/questions/generate', { category: topic })
      setNote(made.added
        ? `Added ${made.added} new ${made.added === 1 ? 'question' : 'questions'}${made.dropped ? `. ${made.dropped} did not pass the check and were left out` : ''}.`
        : 'None of what your model wrote passed the check, so nothing was added. You could try again or load a stronger model.')
      if (made.added) load(topic)
    } catch (e) {
      setFailure((e as Error).message)
    }
    setWriting(false)
  }
  const automatic = async (writing: boolean, every: number) => {
    setFailure('')
    try {
      await request('/api/questions/writing', 'PUT', { automatic: writing, minutes: every })
      setSet((now) => now && { ...now, writing, every })
    } catch (e) {
      setFailure((e as Error).message)
    }
  }
  const next = () => {
    setAt(at + 1)
    setChoice('')
    setResult(undefined)
  }

  if (!set) return failure ? <Alert>{failure}</Alert> : <p className="delayed font-serif text-muted italic">Loading…</p>
  const question = set.questions[at]
  const done = set.questions.length > 0 && at >= set.questions.length
  return (
    <div className="appear">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-3 text-sm font-semibold text-muted">
        <label className="flex items-center gap-2">
          Topic
          <select className="w-64" value={topic} onChange={(e) => change(e.target.value)} disabled={writing}>
            <option value="">A mix, chosen for you</option>
            <option value="history">From your history ({set.fromHistory})</option>
            {set.categories.map((c) => <option key={c.id} value={c.id}>{skillName(c.id)} ({c.count})</option>)}
          </select>
        </label>
        {set.answered > 0 && <span className="tabular-nums">{set.correct} of {set.answered} answered right so far{set.due > 0 && ` · ${set.due} due for review`}</span>}
      </div>

      {set.questions.length === 0 && (
        <p className="reading pb-7" role="status">
          No questions in this topic just now.
        </p>
      )}
      {topic === 'history' && set.fromHistory === 0 && set.questions.length > 0 && (
        <p className="mb-5 text-sm text-muted" role="status">Nothing from your history yet, so these are general questions. Finish a problem to get ones about your work.</p>
      )}

      {question && (
        <Section key={question.id} title={`Question ${at + 1} of ${set.questions.length}`} className="appear"
          aside={<>{skillName(question.category)}<br /><Difficulty level={question.difficulty} /></>}>
          <form onSubmit={check}>
            {question.reason && <p className="mb-2 text-sm text-muted">{question.reason}.</p>}
            <fieldset disabled={busy || !!result}>
              <legend className="reading mb-3 font-semibold">{question.prompt}</legend>
              {question.options.map((option) => {
                const is = result && option === result.answer
                const missed = result && !result.correct && option === choice
                return (
                  <label key={option} className={cn('flex cursor-pointer items-start gap-3 border-t border-line py-2.5', result && 'cursor-default', is && 'text-good', missed && 'text-bad')}>
                    <input type="radio" name="answer" className="mt-1.5" checked={choice === option} onChange={() => setChoice(option)} />
                    <span className="min-w-0 flex-1 font-serif break-words">{option}</span>
                    {is && <span className="inline-flex items-center gap-1 text-sm font-semibold"><Check size={16} strokeWidth={3} aria-hidden /> Answer</span>}
                    {missed && <span className="inline-flex items-center gap-1 text-sm font-semibold"><X size={16} strokeWidth={3} aria-hidden /> Yours</span>}
                  </label>
                )
              })}
            </fieldset>
            {hinted === question.id && <p className="note appear mt-3 reading [--note:var(--accent)]" role="status">{question.hint}</p>}
            {result && (
              <div role="status" className={cn('note appear mt-3', result.correct ? '[--note:var(--good)]' : '[--note:var(--warn)]')}>
                <p className="font-semibold">{result.correct ? 'Right.' : 'Not quite.'}</p>
                <p className="reading">{result.explanation}</p>
                <SourceLink url={result.source} />
                {result.before !== result.after && <p className="text-sm text-muted">{skillName(result.skill)}: {result.before} to {result.after}</p>}
              </div>
            )}
            {question.id.startsWith('bank.tldr-') && (
              <p className="mt-2 text-sm text-muted">Task and answer adapted from <a className="underline" href="https://github.com/tldr-pages/tldr" target="_blank" rel="noreferrer">tldr-pages</a>, <a className="underline" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>.</p>
            )}
            {question.source === 'model' && <p className="mt-2 text-sm text-muted">Situation written by your model. The answers are the app’s own.</p>}
            <div className="mt-4">
              {result
                ? <Button key="next" type="button" onClick={next} autoFocus>{at + 1 < set.questions.length ? 'Next question' : 'Finish'}</Button>
                : <Button key="check" type="submit" disabled={!choice || busy}>Check answer</Button>}
              {!result && question.hint && hinted !== question.id && (
                <Button type="button" variant="ghost" className="ml-2" onClick={() => setHinted(question.id)}>Show a hint</Button>
              )}
            </div>
          </form>
        </Section>
      )}

      {done && (
        <Section title="Done">
          <p className="reading" role="status">You got {right} of {set.questions.length} right.</p>
          <Button className="mt-3" onClick={() => load(topic)}>More questions</Button>
        </Section>
      )}

      <Alert>{failure}</Alert>
      {set.held > 0 && <p className="mt-4 text-sm text-muted">Some questions are held back while a problem is open, so they cannot give it away.</p>}

      <Section title="New questions" aside="Optional" className="mt-7 border-t">
        <p className="reading">Your loaded model can put this topic’s questions into new situations. It writes only the situation; the answers stay the ones checked by hand.</p>
        <ModelNeeded placement="above" />
        <Button className="mt-3" variant="secondary" onClick={() => void write()} disabled={!ready || writing}>
          {writing ? <><Loader2 size={16} className="animate-spin" /> Writing and checking…</> : 'Write new questions'}
        </Button>
        {note && <p className="mt-2 text-sm text-muted" role="status">{note}</p>}
        <label className="mt-4 flex items-start gap-3">
          <input type="checkbox" className="mt-1" checked={set.writing} onChange={(e) => void automatic(e.target.checked, set.every)} />
          <span>
            <span className="font-semibold">Add new ones now and then</span>
            <span className="block text-sm text-muted">While you practice, using a model that is already loaded. It shows under Activity.</span>
          </span>
        </label>
        <label className="mt-2 ml-7 flex flex-wrap items-center gap-2 text-sm font-semibold text-muted">
          At most once every
          <select className="w-36" value={set.every} disabled={!set.writing} onChange={(e) => void automatic(set.writing, Number(e.target.value))}>
            {frequencies.map(([minutes, label]) => <option key={minutes} value={minutes}>{label}</option>)}
          </select>
        </label>
      </Section>
    </div>
  )
}
