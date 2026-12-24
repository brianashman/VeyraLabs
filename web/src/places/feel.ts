/**
 * The settings the 3D places read while they run. PrefsProvider fills it in, so a change made anywhere, the built-in
 * AI included, is felt at once without building the room again.
 */
export type Feel = {
  nightLook: number; nightWalk: number; invertLook: boolean; fieldOfView: number; walkKeys: 'wasd' | 'zqsd'
  brightness: number; crosshair: boolean; aimOutline: boolean; nightQuality: 'auto' | 'high' | 'medium' | 'low'
  nightSound: boolean; nightVolume: number; roomVolume: number; callVolume: number; nightMusic: boolean; nightMusicVolume: number
  incidentPace: 'calm' | 'normal' | 'fast'; pauseHidden: boolean
}

export const feel: Feel = {
  nightLook: 1, nightWalk: 1, invertLook: false, fieldOfView: 72, walkKeys: 'wasd', brightness: 100, crosshair: true, aimOutline: true,
  nightQuality: 'auto', nightSound: true, nightVolume: 50, roomVolume: 60, callVolume: 80, nightMusic: true, nightMusicVolume: 20,
  incidentPace: 'normal', pauseHidden: true,
}

const heard = new Set<() => void>()
/** Told after every change. Returns how to stop. */
export const onFeel = (hear: () => void) => {
  heard.add(hear)
  return () => void heard.delete(hear)
}
export function setFeel(from: Partial<Feel>) {
  let changed = false
  for (const key of Object.keys(feel) as (keyof Feel)[]) {
    if (from[key] === undefined || from[key] === feel[key]) continue
    Object.assign(feel, { [key]: from[key] })
    changed = true
  }
  if (changed) heard.forEach((hear) => hear())
}

const asked = new Set<(patch: Partial<Feel>) => void>()
export const onAsked = (keep: (patch: Partial<Feel>) => void) => {
  asked.add(keep)
  return () => void asked.delete(keep)
}
/** A change made inside a place, felt at once and kept with the other settings. */
export function choose(patch: Partial<Feel>) {
  setFeel(patch)
  asked.forEach((keep) => keep(patch))
}

/** The key that walks each way, as the keyboard sends it. The arrows always work. */
export const walking = () => ({ wasd: ['w', 's', 'a', 'd'], zqsd: ['z', 's', 'q', 'd'] })[feel.walkKeys]
/** The walking keys as written in help. */
export const walkNames = () => feel.walkKeys.toUpperCase().split('').join(' ')

/** A second of an incident's clock, over and over, at the chosen pace. Returns how to stop. */
export function everyBeat(run: () => void) {
  let timer = 0
  const next = () => {
    timer = window.setTimeout(() => {
      if (!(document.hidden && feel.pauseHidden)) run()
      next()
    }, { calm: 2000, normal: 1000, fast: 500 }[feel.incidentPace])
  }
  next()
  return () => window.clearTimeout(timer)
}
