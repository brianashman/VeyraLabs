import { useEffect, useSyncExternalStore } from 'react'
import { post, request } from './api'

export type Model = { key: string; name: string; sizeMb: number; embedding: boolean; instances: string[]; loadedContext: number }
export type ModelState = {
  managed: boolean; local: boolean; models: Model[]; problem: string
  /** The model chosen in Settings, or empty for automatic. */
  selected: string
  /** The model AI features would use now, or empty when they cannot run. */
  current: string
  ready: boolean; reason: string; loading: string
}

// One copy of the model state for the whole app, asked for only while something on screen needs it.
let state: ModelState | undefined
const listeners = new Set<() => void>()
let timer: number | undefined

const publish = (next: ModelState) => {
  state = next
  listeners.forEach((l) => l())
}
export const refreshModels = () => request<ModelState>('/api/ai/models').then(publish, () => {})
const tick = () => { if (!document.hidden) void refreshModels() }

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (listeners.size === 1) {
    tick()
    timer = window.setInterval(tick, 4000)
    window.addEventListener('focus', tick)
  }
  return () => {
    listeners.delete(listener)
    if (!listeners.size) {
      window.clearInterval(timer)
      window.removeEventListener('focus', tick)
    }
  }
}

export function useModels() {
  const data = useSyncExternalStore(subscribe, () => state)
  useEffect(() => { void refreshModels() }, [])
  return data
}

/** Whether AI actions can run, and if not, why. The server checks again, so unknown counts as ready. */
export function useAiReady() {
  const data = useModels()
  return { ready: data?.ready ?? true, reason: data && !data.ready ? data.reason : '' }
}

type Settings = { endpoint: string; model: string; temperature: number; maxTokens: number; timeoutSeconds: number }

export async function chooseModel(key: string) {
  const settings = await request<Settings>('/api/ai/settings')
  await request('/api/ai/settings', 'PUT', { ...settings, apiKey: null, model: key })
  await refreshModels()
}

export async function loadModel(key: string) {
  if (state) publish({ ...state, loading: key })
  try {
    publish(await post<ModelState>('/api/ai/models/load', { model: key }))
  } catch (e) {
    await refreshModels()
    throw e
  }
}

export async function unloadModel(instanceId: string) {
  publish(await post<ModelState>('/api/ai/models/unload', { instanceId }))
}
