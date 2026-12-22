import { Loader2, Square } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useAiReady } from '../lib/models'
import { formatted } from './Debrief'
import { ModelNeeded } from './ModelPicker'
import { Alert, Button, cn } from './ui'

/** A button that asks the loaded model for short help, and shows the answer as it is written. */
export default function AskModel({ url, body, label, quiet, className }:
  { url: string; body?: () => unknown; label: string; quiet?: boolean; className?: string }) {
  const ai = useAiReady()
  const [answer, setAnswer] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const request = useRef<AbortController>(null)
  useEffect(() => () => request.current?.abort(), [])

  const ask = async () => {
    const controller = (request.current = new AbortController())
    setBusy(true)
    setFailure('')
    setAnswer('')
    try {
      const response = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body?.() ?? {}), signal: controller.signal,
      })
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.error ?? `The request failed (${response.status}).`)
      const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
      for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
        const piece = chunk.value
        setAnswer((a) => a + piece)
      }
    } catch (e) {
      if (!controller.signal.aborted) setFailure((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={cn('mt-2', className)}>
      {busy ? (
        <Button size="sm" variant="ghost" className="px-0" onClick={() => request.current?.abort()}>
          <Loader2 size={14} className="animate-spin" /> Thinking… <Square size={11} aria-hidden /> Stop
        </Button>
      ) : (
        <Button size="sm" variant="ghost" className="px-0" disabled={!ai.ready} title={ai.ready ? undefined : ai.reason} onClick={ask}>{label}</Button>
      )}
      {answer && (
        <div aria-live="polite" className="appear border-l-3 border-accent pl-3 font-sans text-sm">
          <p className="whitespace-pre-wrap">{formatted(answer)}</p>
          <p className="text-muted">From your model. It can be wrong: check it in the logs.</p>
        </div>
      )}
      <Alert>{failure}</Alert>
      {!quiet && <ModelNeeded />}
    </div>
  )
}
