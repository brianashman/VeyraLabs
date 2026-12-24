import { createWalk } from '../walker'
import type { Shown } from './jobs'
import { build, start, type Spot } from './place'
import * as basement from './basement'

export const places = { hall: { build, start }, basement }
export type PlaceName = keyof typeof places

/** A data center, walkable. */
export function createDataCenter(name: PlaceName, host: HTMLElement, on: { aim: (spot?: Spot) => void; use: (spot: Spot) => void; locked: (yes: boolean) => void }) {
  let set: (next: Record<string, Shown>) => void = () => {}
  const walk = createWalk<Spot>(host, (scene) => {
    const place = places[name].build(scene)
    set = place.set
    return { spots: place.spots, start: places[name].start, dot: () => undefined, tick: place.tick }
  }, on)
  return { ...walk, set: (next: Record<string, Shown>) => set(next) }
}
