import { createWalk } from '../walker'
import { build, sound, start, type Spot } from './place'
import type { Levels } from '../../places/sound'

/** The warehouse, walkable. */
export function createWarehouse(host: HTMLElement, on: { aim: (spot?: Spot) => void; use: (spot: Spot) => void; locked: (yes: boolean) => void }) {
  let refresh: ReturnType<typeof build>['refresh'] = () => {}
  let use: ReturnType<typeof build>['use'] = () => ({})
  const walk = createWalk<Spot>(host, (scene, body) => {
    const place = build(scene, body)
    refresh = place.refresh
    use = place.use
    return {
      ...place, start, sound,
      noise: (s) => s.kind === 'read' ? 'paper' : s.kind === 'jack' || s.kind === 'socket' || s.kind === 'port' ? 'plug' : s.kind === 'hand' ? undefined : 'computer',
    }
  }, on)
  return { ...walk, sound: (next: Levels) => walk.sound(next), refresh: (...args: Parameters<typeof refresh>) => { refresh(...args) }, use: (id: string) => use(id) }
}
