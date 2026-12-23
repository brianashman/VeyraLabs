import { Download, Loader2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { Alert, Button } from './ui'

type Result = { attempts: number; questions: number; lessons: number; alreadyHere: number; unknown: number }

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`

/** Back up finished work to a file, or bring such a file in. Importing only adds. */
export default function ProgressTransfer() {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState('')
  const [failure, setFailure] = useState('')

  const bring = async (file: File) => {
    setBusy(true)
    setDone('')
    setFailure('')
    try {
      // Sent as it is, so the server checks exactly what is in the file.
      const response = await fetch('/api/progress/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: file })
      const body = await response.json().catch(() => null)
      if (!response.ok) throw new Error(body?.error ?? `The import failed (${response.status}). Nothing was changed.`)
      const r = body as Result
      setDone([
        r.attempts + r.questions + r.lessons === 0 ? 'Nothing new to add.' : `Added ${count(r.attempts, 'attempt')}, ${count(r.questions, 'question answer')} and ${count(r.lessons, 'lesson check')}.`,
        r.alreadyHere > 0 ? `${count(r.alreadyHere, 'item')} already here, left as ${r.alreadyHere === 1 ? 'it was' : 'they were'}.` : '',
        r.unknown > 0 ? `${count(r.unknown, 'attempt')} left out: the problem is not in this copy of Veyra Labs.` : '',
      ].filter(Boolean).join(' '))
    } catch (e) {
      setFailure((e as Error).message)
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="secondary"><a href="/api/progress/export" download><Download size={15} aria-hidden /> Export progress</a></Button>
        <Button variant="secondary" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? <Loader2 size={15} aria-hidden className="animate-spin" /> : <Upload size={15} aria-hidden />} Import progress
        </Button>
        <input ref={input} type="file" accept=".json,application/json" className="hidden" aria-label="Progress file to import"
          onChange={(e) => { const file = e.target.files?.[0]; if (file) void bring(file) }} />
      </div>
      <p className="max-w-prose text-sm text-muted">
        The file holds your finished problems and investigations, lesson checks and question answers, including what you wrote.
        It has no settings, keys, VMs or problems you made. Importing adds what is missing and changes nothing already here.
      </p>
      {done && <p role="status" className="note text-good [--note:var(--good)]">{done}</p>}
      <Alert>{failure}</Alert>
    </div>
  )
}
