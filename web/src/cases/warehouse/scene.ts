import { createWalk } from '../walker'
import { build, sound, start, type Spot } from './place'
import { hiddenStart } from './hidden'
import type { Levels } from '../../places/sound'

/** The warehouse, walkable. */
export function createWarehouse(host: HTMLElement, on: { aim: (spot?: Spot) => void; use: (spot: Spot) => void; locked: (yes: boolean) => void }, search = false) {
  let refresh: ReturnType<typeof build>['refresh'] = () => {}
  let use: ReturnType<typeof build>['use'] = () => ({})
  let made: ReturnType<typeof build> | undefined
  const walk = createWalk<Spot>(host, (scene, body) => {
    const place = (made = build(scene, body, search))
    refresh = place.refresh
    use = place.use
    return {
      ...place, start: search ? hiddenStart : start, sound,
      noise: (s) => s.kind === 'read' ? 'paper' : s.kind === 'console' || s.kind === 'setup' ? 'computer' : undefined,
    }
  }, on)
  return { ...walk, dispose: () => { made?.drop(); walk.dispose() }, sound: (next: Levels) => walk.sound(next), refresh: (...args: Parameters<typeof refresh>) => { refresh(...args) }, use: (id: string) => use(id),
    bay: (...args: Parameters<ReturnType<typeof build>['bay']>) => made?.bay(...args), tug: (...args: Parameters<ReturnType<typeof build>['tug']>) => made?.tug(...args), trace: (...args: Parameters<ReturnType<typeof build>['trace']>) => made?.trace(...args),
    converse: (who?: string) => walk.converse(made?.spots.find((s) => s.kind === 'person' && s.who === who)?.at), spots: () => made!.spots, lift: () => made!.lift(), jack: (id: Parameters<ReturnType<typeof build>['jack']>[0]) => made!.jack(id), box: (plugged: boolean) => made?.box(plugged) }
}
