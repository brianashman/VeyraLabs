import { useCallback, useEffect, useRef, useState } from 'react'
import { post, request, type Attempt } from '../lib/api'
import type { Real } from './rackList'

/**
 * The attempt behind a real server, and whether it works right now. It is an ordinary attempt at an ordinary problem:
 * one already open from the problem list is picked up here, and one started here can be finished on its own page.
 */
export function useServer({ name, job, real }: Real, watching: boolean) {
  const stored = `veyralabs.night.${name}`
  const [attempt, setAttempt] = useState<Attempt>()
  const [healthy, setHealthy] = useState(false)
  const [failure, setFailure] = useState('')
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let gone = false
    const id = localStorage.getItem(stored)
    void request<Attempt[]>('/api/attempts').then((all) => {
      if (gone) return
      const simulated = all.filter((a) => !a.labId && real.faults.includes(a.exerciseId))
      // Only one that can still be worked on, or was just finished here, is worth keeping.
      const found = simulated.find((a) => a.id === id && (a.status === 'active' || (a.status === 'completed' && a.debrief?.card.resolved)))
      const open = found?.status === 'active' ? found : simulated.find((a) => a.status === 'active') ?? found
      if (open) {
        localStorage.setItem(stored, open.id)
        setAttempt(open)
      } else localStorage.removeItem(stored)
    }).catch((e: Error) => setFailure(e.message)).finally(() => { if (!gone) setLoaded(true) })
    return () => { gone = true }
  }, [stored, real])

  const id = attempt?.id
  useEffect(() => {
    if (!id) return setHealthy(false)
    let gone = false, timer = 0
    const ask = () => request<{ status: string; healthy: boolean }>(`/api/attempts/${id}/health`)
      .then((found) => {
        if (gone) return
        setHealthy(found.healthy)
        if (found.status === 'active') timer = window.setTimeout(ask, watching ? 1500 : 5000)
      })
      .catch(() => { if (!gone) timer = window.setTimeout(ask, 8000) })
    void ask()
    return () => { gone = true; clearTimeout(timer) }
  }, [id, watching])

  const starting = useRef(false)
  /** Breaks the server in a new way. */
  const start = useCallback(async (previous?: string) => {
    if (starting.current) return
    starting.current = true
    setFailure('')
    try {
      const others = real.faults.filter((f) => f !== previous)
      const next = await post<Attempt>('/api/attempts', { exerciseId: others[Math.floor(Math.random() * others.length)] })
      localStorage.setItem(stored, next.id)
      setHealthy(false)
      setAttempt(next)
    } catch (e) {
      setFailure((e as Error).message)
    } finally {
      starting.current = false
    }
  }, [stored, real])

  const again = async () => {
    if (attempt?.status === 'active') await post(`/api/attempts/${attempt.id}/abandon`)
    await start(attempt?.exerciseId)
  }

  return { name, job, real, attempt, healthy, failure, loaded, start, again }
}

export type Server = ReturnType<typeof useServer>
