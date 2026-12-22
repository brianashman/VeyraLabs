import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { post } from '../lib/api'
import { Alert, Button, Section } from './ui'

/** Asks the loaded model for a new project. It only chooses and words it; the app supplies the checks. */
export default function NewProject({ written }: { written: () => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [done, setDone] = useState(false)
  const write = async () => {
    setBusy(true)
    setFailure('')
    setDone(false)
    try {
      await post('/api/projects/write', { text })
      setText('')
      setDone(true)
      written()
    } catch (e) {
      setFailure((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Section title="New project" aside="Written by your AI model. The app checks it.">
      <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void write() }}>
        <label className="block font-semibold" htmlFor="new-project">What would you like to build?</label>
        <textarea id="new-project" rows={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} disabled={busy}
          placeholder="Something with scheduling, a bit harder than last time. Or leave this empty." />
        <p className="text-sm text-muted">It can combine shared folders, a web page service and scheduled backups.</p>
        <Button type="submit" variant="secondary" disabled={busy}>
          {busy ? <><Loader2 size={16} className="animate-spin" /> Writing…</> : 'Write a project'}
        </Button>
        <p role="status" className="text-sm font-semibold text-good empty:hidden">{done ? 'Added to the list below.' : ''}</p>
        <Alert>{failure}</Alert>
      </form>
    </Section>
  )
}
