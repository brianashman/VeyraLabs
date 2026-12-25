/** The screens in the office that open: painted as they open (Screen.tsx), with the servers as they are now. */
import { livePicture, screenPicture, type Line } from '../screens/picture'
import { random } from './kit'
import { realMachines } from './rackList'

let healthy: (name: string) => boolean = () => true
const made = new Map<string, { texture: ReturnType<typeof screenPicture>['texture']; paint: () => void }>()

/** Where the laptops read the servers' health. */
export const laptopsFollow = (read: (name: string) => boolean) => { healthy = read; made.clear() }
const capital = (text: string) => text[0].toUpperCase() + text.slice(1)
export const repaintLaptops = () => made.forEach((one) => one.paint())
const tiles = ['#6ea2f5', '#a6543f', '#2f6fc4', '#9a6a2f', '#252b3a']

/** Every server on a card of its own, as the Alerts window has them. */
const alerts = () => realMachines.map((m) => ({ title: m.name, text: healthy(m.name) ? m.real.well : m.real.trouble, colour: healthy(m.name) ? 'good' as const : 'warn' as const, button: true }))

/**
 * The two screens on the on-call desk. On the left is what opens there, the alerts beside a log that keeps coming. On
 * the right the next workspace: shells on the servers, and the tickets.
 */
export function monitoringScreens() {
  const roll = random(2), clock = new Date()
  let seconds = clock.getHours() * 3600 + clock.getMinutes() * 60
  // Only what is true whether a server is well or not.
  const things = ['sshd: session opened for ops', 'systemd: Started Daily apt activities', 'cron: (root) CMD run-parts', 'sudo: ops : COMMAND=/usr/bin/journalctl', 'chronyd: Selected source 10.0.0.1', 'systemd: Started Rotate log files']
  const next = (): Line => {
    seconds += 1 + Math.floor(roll() * 40)
    const at = [seconds / 3600 % 24, seconds / 60 % 60].map((v) => String(Math.floor(v)).padStart(2, '0')).join(':')
    return `${at} ${realMachines[Math.floor(roll() * realMachines.length)].name} ${things[Math.floor(roll() * things.length)]}`
  }
  const log = Array.from({ length: 15 }, next)
  const left = livePicture(() => ({
    system: 'linux', name: 'Monitoring screens', tiles,
    panes: [{ title: 'Alerts', at: [0, 0, 47, 100], size: 28, cards: alerts() }, { title: 'Logs', at: [48.5, 0, 51.5, 100], terminal: true, tabs: realMachines.map((m) => m.name) }],
  }), 1, () => log.map((line, i): Line => i === log.length - 1 ? [String(line), 'said'] : line))
  const right = screenPicture(() => {
    const down = realMachines.filter((m) => !healthy(m.name))
    return {
      system: 'linux', name: 'Monitoring screens', tiles, space: 1,
      panes: [
        { title: 'Terminal', at: [0, 0, 60, 58], terminal: true, tabs: realMachines.map((m) => m.name), lines: [[`ops@${realMachines[0].name}:~$ _`, 'said']] },
        { title: 'On-call notes', at: [0, 60, 60, 40], doc: 5 },
        { title: 'Tickets', at: [61.5, 0, 38.5, 100], size: 24, ...(down.length ? { cards: down.map((m) => ({ title: capital(m.real.trouble), text: m.name, colour: 'warn' as const })) } : { lines: [['No open tickets', 'dim']] satisfies Line[] }) },
      ],
    }
  })
  made.set('monitoring', left)
  made.set('monitoring next', right)
  return { left: left.texture, right: right.texture, step: () => { log.shift(); log.push(next()); left.step() } }
}

export function laptopScreen() {
  const had = made.get('laptop')
  if (had) return had.texture
  const screen = screenPicture(() => {
    return {
      system: 'linux', name: 'On-call laptop', tiles,
      panes: [
        { title: 'Alerts', at: [0, 0, 57, 100], cards: alerts() },
        { title: 'Tickets', at: [58.5, 0, 41.5, 100], cards: realMachines.map((m) => ({ title: capital(healthy(m.name) ? m.real.well : m.real.trouble), text: m.name, colour: healthy(m.name) ? 'good' : 'warn' })) },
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
        { title: 'Terminal', at: [0, 0, 63, 100], terminal: true, tabs: [name, ...realMachines.map((m) => m.name).filter((n) => n !== name)], lines: [[`student@${name}:~$ _`, 'said']] },
        { title: 'Ticket and help', at: [64.5, 0, 35.5, 100], lines: server ? [[server.real.trouble, 'warn'], [server.job, 'dim']] : [['Nothing is open', 'dim']] },
      ],
    }
  })
  made.set('console', screen)
  return screen.texture
}
