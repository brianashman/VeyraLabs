import { Check, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { post, request, useApi } from '../lib/api'
import { usePrefs } from '../lib/prefs'
import { Alert, Button, Section, cn } from './ui'

type Kind = { id: string; topic: string; title: string }
type Field = { label: string; kind: 'text' | 'number' | 'ipv4' | 'choice'; choices: string[] | null }
type Drill = { id: string; seed: number; topic: string; title: string; prompt: string; output: string; fields: Field[] }
type Result = { correct: boolean; fields: { correct: boolean; answer: string }[]; explanation: string }

const PICKED = 'veyralabs.networking.pick'
// Kept outside the page, so that moving between the tabs does not start the count again.
const tally = { right: 0, done: 0 }

/** One of the chosen drills, and not the one just done when there is another. */
function choose(kinds: Kind[], pick: string, last?: string) {
  const chosen = kinds.filter((k) => !pick || k.id === pick || `topic:${k.topic}` === pick)
  const from = chosen.length ? chosen : kinds
  const others = from.filter((k) => k.id !== last)
  const pool = others.length ? others : from
  return pool[Math.floor(Math.random() * pool.length)]
}

/**
 * Short exercises in reading Linux network output and working with IPv4 addresses. The server holds the answers.
 * The output is from Linux tools, so the other systems get the address work only.
 */
export default function Networking() {
  const { data: all, error } = useApi<Kind[]>('/api/drills')
  const { system } = usePrefs().prefs
  const kinds = useMemo(() => (system === 'linux' ? all : all?.filter((k) => k.topic === 'Subnetting')), [all, system])
  const [pick, setPick] = useState(() => localStorage.getItem(PICKED) ?? '')
  const [drill, setDrill] = useState<Drill>()
  const [answers, setAnswers] = useState<string[]>([])
  const [result, setResult] = useState<Result>()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  // A newer drill must not be overwritten by the reply for an older one.
  const turn = useRef(0)
  const last = useRef('')

  const load = useCallback((from: Kind[], wanted: string) => {
    const kind = choose(from, wanted, last.current)
    if (!kind) return
    const mine = ++turn.current
    setBusy(true)
    setFailure('')
    request<Drill>(`/api/drills/${encodeURIComponent(kind.id)}`).then((next) => {
      if (mine !== turn.current) return
      last.current = next.id
      setDrill(next)
      setAnswers(next.fields.map(() => ''))
      setResult(undefined)
      setBusy(false)
    }, (e: Error) => {
      if (mine !== turn.current) return
      setFailure(e.message)
      setBusy(false)
    })
  }, [])
  useEffect(() => { if (kinds) load(kinds, pick) }, [kinds, pick, load])

  if (!kinds) return error ? <Alert>{error}</Alert> : <p className="delayed font-serif text-muted italic">Loading…</p>
  if (!kinds.length) return <p className="reading" role="status">No drills are available.</p>

  const topics = [...new Set(kinds.map((k) => k.topic))]
  // A saved choice that no longer exists means a mix.
  const picked = kinds.some((k) => k.id === pick || `topic:${k.topic}` === pick) ? pick : ''
  const change = (next: string) => {
    localStorage.setItem(PICKED, next)
    setPick(next)
  }
  const answer = (at: number, value: string) => setAnswers((now) => now.map((a, i) => (i === at ? value : a)))
  const complete = answers.every((a) => a.trim())
  const check = async (event: FormEvent) => {
    event.preventDefault()
    if (!drill || result || busy || !complete) return
    const mine = turn.current
    setBusy(true)
    setFailure('')
    try {
      const answered = await post<Result>('/api/drills/answer', { id: drill.id, seed: drill.seed, answers: answers.map((a) => a.trim()) })
      if (mine !== turn.current) return
      tally.done++
      if (answered.correct) tally.right++
      setResult(answered)
    } catch (e) {
      if (mine !== turn.current) return
      setFailure((e as Error).message)
    }
    setBusy(false)
  }

  return (
    <div className="appear">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-3 text-sm font-semibold text-muted">
        <label className="flex items-center gap-2">
          Drill
          <select className="w-64" value={picked} onChange={(e) => change(e.target.value)}>
            <option value="">Mixed</option>
            {topics.map((topic) => (
              <optgroup key={topic} label={topic}>
                <option value={`topic:${topic}`}>{topic}: mixed</option>
                {kinds.filter((k) => k.topic === topic).map((k) => <option key={k.id} value={k.id}>{k.title}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        {tally.done > 0 && <span className="tabular-nums">{tally.right} of {tally.done} right this session</span>}
      </div>

      {drill && (
        <Section key={`${drill.id} ${drill.seed}`} title={drill.title} aside={drill.topic} className="appear">
          <form onSubmit={check}>
            <p className="reading font-semibold whitespace-pre-line">{drill.prompt}</p>
            {drill.output && (
              <pre tabIndex={0} aria-label="Command output" className="mt-3 overflow-x-auto border border-line bg-sunk p-3 font-mono text-sm leading-relaxed">{drill.output}</pre>
            )}
            <div className="mt-4 space-y-4">
              {drill.fields.map((field, i) => {
                const marked = result?.fields[i]
                const mark = marked && (
                  <p className={cn('mt-1 flex items-start gap-1.5 text-sm font-semibold', marked.correct ? 'text-good' : 'text-bad')}>
                    {marked.correct ? <Check size={16} strokeWidth={3} aria-hidden /> : <X size={16} strokeWidth={3} aria-hidden />}
                    <span className="min-w-0 break-words">{marked.correct ? 'Right' : <>Wrong. Answer: <span className="font-mono">{marked.answer}</span></>}</span>
                  </p>
                )
                return field.kind === 'choice' ? (
                  <fieldset key={i} className="max-w-md">
                    <legend className="mb-1 font-semibold">{field.label}</legend>
                    {field.choices?.map((option, n) => (
                      <label key={option} className="flex items-start gap-3 py-1">
                        <input type="radio" name={`field-${i}`} className="mt-1.5" autoFocus={i === 0 && n === 0}
                          checked={answers[i] === option} disabled={!!result} onChange={() => answer(i, option)} />
                        <span className="min-w-0 break-words">{option}</span>
                      </label>
                    ))}
                    {mark}
                  </fieldset>
                ) : (
                  <div key={i} className="max-w-md">
                    <label className="block font-semibold">
                      {field.label}
                      <input className="mt-1 font-mono font-normal" value={answers[i] ?? ''} readOnly={!!result} autoFocus={i === 0}
                        inputMode={field.kind === 'number' ? 'numeric' : field.kind === 'ipv4' ? 'decimal' : 'text'}
                        autoComplete="off" autoCapitalize="off" spellCheck={false} onChange={(e) => answer(i, e.target.value)} />
                    </label>
                    {mark}
                  </div>
                )
              })}
            </div>
            {result && (
              <div role="status" className={cn('note appear mt-4', result.correct ? '[--note:var(--good)]' : '[--note:var(--warn)]')}>
                <p className="font-semibold">{result.correct ? 'Right.' : 'Not quite.'}</p>
                <p className="reading whitespace-pre-line">{result.explanation}</p>
              </div>
            )}
            <div className="mt-4">
              {result
                ? <Button key="next" type="button" onClick={() => load(kinds, picked)} disabled={busy} autoFocus>Next</Button>
                : <Button key="check" type="submit" disabled={!complete || busy}>Check</Button>}
            </div>
          </form>
        </Section>
      )}

      <Alert>{failure}</Alert>
      {failure && !result && <Button variant="secondary" size="sm" className="mt-3" onClick={() => load(kinds, picked)}>Try another</Button>}
      {!drill && !failure && <p className="delayed font-serif text-muted italic">Loading…</p>}
    </div>
  )
}
