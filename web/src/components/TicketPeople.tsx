import { useState, type FormEvent } from 'react'
import { post, useApi } from '../lib/api'
import { Fold } from './disclosure'
import { Alert, Button } from './ui'

type Person = { id: 'user' | 'manager'; name: string; role: string; questions: { id: string; text: string }[]; asked: { question: string; answer: string }[] }

/** The people behind the ticket. Their answers are written with the problem; a model only matches typed questions to them. */
export default function TicketPeople({ attempt }: { attempt: string }) {
  const { data } = useApi<Person[]>(`/api/attempts/${attempt}/people`)
  const [latest, setLatest] = useState<Person[]>()
  const people = latest ?? data
  if (!people?.length) return null
  return (
    <Fold id="ticket-people" title="Ask the people behind the ticket">
      {people.map((p) => <One key={p.id} person={p} attempt={attempt} answered={setLatest} />)}
    </Fold>
  )
}

function One({ person, attempt, answered }: { person: Person; attempt: string; answered: (people: Person[]) => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ask = async (body: { topic?: string; text?: string }) => {
    setBusy(true)
    setError('')
    try {
      answered(await post<Person[]>(`/api/attempts/${attempt}/people`, { person: person.id, ...body }))
      if (body.text) setText('')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  const send = (event: FormEvent) => {
    event.preventDefault()
    if (text.trim()) void ask({ text })
  }
  const open = person.questions.filter((q) => !person.asked.some((a) => a.question === q.text))

  return (
    <div className="mt-4">
      <h3 className="font-serif font-semibold">{person.name} <span className="font-sans text-sm font-normal text-muted">{person.role}</span></h3>
      <dl aria-live="polite">
        {person.asked.map((a, i) => (
          <div key={i} className="mt-2">
            <dt className="text-sm text-muted">{a.question}</dt>
            <dd>{a.answer}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-2 flex flex-wrap gap-2">
        {open.map((q) => <Button key={q.id} size="sm" variant="secondary" className="h-auto py-1 whitespace-normal" disabled={busy} onClick={() => void ask({ topic: q.id })}>{q.text}</Button>)}
      </div>
      <form onSubmit={send} className="mt-2 flex gap-2">
        <input className="min-w-0 flex-1" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} placeholder="Or ask in your own words" aria-label={`Ask ${person.name}`} />
        <Button type="submit" size="sm" variant="secondary" disabled={busy || !text.trim()}>Ask</Button>
      </form>
      {error && <Alert>{error}</Alert>}
    </div>
  )
}
