/** Help for a job worked inside a place: what to do next, and the problem's own hints, without leaving the room. */
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { post, type Attempt } from '../lib/api'
import { remember } from '../lib/openedFrom'
import { Words } from '../places/Help'

export function JobHelp({ attempt, server, working, broke, changed }: {
  attempt: Attempt
  /** What the server is called in this place, such as web-01. */
  server: string
  /** What the ticket asks for works now. */
  working: boolean
  /** Things that should still be true and are not. */
  broke?: string[]
  changed: (next: Attempt) => void
}) {
  const [guess, setGuess] = useState('')
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const active = attempt.status === 'active'
  const asks = !attempt.hypothesis && !attempt.writingOptional
  const left = attempt.hintCount - attempt.hints.length
  const { pathname } = useLocation()
  useEffect(() => remember(attempt.id, { path: pathname, server }), [attempt.id, pathname, server])
  const hint = async () => {
    setBusy(true)
    setFailure('')
    try {
      if (asks) changed(await post<Attempt>(`/api/attempts/${attempt.id}/hypothesis`, { text: guess }))
      changed(await post<Attempt>(`/api/attempts/${attempt.id}/hints`, {}))
    } catch (e) {
      setFailure((e as Error).message)
    }
    setBusy(false)
  }
  return (
    <div className="flex flex-col gap-2 text-sm">
      <p role="status" className="border-l-3 border-current pl-2">
        {broke?.length ? <><strong>The fault is fixed, but something else is wrong now.</strong> This should be true and is not: “{broke.join('”, “')}”. Put it right before you have it marked.</>
          : !active ? <><strong>Marked.</strong> The report says how it went.</>
          : working ? <><strong>It works now.</strong> Next: say what was wrong, to have it marked.</>
          : <><strong>Next:</strong> look before you change anything. Read the ticket, then use the terminal to check the thing it names. If you do not know where to start, take the first hint.</>}
      </p>
      <Link className="font-semibold underline" to={`/attempts/${attempt.id}`}>{attempt.status === 'completed' ? 'See how it was marked' : 'Explain the cause and get it marked'}</Link>
      {attempt.hints.length > 0 && <ol aria-label="Hints" className="flex list-decimal flex-col gap-1 pl-5">{attempt.hints.map((h) => <li key={h.level}>{h.text}</li>)}</ol>}
      {active && left > 0 && (
        <>
          {asks && (
            <label className="flex flex-col gap-1">For a hint, first say what you think is wrong. A guess is enough, in a short sentence (20 letters or more).
              <input value={guess} onChange={(e) => setGuess(e.target.value)} className="border border-current bg-transparent! px-2 py-1 text-inherit!" />
            </label>
          )}
          <button type="button" disabled={busy || asks && guess.trim().length < 20} onClick={() => void hint()} className="cursor-pointer self-start underline disabled:cursor-default disabled:opacity-50">
            Stuck? Show hint {attempt.hints.length + 1} of {attempt.hintCount} (takes points off)
          </button>
        </>
      )}
      {failure && <p role="alert">{failure}</p>}
      <Words text={attempt.ticket + ' ' + attempt.hints.map((h) => h.text).join(' ')} />
    </div>
  )
}
