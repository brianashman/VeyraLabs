import { Check, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import type { Draft } from '../lib/studio'
import { Alert, Button, Difficulty } from './ui'

/** A drafted exercise, set like a worksheet. The answer key stays folded so the learner can still solve it. */
export default function DraftSheet({ draft, publish }: { draft: Draft; publish: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const added = draft.exerciseId !== '' && !draft.removed

  const add = async () => {
    setBusy(true)
    setFailure('')
    try {
      await publish()
    } catch (e) {
      setFailure((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="appear mt-3 border border-line border-t-2 border-t-accent bg-surface p-5" aria-label={`Exercise draft: ${draft.title}`}>
      <p className="label">Exercise draft</p>
      <h3 className="mt-1 font-serif text-xl leading-snug font-semibold">{draft.title}</h3>
      <p className="mt-1 flex flex-wrap items-center gap-x-4 text-sm text-muted">
        <span>{draft.category}</span>
        <Difficulty level={draft.difficulty} />
        <span>About {draft.estimatedMinutes} minutes</span>
      </p>
      <p className="reading mt-3">{draft.ticket}</p>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer font-semibold text-muted hover:text-ink">Show the answer key (spoils the exercise)</summary>
        <div className="note mt-2">
          <ul className="list-disc pl-5">{draft.faults.map((f) => <li key={f}>{f}</li>)}</ul>
          <p className="mt-2">{draft.rootCause}</p>
        </div>
      </details>
      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
        {added ? (
          <>
            <span className="inline-flex items-center gap-1 text-sm font-semibold text-good"><Check size={14} strokeWidth={3} aria-hidden /> In your problems</span>
            <Button asChild><Link to={`/problems?start=${draft.exerciseId}`}>Take this ticket</Link></Button>
          </>
        ) : (
          <>
            <Button onClick={add} disabled={busy}>
              {busy && <Loader2 size={16} className="animate-spin" />} {draft.removed ? 'Put it back in Problems' : 'Add to Problems'}
            </Button>
            <span className="text-sm text-muted">Tested on the simulated server: it breaks, and it can be fixed.</span>
          </>
        )}
      </div>
      <div className="mt-2"><Alert>{failure}</Alert></div>
    </article>
  )
}
