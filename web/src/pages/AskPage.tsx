import { Check, Loader2 } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import ModelPicker from '../components/ModelPicker'
import SectionTabs from '../components/SectionTabs'
import { Alert, Button, Difficulty, Page, Section } from '../components/ui'
import Working from '../components/Working'
import { difficultyName, post, request, skillName, type Attempt } from '../lib/api'
import { askForLab, type AskEvent, type AskReading, type AskedLab } from '../lib/ask'
import { useModels } from '../lib/models'
import { usePrefs } from '../lib/prefs'

const examples = [
  'A hard SELinux problem',
  'Something like a real Monday morning',
  'An easy one about backups',
  'A shared folder nobody can use',
  'Windows: a user cannot sign in',
]

const stages = [
  { id: 'read', label: 'Read the request' },
  { id: 'write', label: 'Write the ticket' },
  { id: 'prove', label: 'Prove it can be solved' },
] as const

type Result = { text: string; event: AskEvent }

// Kept while the app is open, so that looking at another page does not throw the lab away.
let kept: { text: string; result?: Result; seen: string[] } = { text: '', seen: [] }

export default function AskPage() {
  const { prefs, set } = usePrefs()
  const models = useModels()
  const navigate = useNavigate()
  const [search] = useSearchParams()
  const [text, setText] = useState(search.get('wish') ?? kept.text)
  const [result, setResult] = useState(kept.result)
  const [steps, setSteps] = useState<AskEvent[]>()
  const [failure, setFailure] = useState('')
  const [starting, setStarting] = useState(false)
  const running = useRef<AbortController>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => () => running.current?.abort(), [])
  useEffect(() => { kept = { ...kept, text, result } }, [text, result])

  const busy = !!steps
  const ask = async (words: string, useModel = true) => {
    const asked = words.trim()
    if (!asked || busy) return
    setText(asked)
    setFailure('')
    setResult(undefined)
    setSteps([])
    running.current = new AbortController()
    try {
      await askForLab({ text: asked, useModel, seen: kept.seen }, (event) => {
        if (event.step === 'read' || event.step === 'write' || event.step === 'prove') {
          setSteps((all) => [...(all ?? []), event])
          return
        }
        setSteps(undefined)
        if (event.step === 'failed') return setFailure(event.message)
        if (event.lab) kept = { ...kept, seen: [...kept.seen, event.lab.key].slice(-12) }
        setResult({ text: asked, event })
        requestAnimationFrame(() => heading.current?.focus())
      }, running.current.signal)
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setFailure((e as Error).message)
      setSteps(undefined)
    }
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    void ask(text)
  }
  const enter = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) submit(e)
  }

  const start = async (lab: AskedLab) => {
    setStarting(true)
    setFailure('')
    try {
      await post(`/api/ask/${lab.exerciseId}/keep`)
      if (lab.simulated) {
        const attempt = await post<Attempt>('/api/attempts', { exerciseId: lab.exerciseId, labId: null, confirmed: false, seed: lab.seed })
        navigate(`/attempts/${attempt.id}`)
        return
      }
      // A real VM is chosen and approved on the Problems page, which shows one system at a time.
      if (prefs.system !== lab.system) {
        set({ system: lab.system })
        await request('/api/preferences', 'PUT', { ...prefs, system: lab.system })
        window.location.assign(`/problems?start=${encodeURIComponent(lab.exerciseId)}`)
        return
      }
      navigate(`/problems?start=${encodeURIComponent(lab.exerciseId)}`)
    } catch (e) {
      setFailure((e as Error).message)
      setStarting(false)
    }
  }

  const event = result?.event
  const lab = event?.lab
  return (
    <Page title="Ask for a lab" subtitle="Say what you want to practice. A broken server is set up to match.">
      <SectionTabs set="Problems" />
      <form onSubmit={submit} className="pb-7">
        <label htmlFor="wish" className="block font-semibold">What do you want to practice?</label>
        <textarea id="wish" rows={2} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={enter}
          placeholder="A hard one where users cannot reach the server after a restart" className="mt-2 w-full resize-none font-serif text-xl leading-snug" />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">
            {models && !models.ready ? 'No AI model is loaded.' : 'Your own AI model reads this and writes the ticket. The faults and checks are tested ones.'}
          </p>
          <div className="flex items-center gap-4">
            <ModelPicker />
            <Button type="submit" size="lg" disabled={busy || !text.trim()}>
              {busy ? <><Loader2 size={18} className="animate-spin" /> Building…</> : 'Build my lab'}
            </Button>
          </div>
        </div>
      </form>

      {!busy && !result && (
        <Section title="For example">
          <ul className="divide-y divide-line">
            {examples.map((example) => (
              <li key={example}>
                <button type="button" onClick={() => void ask(example)} className="w-full cursor-pointer py-2.5 text-left font-serif text-lg hover:text-accent">{example}</button>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {busy && <Progress steps={steps} />}
      <Alert>{failure}</Alert>

      {event?.step === 'no-model' && (
        <Section title="No model" aside="Nothing was built.">
          <p ref={heading} tabIndex={-1} className="note [--note:var(--warn)]">
            {event.message} You can still have a lab: the app matches your words itself and writes a plain ticket.
          </p>
          <Button className="mt-4" variant="secondary" onClick={() => void ask(result!.text, false)}>Pick without AI</Button>
        </Section>
      )}

      {event?.step === 'refused' && (
        <Section title="Not as asked">
          <p ref={heading} tabIndex={-1} className="reading">{event.message}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {event.choices?.map((c) => <Button key={c.label} variant="secondary" onClick={() => void ask(c.text)}>{c.label}</Button>)}
          </div>
        </Section>
      )}

      {lab && (
        <div className="appear">
          <Section title="Your lab" aside={event!.reading && <Understood reading={event!.reading} />}>
            {event!.note && <p className="note mb-4 text-sm [--note:var(--warn)]">{event!.note}</p>}
            <h3 ref={heading} tabIndex={-1} className="font-serif text-2xl leading-snug font-semibold">{lab.title}</h3>
            <p className="mt-1 flex flex-wrap items-center gap-x-4 text-sm text-muted">
              <span>{lab.systemName}</span>
              <Difficulty level={lab.difficulty} />
              <span>About {lab.estimatedMinutes} minutes</span>
            </p>
            <p className="reading mt-4">{lab.ticket}</p>
            <p className="mt-2 text-sm text-muted">{lab.ticketBy ? `Ticket written by ${lab.ticketBy} just now.` : 'Ticket worded by Veyra Labs.'}</p>
            {lab.skills.length > 0 && <p className="mt-4 text-sm text-muted"><span className="font-semibold">Skills:</span> {lab.skills.map(skillName).join(', ')}</p>}
            <p className="mt-4 flex gap-2 text-sm">
              {lab.simulated && <Check size={16} strokeWidth={3} className="mt-0.5 shrink-0 text-good" aria-hidden />}
              <span>{lab.proof}</span>
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button size="lg" onClick={() => void start(lab)} disabled={starting}>
                {starting ? <><Loader2 size={18} className="animate-spin" /> Setting it up…</> : lab.simulated ? 'Start on the simulated server' : 'Choose a VM and start'}
              </Button>
              <Button size="lg" variant="secondary" onClick={() => void ask(result!.text)} disabled={starting}>Another one</Button>
            </div>
          </Section>
        </div>
      )}
    </Page>
  )
}

function Understood({ reading }: { reading: AskReading }) {
  const parts = [
    reading.system,
    reading.difficulty ? difficultyName(reading.difficulty) : '',
    ...reading.subjects,
    reading.several ? 'Several things at once' : '',
  ].filter(Boolean)
  return (
    <>
      <p>{reading.by ? 'The model understood:' : 'Matched from your words:'}</p>
      <ul>{(parts.length ? parts : ['Anything']).map((p) => <li key={p} className="text-ink">{p}</li>)}</ul>
    </>
  )
}

/** What is being done now, and what is done. A step the app skips is never ticked. */
function Progress({ steps }: { steps: AskEvent[] }) {
  const current = steps.at(-1) ?? { step: 'read', message: 'Reading your request' }
  return (
    <Section title="Building" aside="Usually under a minute.">
      <ol className="space-y-2" aria-live="polite">
        {stages.map((stage) => {
          const seen = steps.find((s) => s.step === stage.id)
          const now = current?.step === stage.id
          const passed = !now && !!seen
          return (
            <li key={stage.id} className={now ? 'flex items-center gap-3 font-semibold' : 'flex items-center gap-3 text-muted'}>
              <span className="grid w-5 place-items-center">
                {now ? <Working /> : passed ? <Check size={16} strokeWidth={3} className="text-good" aria-label="Done" /> : <span aria-hidden className="h-1.5 w-1.5 border border-rule" />}
              </span>
              {now ? current.message : stage.label}
            </li>
          )
        })}
      </ol>
    </Section>
  )
}
