import { ArrowRight } from 'lucide-react'
import { useState } from 'react'
import type { Proposal } from '../lib/settings'
import { useSettingChanges } from '../lib/useSettingChanges'
import { Alert, Button } from './ui'

const words = { waiting: 'Not changed yet', done: 'Changed', undone: 'Undone', dismissed: 'Left as it was' }

/** What changes, from what to what, with a yes where one is needed and a way back. */
export default function SettingChanges({ proposal, onChange }: { proposal: Proposal; onChange: (next: Proposal) => void }) {
  const { confirm, undo, dismiss } = useSettingChanges()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const waiting = proposal.changes.filter((c) => proposal.state[c.id] === 'waiting')
  const done = proposal.changes.some((c) => proposal.state[c.id] === 'done')
  const run = async (action: (p: Proposal) => Promise<Proposal>) => {
    setBusy(true)
    setFailure('')
    try {
      onChange(await action(proposal))
    } catch (e) {
      setFailure((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div role="group" aria-label="Setting changes" className="space-y-2">
      <ul className="divide-y divide-line border-y border-line">
        {proposal.changes.map((c) => (
          <li key={c.id} className="py-1.5">
            <b>{c.name}</b>
            <span className="flex flex-wrap items-center gap-x-2 text-sm">
              <span className="text-muted">{c.fromText}</span><ArrowRight size={13} aria-label="to" /><span>{c.toText}</span>
              <span className="ml-auto text-muted">{words[proposal.state[c.id]]}</span>
            </span>
          </li>
        ))}
      </ul>
      {proposal.skipped.length > 0 && <ul className="text-sm text-muted">{proposal.skipped.map((s) => <li key={s}>Left out: {s}</li>)}</ul>}
      {waiting.some((c) => c.confirm) && <p className="note text-sm [--note:var(--warn)]">This reaches your VMs or the internet, so it waits for your yes.</p>}
      <Alert>{failure}</Alert>
      <div className="flex flex-wrap gap-2 empty:hidden">
        {waiting.length > 0 && <>
          <Button size="sm" disabled={busy} onClick={() => void run(confirm)}>{waiting.length === 1 ? 'Make this change' : `Make these ${waiting.length} changes`}</Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => onChange(dismiss(proposal))}>Cancel</Button>
        </>}
        {done && <Button size="sm" variant="secondary" disabled={busy} onClick={() => void run(undo)}>Undo</Button>}
      </div>
    </div>
  )
}
