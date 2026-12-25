/** The picture on the open laptops: the on-call laptop as it opens (Screen.tsx), with the servers as they are now. */
import { screenPicture, type Line } from '../screens/picture'
import { realMachines } from './rackList'

let healthy: (name: string) => boolean = () => true
const made = new Map<string, ReturnType<typeof screenPicture>>()

/** Where the laptops read the servers' health. */
export const laptopsFollow = (read: (name: string) => boolean) => { healthy = read; made.clear() }
export const repaintLaptops = () => made.forEach((one) => one.paint())
const tiles = ['#6ea2f5', '#a6543f', '#2f6fc4', '#9a6a2f', '#252b3a']

export function laptopScreen() {
  const had = made.get('laptop')
  if (had) return had.texture
  const screen = screenPicture(() => {
    const down = realMachines.filter((m) => !healthy(m.name))
    return {
      system: 'linux', name: 'On-call laptop', tiles,
      panes: [
        { title: 'Alerts', at: [0, 0, 57, 100], lines: [[down.length ? `${down.length} open` : 'Nothing is open', 'dim'], '',
          ...realMachines.flatMap((m): Line[] => [m.name, healthy(m.name) ? [`✓  ${m.real.well}`, 'good'] : ['▲  Ticket open', 'warn'], ''])] },
        { title: 'Tickets', at: [58.5, 0, 41.5, 100], lines: down.length ? down.flatMap((m): Line[] => [m.name, [m.real.trouble, 'warn'], [m.job, 'dim'], '']) : [['No open tickets', 'dim']] },
      ],
    }
  })
  made.set('laptop', screen)
  return screen.texture
}

/** The console on the crash cart opens on the first server that needs somebody: its terminal, with the ticket beside it. */
export function consoleScreen() {
  const screen = screenPicture(() => {
    const server = realMachines.find((m) => !healthy(m.name)), name = (server ?? realMachines[0]).name
    return {
      system: 'linux', name: 'Server console', tiles,
      panes: [
        { title: 'Terminal', at: [0, 0, 63, 100], terminal: true, lines: [[name, 'dim'], '', ['$ _', 'said']] },
        { title: 'Ticket and help', at: [64.5, 0, 35.5, 100], lines: server ? [[server.real.trouble, 'warn'], [server.job, 'dim']] : [['Nothing is open', 'dim']] },
      ],
    }
  })
  made.set('console', screen)
  return screen.texture
}
