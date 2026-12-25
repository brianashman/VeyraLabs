import { useEffect, useState } from 'react'
import { post, request, type Attempt } from '../lib/api'
import type { Server } from './useServer'

/** A ticket's hints and check, without leaving the view. */
export function useTicket(server: Server) {
  const { name, attempt, real } = server
  const [note, setNote] = useState('')
  const [armed, setArmed] = useState(false)
  // What came back from asking for a hint, by attempt: the rack's own copy does not hear of it.
  const [asked, setAsked] = useState<Record<string, Attempt>>({})
  const hints = (asked[attempt?.id ?? ''] ?? attempt)?.hints ?? []
  const left = attempt?.status === 'active' ? attempt.hintCount - hints.length : 0

  useEffect(() => { setNote(''); setArmed(false) }, [name, attempt?.id])

  const check = async () => {
    setArmed(false)
    if (!attempt || attempt.status !== 'active') return
    setNote(`Checking ${name}…`)
    try {
      const found = await request<{ healthy: boolean; broke?: string[] }>(`/api/attempts/${attempt.id}/health`)
      setNote(found.broke?.length ? `The fault on ${name} is fixed, but something else is wrong now. This should be true and is not: “${found.broke.join('”, “')}”.` : found.healthy ? `${name} passes: it is ${real.well}.` : `Not yet: ${name} is still ${real.trouble}. Read the ticket again and check what it names${left > 0 ? ', or ask for a hint' : ''}.`)
    } catch (e) {
      setNote((e as Error).message)
    }
  }
  const hint = async () => {
    if (!attempt || left <= 0) return
    // It costs points, so one press only asks whether to.
    if (!armed) {
      setArmed(true)
      return setNote(`Once more for hint ${hints.length + 1} of ${attempt.hintCount}. It takes 10 points off.`)
    }
    setArmed(false)
    try {
      const found = await post<Attempt>(`/api/attempts/${attempt.id}/hints`)
      setAsked((all) => ({ ...all, [attempt.id]: found }))
      setNote('')
    } catch (e) {
      setNote((e as Error).message + (attempt.hypothesis || attempt.writingOptional ? '' : ` Use the ${name} rack and write your guess under the ticket. One short sentence is enough.`))
    }
  }
  return { note, hints, left, check, hint }
}
