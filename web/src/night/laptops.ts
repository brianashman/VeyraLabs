/** The picture on the open laptops: the on-call laptop as it opens (Screen.tsx), with the servers as they are now. */
import { screenPicture } from '../screens/picture'
import { realMachines } from './rackList'

let healthy: (name: string) => boolean = () => true
let made: ReturnType<typeof screenPicture> | undefined

/** Where the laptops read the servers' health. */
export const laptopsFollow = (read: (name: string) => boolean) => { healthy = read }
export const repaintLaptops = () => made?.paint()

export function laptopScreen() {
  made = screenPicture(() => {
    const down = realMachines.filter((m) => !healthy(m.name))
    return {
      system: 'linux', name: 'On-call laptop', tiles: ['#6ea2f5', '#a6543f', '#2f6fc4', '#9a6a2f', '#252b3a'],
      panes: [
        { title: 'Alerts', at: [0, 0, 57, 100], lines: [[down.length ? `${down.length} open` : 'Nothing is open', 'dim'], '',
          ...realMachines.flatMap((m): ([string, 'good' | 'warn' | 'dim'] | string)[] => [m.name, healthy(m.name) ? [`✓  ${m.real.well}`, 'good'] : ['▲  Ticket open', 'warn'], ''])] },
        { title: 'Tickets', at: [58.5, 0, 41.5, 100], lines: down.length ? down.flatMap((m) => [m.name, [`${m.real.trouble}`, 'warn'] as [string, 'warn'], [m.job, 'dim'] as [string, 'dim'], '']) : [['No open tickets', 'dim']] },
      ],
    }
  })
  return made.texture
}
