import { createWalk } from '../walker'
import { build, start, type Shown, type Spot } from './place'

/** The data center, walkable. */
export function createDataCenter(host: HTMLElement, on: { aim: (spot?: Spot) => void; use: (spot: Spot) => void; locked: (yes: boolean) => void }) {
  let set: (next: Record<string, Shown>) => void = () => {}
  const walk = createWalk<Spot>(host, (scene) => {
    const place = build(scene)
    set = place.set
    return { spots: place.spots, start, dot: () => undefined, tick: place.tick }
  }, on)
  return { ...walk, set: (next: Record<string, Shown>) => set(next) }
}
