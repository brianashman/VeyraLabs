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
    return { spots: place.spots, start: places[name].start, dot: () => undefined, tick: place.tick,
      // Each server with a job hums where it stands.
      scape: {
        floor: () => name === 'hall' ? 'metal' : 'tile',
        beds: place.spots.map((s) => ({ at: s.at, kind: 'fan' as const, level: s.kind === 'job' ? 0.35 : 0.1 })),
        events: [{ at: [places[name].start.x, 2.4, places[name].start.z - 5], sound: 'tick' as const, every: [1, 1] as [number, number] }],
      },
      deed: () => 'computer' as const }
  }, on)
  return { ...walk, set: (next: Record<string, Shown>) => set(next) }
}
