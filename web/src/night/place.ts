/**
 * Where the walker last stood. Kept while the app is open, so a terminal, the 2D office or another page does not move
 * them, and over a reload of this tab. A new visit is a new night.
 */
export type Place = { seed: number; x: number; z: number; yaw: number; pitch: number }

const KEY = 'veyralabs.night.place'
let kept: Place | undefined

export function recall(): Place | undefined {
  const [load] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
  if (kept || load?.type !== 'reload') return kept
  try { return (kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') ?? undefined) } catch { return undefined }
}

export function remember(place: Place) {
  kept = place
  try { sessionStorage.setItem(KEY, JSON.stringify(place)) } catch { /* private windows may refuse */ }
}
