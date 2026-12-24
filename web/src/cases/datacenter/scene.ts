import { createWalk } from '../walker'
import type { Shown } from './jobs'
import { build, start, type Spot } from './place'
import * as basement from './basement'
import { sound as hallSound } from './place'

import type { Shift } from './items'

export const places = { hall: { build, start, sound: hallSound }, basement }
export type PlaceName = keyof typeof places

/** A data center, walkable. */
export function createDataCenter(name: PlaceName, host: HTMLElement, on: { aim: (spot?: Spot) => void; use: (spot: Spot) => void; locked: (yes: boolean) => void }) {
  let set: (next: Record<string, Shown>) => void = () => {}
  // Only the hall has things to work by hand.
  let shift: (next: Shift) => void = () => {}
  let use: (id: string) => { next?: Shift; why?: string } = () => ({})
  let held: Shift | undefined
  const walk = createWalk<Spot>(host, (scene, body) => {
    const place = places[name].build(scene, body)
    set = place.set
    const extra = 'shift' in place ? place as unknown as ReturnType<typeof build> : undefined
    if (extra) { shift = extra.shift; use = extra.use }
    return { spots: place.spots, start: places[name].start, tick: place.tick, dispose: 'dispose' in place ? place.dispose as () => void : undefined, active: extra?.active, finish: 'finish' in place ? place.finish : undefined, mood: 'mood' in place ? place.mood : undefined, bounds: extra?.bounds, shut: extra?.shut, sound: places[name].sound,
      noise: (s) => s.kind === 'hand' ? undefined : 'computer' }
  }, on)
  return { ...walk, sound: walk.sound, silence: walk.silence, heard: walk.heard, set: (next: Record<string, Shown>) => set(next), shift: (next: Shift) => { held = next; shift(next) }, use: (id: string) => use(id), held: () => held }
}
