import { useEffect, useSyncExternalStore } from 'react'
import { request } from './api'

export type NewRelease = { version: string; security: boolean; page: string; download: string | null; file: string | null; sha256: string | null }
export type Updates = { current: string; automatic: boolean | null; checkedAt: string | null; newer: NewRelease | null }

// The notice at the top and the Settings section show the same answer, so it is asked for once and shared.
let latest: Updates | undefined
let opened: Promise<void> | undefined
const listeners = new Set<() => void>()
const publish = (next: Updates) => { latest = next; listeners.forEach((f) => f()) }
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }

export const headline = (release: NewRelease) =>
  release.security ? `Security update: Veyra Labs ${release.version} is out.` : `Veyra Labs ${release.version} is out.`

export const checkForUpdates = () => request<Updates>('/api/updates/check', 'POST').then(publish)
export const chooseUpdates = (automatic: boolean) => request<Updates>('/api/updates', 'PUT', { automatic }).then(publish)

export function useUpdates() {
  const updates = useSyncExternalStore(subscribe, () => latest)
  useEffect(() => {
    // Once each time the app is opened. A failure here is never the reader's problem.
    opened ??= request<Updates>('/api/updates').then(publish, () => {})
  }, [])
  return updates
}
