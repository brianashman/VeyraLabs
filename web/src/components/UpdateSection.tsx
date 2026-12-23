import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { when } from '../lib/api'
import { checkForUpdates, chooseUpdates, headline, useUpdates } from '../lib/updates'
import { Release } from './UpdateNotice'
import { Alert, Button, Section } from './ui'

export default function UpdateSection() {
  const updates = useUpdates()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [asked, setAsked] = useState(false)
  if (!updates) return null
  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setFailure('')
    try { await action() } catch (e) { setFailure((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <Section id="updates" title="Updates" aside={`Version ${updates.current}`}>
      <label className="flex items-start gap-2">
        <input type="checkbox" className="mt-1.5" checked={updates.automatic === true} disabled={busy}
          onChange={(e) => void run(() => chooseUpdates(e.target.checked))} />
        <span>Check for new versions automatically
          <span className="block text-sm text-muted">At most once a day, from GitHub. Nothing about you is sent, and nothing is downloaded or installed by itself.</span>
        </span>
      </label>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => void run(async () => { await checkForUpdates(); setAsked(true) })}>
          {busy && <Loader2 size={14} className="animate-spin" />} Check now
        </Button>
        {updates.checkedAt && <span className="text-sm text-muted">Last checked {when(updates.checkedAt)}</span>}
      </div>
      <div className="mt-2" role="status">
        {updates.newer ? <><p className="font-semibold">{headline(updates.newer)}</p><Release release={updates.newer} /></>
          : asked && !failure && <p>You have the newest version.</p>}
      </div>
      <Alert>{failure}</Alert>
    </Section>
  )
}
