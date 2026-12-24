import { createWalk } from '../walker'
import type { Shown } from './jobs'
import { build, start, type Spot } from './place'
import * as basement from './basement'
import { sound as hallSound } from './place'

import type { Hall } from '../../site/hall'

export const places = { hall: { build, start, sound: hallSound }, basement }
export type PlaceName = keyof typeof places

/** A data center, walkable. */
export function createDataCenter(name: PlaceName, host: HTMLElement, on: { aim: (spot?: Spot) => void; use: (spot: Spot) => void; locked: (yes: boolean) => void }) {
  let set: (next: Record<string, Shown>) => void = () => {}
  // Only the hall has things to work by hand.
  let hardware: (next: Hall) => void = () => {}
  const walk = createWalk<Spot>(host, (scene) => {
    const place = places[name].build(scene)
    set = place.set
    const extra = 'hardware' in place ? place as ReturnType<typeof build> : undefined
    if (extra) hardware = extra.hardware
    return { spots: place.spots, start: places[name].start, dot: () => undefined, tick: place.tick, active: extra?.active, framed: (s) => s.kind === 'thing', sound: places[name].sound,
      noise: (s) => s.kind !== 'thing' ? 'computer' : s.thing.is === 'door' || s.thing.is === 'server' ? 'door' : s.thing.is === 'bay' ? 'unplug' : 'plug' }
  }, on)
  return { ...walk, sound: walk.sound, set: (next: Record<string, Shown>) => set(next), hardware: (next: Hall) => hardware(next) }
}
