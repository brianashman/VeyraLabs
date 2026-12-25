import { reach, words } from './api'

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
  const response = await reach('/api/ask', { method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  let waiting = ''
  let ended = false
  for await (const value of words(response)) {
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
