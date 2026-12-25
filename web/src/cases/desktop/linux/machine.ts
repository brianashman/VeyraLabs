/**
 * The simulated Linux machine behind the desktop, which is the one the terminal is on. Every window reads one shared
 * copy of it, fetched again every two seconds, so what is typed in the terminal shows in the windows.
 */
import { useCallback, useSyncExternalStore } from 'react'
import { post, request } from '../../../lib/api'

export type Process = { pid: number; user: string; name: string; command: string; cpu: number; kib: number; unit: string | null }
export type Unit = { name: string; description: string; active: string; sub: string; enabled: string }
export type Disk = { device: string; folder: string; kib: number; usedKib: number }
export type User = { name: string; uid: number; home: string; shell: string; groups: string[]; locked: boolean }
export type Listener = { address: string; port: number; program: string; pid: number }
export type Machine = {
  name: string; system: string; kernel: string; upSeconds: number; load: string; cpuPercent: number
  memoryKib: number; usedKib: number; availableKib: number; swapKib: number
  processes: Process[]; units: Unit[]; disks: Disk[]; users: User[]; groups: string[]
  network: { interface: string; address: string; gateway: string; listening: Listener[] }
  journal: string[]
  fileStamp: number
}
export type Ran = { output: string; error: string; code: number }

type State = { machine?: Machine; problem?: string }
type Store = { state: State; readers: Set<() => void>; refresh: () => Promise<void>; timer?: number }
const stores = new Map<string, Store>()

export const deskUrl = (attempt: string) => `/api/attempts/${attempt}/desk`

function storeOf(attempt: string): Store {
  let store = stores.get(attempt)
  if (store) return store
  let seen = '', asked = 0
  const tell = (state: State) => { made.state = state; made.readers.forEach((read) => read()) }
  const made: Store = {
    state: {}, readers: new Set(),
    refresh: async () => {
      const mine = ++asked
      try {
        const machine = await request<Machine>(deskUrl(attempt))
        // An older answer that arrives late, or one that says nothing new, changes nothing.
        const text = JSON.stringify(machine)
        if (mine !== asked || (text === seen && !made.state.problem)) return
        seen = text
        tell({ machine })
      } catch (e) {
        if (mine === asked) tell({ ...made.state, problem: (e as Error).message })
      }
    },
  }
  stores.set(attempt, made)
  return made
}

export function useMachine(attempt: string) {
  const store = storeOf(attempt)
  const subscribe = useCallback((read: () => void) => {
    store.readers.add(read)
    if (store.readers.size === 1) {
      void store.refresh()
      store.timer = window.setInterval(() => { if (!document.hidden) void store.refresh() }, 2000)
    }
    return () => {
      store.readers.delete(read)
      if (!store.readers.size) window.clearInterval(store.timer)
    }
  }, [store])
  return useSyncExternalStore(subscribe, () => store.state)
}

/** Runs a command that only reads, for a window that shows what it prints. The machine is not fetched again. */
export const look = (attempt: string, command: string) =>
  post<Ran>(`${deskUrl(attempt)}/run`, { command }).catch((e: Error): Ran => ({ output: '', error: e.message, code: 1 }))

/** Runs a command as the learner would, then reads the machine again. */
export async function run(attempt: string, command: string): Promise<Ran> {
  try {
    return await post<Ran>(`${deskUrl(attempt)}/run`, { command })
  } catch (e) {
    return { output: '', error: (e as Error).message, code: 1 }
  } finally {
    await storeOf(attempt).refresh()
  }
}

export const size = (kib: number) => kib >= 1048576 ? `${(kib / 1048576).toFixed(1)} GB` : kib >= 1024 ? `${Math.round(kib / 1024)} MB` : `${kib} KB`
export const upTime = (seconds: number) => `${Math.floor(seconds / 86400)} days, ${Math.floor(seconds / 3600) % 24} hours`
