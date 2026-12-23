import { restartNeeded } from './api'

export type AskReading = { by: string; system: string; difficulty: number; subjects: string[]; several: boolean }
export type AskedLab = {
  key: string; exerciseId: string; title: string; ticket: string; system: string; systemName: string; difficulty: number
  estimatedMinutes: number; skills: string[]; simulated: boolean; seed: number; proof: string; ticketBy: string
}
export type AskEvent = {
  step: 'read' | 'write' | 'prove' | 'ready' | 'refused' | 'no-model' | 'failed'
  message: string; note: string; reading?: AskReading; lab?: AskedLab; choices?: { label: string; text: string }[]
}

/** Asks for a lab, handing each line of the answer to `on` as it arrives. */
export async function askForLab(body: { text: string; useModel: boolean; seen: string[] }, on: (event: AskEvent) => void, signal: AbortSignal) {
  const response = await fetch('/api/ask', { method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .catch((e: Error) => {
      throw e.name === 'AbortError' ? e : new Error('The Veyra Labs server is not reachable. Is it running?')
    })
  if (!response.ok) {
    const problem = await response.json().catch(() => null)
    throw new Error(problem?.error ?? `The request failed (${response.status}).`)
  }
  if (response.headers.get('content-type')?.includes('text/html') || !response.body) throw new Error(restartNeeded)

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let waiting = ''
  let ended = false
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    const lines = (waiting + value).split('\n')
    waiting = lines.pop()!
    for (const line of lines.filter(Boolean)) {
      const event = JSON.parse(line) as AskEvent
      ended = ['ready', 'refused', 'no-model', 'failed'].includes(event.step)
      on(event)
    }
  }
  if (!ended) throw new Error('The answer stopped before the lab was ready. Try again.')
}
