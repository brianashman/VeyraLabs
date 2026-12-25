import { Download, Loader2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { bringBack, toExport } from '../lib/kept'
import { tellDone } from '../places/progress'
import { usePrefs } from '../lib/prefs'
import { Alert, Button } from './ui'

type Result = {
  attempts: number; questions: number; lessons: number; alreadyHere: number; unknown: number
  places?: Record<string, string> | null; settings: number
}

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`

/** Back up finished work to a file, or bring such a file in. Importing only adds. */
export default function ProgressTransfer() {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState('')
  const [failure, setFailure] = useState('')
  const { reload } = usePrefs()

  // The 3D places are kept in this browser, so it sends them along to be put in the file.
  const save = async () => {
    setFailure('')
    try {
      const response = await fetch('/api/progress/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(toExport()) })
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.error ?? `The export failed (${response.status}).`)
      const link = document.createElement('a')
      link.href = URL.createObjectURL(await response.blob())
      link.download = `veyralabs-progress-${new Date().toLocaleDateString('en-CA')}.json`
      link.click()
      URL.revokeObjectURL(link.href)
    } catch (e) {
      setFailure((e as Error).message)
    }
  }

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
      const places = bringBack(r.places ?? {})
      tellDone()
      if (r.settings > 0) await reload()
      setDone([
        r.attempts + r.questions + r.lessons + places.added + r.settings === 0 ? 'Nothing new to add.' : `Added ${count(r.attempts, 'attempt')}, ${count(r.questions, 'question answer')} and ${count(r.lessons, 'lesson check')}.`,
        places.added > 0 ? `Added ${count(places.added, 'saved item')} from the 3D places.` : '',
        places.kept > 0 ? `${count(places.kept, 'saved item')} from the 3D places ${places.kept === 1 ? 'is' : 'are'} different here, so yours ${places.kept === 1 ? 'was' : 'were'} kept.` : '',
        places.full > 0 ? `${count(places.full, 'report')} left out: there is room for 20, and yours were kept.` : '',
        r.settings > 0 ? `Took ${count(r.settings, '3D setting')} from the file.` : '',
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
        <Button variant="secondary" onClick={() => void save()}><Download size={15} aria-hidden /> Export progress</Button>
        <Button variant="secondary" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? <Loader2 size={15} aria-hidden className="animate-spin" /> : <Upload size={15} aria-hidden />} Import progress
        </Button>
        <input ref={input} type="file" accept=".json,application/json" className="hidden" aria-label="Progress file to import"
          onChange={(e) => { const file = e.target.files?.[0]; if (file) void bring(file) }} />
      </div>
      <p className="max-w-prose text-sm text-muted">
        The file holds your finished problems and investigations, lesson checks and question answers, including what you wrote,
        and your progress, reports and settings in the 3D places. It has no other settings, no keys, VMs or problems you made.
        Importing adds what is missing and keeps what is already here.
      </p>
      {done && <p role="status" className="note text-good [--note:var(--good)]">{done}</p>}
      <Alert>{failure}</Alert>
    </div>
  )
}
