import { createWalk } from '../walker'
import { build, sound, start, type Spot } from './place'
import type { Levels } from '../../places/sound'

/** The warehouse, walkable. */
export function createWarehouse(host: HTMLElement, on: { aim: (spot?: Spot) => void; use: (spot: Spot) => void; locked: (yes: boolean) => void }) {
  let refresh: ReturnType<typeof build>['refresh'] = () => {}
  const walk = createWalk<Spot>(host, (scene) => {
    const place = build(scene)
    refresh = place.refresh
    return {
      ...place, start, sound,
      noise: (s) => s.kind === 'read' ? 'paper' : s.kind === 'jack' || s.kind === 'socket' || s.kind === 'port' ? 'plug' : s.kind === 'power' ? 'switch' : 'computer',
      dot: (s) => s.kind === 'read' ? s.id : s.kind === 'setup' ? s.device : s.kind === 'console' ? 'console' : s.kind === 'power' ? s.part : undefined,
      framed: (s) => s.kind === 'port' || s.kind === 'jack' || s.kind === 'socket',
    }
  }, on)
  return { ...walk, sound: (next: Levels) => walk.sound(next), refresh: (...args: Parameters<typeof refresh>) => { refresh(...args); walk.redot() } }
}
