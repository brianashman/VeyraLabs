import { useCallback, useEffect, useRef, useState } from 'react'
import { post, request, type Attempt, type Exercise } from '../lib/api'
import { suits, type Real } from './rackList'

/**
 * The attempt behind a real server, and whether it works right now. It is an ordinary attempt at an ordinary problem:
 * one already open from the problem list is picked up here, and one started here can be finished on its own page.
 */
export function useServer(machine: Real, watching: boolean) {
  const { name, job, real } = machine
  const stored = `veyralabs.night.${name}`
  const [attempt, setAttempt] = useState<Attempt>()
  const [healthy, setHealthy] = useState(false)
  const [failure, setFailure] = useState('')
  const [{ ticket, off }, setTrouble] = useState({ ticket: '', off: false })
  const [broke, setBroke] = useState<string[]>()
  const heard = useCallback((found: Health) => {
    setHealthy(found.healthy && !found.broke?.length)
    setTrouble({ ticket: found.ticket || (found.broke?.length ? 'Fixed, but something else is wrong now' : ''), off: !!found.off })
    setBroke(found.broke)
  }, [])
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let gone = false
    const id = localStorage.getItem(stored)
    void request<Attempt[]>('/api/attempts').then((all) => {
      if (gone) return
      const simulated = all.filter((a) => !a.labId && suits(machine, a.exerciseId))
      // Only one that can still be worked on, or was just finished here, is worth keeping.
      const found = simulated.find((a) => a.id === id && (a.status === 'active' || (a.status === 'completed' && a.debrief?.card.resolved)))
      const open = found?.status === 'active' ? found : simulated.find((a) => a.status === 'active') ?? found
      if (open) {
        localStorage.setItem(stored, open.id)
        setAttempt(open)
      } else localStorage.removeItem(stored)
    }).catch((e: Error) => setFailure(e.message)).finally(() => { if (!gone) setLoaded(true) })
    return () => { gone = true }
  }, [stored, machine])

  const id = attempt?.id
  useEffect(() => {
    if (!id) return heard({ status: '', healthy: false })
    let gone = false, timer = 0
    const ask = () => request<Health>(`/api/attempts/${id}/health`)
      .then((found) => {
        if (gone) return
        heard(found)
        // A finished server is still watched: it can be taken down again.
        if (found.status === 'active' || found.status === 'completed') timer = window.setTimeout(ask, watching ? 1500 : 5000)
        // Given up elsewhere: the rack is free again.
        else { localStorage.removeItem(stored); setAttempt(undefined) }
      })
      .catch(() => { if (!gone) timer = window.setTimeout(ask, 8000) })
    void ask()
    return () => { gone = true; clearTimeout(timer) }
  }, [id, watching, heard])

  /** The power button. Turning it back on is a restart. */
  const power = async (on: boolean) => {
    if (!id) return `${name} has not been started.`
    try {
      heard(await post<Health>(`/api/attempts/${id}/power`, { on }))
      return ''
    } catch (e) {
      return (e as Error).message
    }
  }
  /** Walking away from it: a fix that would not last comes undone now. */
  const leave = () => { if (id) void post<Health>(`/api/attempts/${id}/leave`).then(heard).catch(() => {}) }

  const starting = useRef(false)
  /** Breaks the server in a new way. */
  const start = useCallback(async (previous?: string) => {
    if (starting.current) return
    starting.current = true
    setFailure('')
    try {
      const next = await post<Attempt>('/api/attempts', { exerciseId: await choose(machine, previous) })
      localStorage.setItem(stored, next.id)
      setHealthy(false)
      setAttempt(next)
    } catch (e) {
      setFailure((e as Error).message)
    } finally {
      starting.current = false
    }
  }, [stored, machine])

  const again = async () => {
    try {
      if (attempt?.status === 'active') await post(`/api/attempts/${attempt.id}/abandon`)
    } catch (e) {
      return setFailure((e as Error).message)
    }
    await start(attempt?.exerciseId)
  }

  /** Puts a chosen problem on the rack, going back to it if it is already open. */
  const pick = async (exerciseId: string) => {
    setFailure('')
    try {
      const open = (await request<Attempt[]>('/api/attempts')).find((a) => !a.labId && a.status === 'active' && a.exerciseId === exerciseId)
      const next = open ?? await post<Attempt>('/api/attempts', { exerciseId })
      localStorage.setItem(stored, next.id)
      setHealthy(false)
      setAttempt(next)
      return true
    } catch (e) {
      setFailure((e as Error).message)
      return false
    }
  }

  return { name, job, real, attempt, setAttempt, healthy, broke, ticket, off, failure, loaded, start, again, pick, power, leave }
}

export type Server = ReturnType<typeof useServer>
type Health = { status: string; healthy: boolean; ticket?: string; off?: boolean; broke?: string[] }

/**
 * A problem from the app's own list that suits this rack: one not solved yet where there is one, as near as can be to
 * the difficulty reached on this rack (one step up for every two solved).
 */
async function choose(machine: Real, previous?: string) {
  const all = (await request<Exercise[]>('/api/exercises')).filter((e) => suits(machine, e.id))
  const level = 1 + Math.floor(all.filter((e) => e.solved).length / 2)
  const others = all.filter((e) => e.id !== previous)
  const fresh = others.filter((e) => !e.solved)
  const from = fresh.length ? fresh : others
  const nearest = Math.min(...from.map((e) => Math.abs(e.difficulty - level)))
  const best = from.filter((e) => Math.abs(e.difficulty - level) === nearest)
  if (!best.length) throw new Error(`There is no problem for ${machine.name}.`)
  return best[Math.floor(Math.random() * best.length)].id
}
