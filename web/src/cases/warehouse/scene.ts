import type { Scape } from '../../places/sound'
import { createWalk } from '../walker'
import { build, start, type Spot } from './place'

// A concrete floor, the comms cabinet humming, the yard past the loading doors and someone typing at the desk.
const scape: Scape = {
  floor: () => 'tile',
  beds: [{ at: [0, 1.6, -4.9], kind: 'fan', level: 0.4 }, { at: [start.x, 1.6, start.z + 1.5], kind: 'street', level: 0.3 }],
  events: [
    { at: [-5, 1.1, -3.6], sound: 'typing', every: [6, 16] },
    { at: [5.5, 1.2, -2.2], sound: 'phone', every: [60, 130] },
    { at: [start.x, 2.4, start.z + 2], sound: 'birds', every: [12, 30] },
  ],
}

/** The warehouse, walkable. */
export function createWarehouse(host: HTMLElement, on: { aim: (spot?: Spot) => void; use: (spot: Spot) => void; locked: (yes: boolean) => void }) {
  let refresh: ReturnType<typeof build>['refresh'] = () => {}
  const walk = createWalk<Spot>(host, (scene) => {
    const place = build(scene)
    refresh = place.refresh
    return {
      ...place, start, scape,
      deed: (s) => s.kind === 'read' ? 'paper' : s.kind === 'jack' || s.kind === 'socket' ? 'unplug' : s.kind === 'port' ? 'plug' : s.kind === 'power' ? 'switch' : 'computer',
      dot: (s) => s.kind === 'read' ? s.id : s.kind === 'setup' ? s.device : s.kind === 'console' ? 'console' : s.kind === 'power' ? s.part : undefined,
      framed: (s) => s.kind === 'port' || s.kind === 'jack' || s.kind === 'socket',
    }
  }, on)
  return { ...walk, refresh: (...args: Parameters<typeof refresh>) => { refresh(...args); walk.redot() } }
}
