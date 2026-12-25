/** The place and server a job was opened from, so its full page can lead back there and use the server's name. */
import { places } from '../places/list'

export type From = { path: string; server: string }
const key = (attempt: string) => `veyralabs.from.${attempt}`

export const remember = (attempt: string, from: From) => localStorage.setItem(key(attempt), JSON.stringify(from))

export function openedFrom(attempt: string): (From & { name: string }) | undefined {
  try {
    const from = JSON.parse(localStorage.getItem(key(attempt)) ?? '') as From
    const place = places.find((p) => p.jobs.some((j) => j.to.split('?')[0] === from.path))
    // "The hosting hall" reads as "Back to the hosting hall".
    return place && { ...from, name: place.name.replace(/^The /, 'the ') }
  } catch {
    return undefined
  }
}
