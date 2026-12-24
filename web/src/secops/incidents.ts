/**
 * The incidents the security room can be set to. The tools never change; an incident is only a starting site, what has
 * to be true of it afterwards, and what the night does. See docs/site-model.md.
 */
import { alerts, addressOf, byId, emptySite, fromOutside, linked, reaches, record, unsaved, type Site, type SiteEvent } from '../site/model'
import type { Scenario, Task } from '../site/scenario'
import { warehouse } from '../site/warehouse'
import type { Console } from './sim'

export const attacker = '198.51.100.226', sprayer = '198.51.100.189', home = '192.0.2.61', nextAttacker = '203.0.113.77', relay = '203.0.113.50'

export type Incident = Scenario & {
  /** Which console each tool in the room opens. */
  consoles: Partial<Record<string, Console>>
  /** What a rule can watch, as the event kinds. */
  signals: [string, string][]
  /** What the monitor shows: a line, and whether it is good news. */
  live: (site: Site) => [string, boolean][]
}

const task = (name: string, ok: (s: Site) => boolean, good: string, bad: string | ((s: Site) => string)): Task =>
  ({ name, check: (s) => { const is = ok(s); return { ok: is, detail: is ? good : typeof bad === 'string' ? bad : bad(s) } } })

/** The rule tasks: it must flag the replayed attempt, and nothing that staff did. */
function ruleTasks(next: string, known: string[]): Task[] {
  const flagged = (s: Site) => [...new Set(s.rules.flatMap((r) => alerts(r, s.events)))]
  const noisy = (s: Site) => flagged(s).filter((a) => a !== next && !known.includes(a))
  return [
    task('Your rule catches the next attempt', (s) => flagged(s).includes(next), `Your rule raised an alert for ${next}.`,
      (s) => s.rules.length ? 'Your rule stayed silent while a new address tried.' : 'No rule was saved, so nobody was told.'),
    task('Your rule leaves ordinary work alone', (s) => s.rules.length > 0 && noisy(s).length === 0, 'No alert for staff.',
      (s) => s.rules.length ? `It also flags ${noisy(s).join(', ')}.` : 'There is no rule.'),
  ]
}

/** Slow guesses then a sign-in, as the records would show them. */
function attempt(site: Site, source: string, user: string) {
  const from = site.clock + 3_600_000
  let next = site
  for (let i = 0; i < 12; i++) next = record(next, { time: from + i * 45_000, computer: 'server', kind: 'failed', source, user })
  return record(next, { time: from + 12 * 45_000, computer: 'server', kind: 'remote', source, user })
}

const rds = 'rds'
const session = (s: Site, id: string) => (s.devices[id].sessions ?? []).length > 0

const beacon: Incident = {
  id: 'secops-beacon',
  title: 'The server that calls out',
  brief: 'A review of the DNS records shows the remote desktop server asking for a name nobody recognises. Find out how someone got in, then shut them out without stopping people working.',
  site: () => ({
    ...emptySite(),
    clock: Date.UTC(2026, 2, 9, 20, 0),
    devices: byId([{
      id: rds, name: 'STO-RDS01', kind: 'server', mac: '001a.4c00.0015', address: { ip: '10.20.1.15', mask: '255.255.255.0', gateway: '10.20.1.1' },
      services: { WinHealthSvc: { state: 'running', start: 'auto' } }, processes: ['winhealth'], files: ['C:\\ProgramData\\WinHealth\\winhealth.exe'],
      sessions: [{ id: 3, user: 'it.admin', source: attacker }],
    }]),
    firewall: { forwards: [{ port: 3389, device: rds, from: 'any' }], blocked: [], between: [] },
    accounts: {
      'it.admin': { name: 'it.admin', enabled: true, passwordReset: false, groups: ['Domain Admins'] },
      'ibrahim.lindqvist': { name: 'ibrahim.lindqvist', enabled: true, passwordReset: false, groups: ['Domain Users'] },
    },
  }),
  tasks: [
    task('The intruder’s session is over', (s) => !session(s, rds), 'Nobody was left signed in.', `The session from ${attacker} was still open.`),
    task('The stolen password no longer works', (s) => s.accounts['it.admin'].passwordReset || !s.accounts['it.admin'].enabled, 'The old password was refused.', 'The stolen password still works.'),
    task('The service is deleted', (s) => s.devices[rds].services!.WinHealthSvc.state === 'deleted', 'No service came back after the restart.', 'The server restarted at 3 AM and the service was there again.'),
    task('Its program is gone', (s) => !s.devices[rds].processes!.length && !s.devices[rds].files!.length, 'Nothing called out.',
      (s) => s.devices[rds].processes!.length ? 'winhealth.exe kept calling out all night.' : 'winhealth.exe is still on the disk.'),
    task('Strangers cannot reach remote desktop', (s) => !fromOutside(s, nextAttacker, 3389) && s.firewall.forwards[0].from !== 'any', `${nextAttacker} knocked on 3389 and got nothing.`, `3389 still answers the internet. ${nextAttacker} started guessing at 2 AM.`),
    task('Ibrahim can still work from home', (s) => fromOutside(s, home, 3389) === rds && s.accounts['ibrahim.lindqvist'].enabled, 'Ibrahim signed in from home at 08:29.', 'Ibrahim rang at 08:35: the remote desktop does not answer.'),
    task('The administrator can still work', (s) => s.accounts['it.admin'].enabled, 'The administrator signed in as usual.', 'The administrator’s account is disabled, so nobody can run the domain.'),
    ...ruleTasks(nextAttacker, [attacker, sprayer]),
  ],
  night: (s) => attempt(s, nextAttacker, 'it.admin'),
  consoles: { fw: 'fw', dc: 'dc', rds: 'rds' },
  signals: [['failed', 'failed sign-ins (4625)'], ['remote', 'remote desktop sign-ins (4624, type 10)']],
  live: (s) => {
    const d = s.devices[rds], f = s.firewall.forwards[0].from
    return [
      [session(s, rds) ? 'Session it.admin from .226: ACTIVE' : 'No outside session', !session(s, rds)],
      [`WinHealthSvc: ${d.services!.WinHealthSvc.state}`, d.services!.WinHealthSvc.state === 'deleted'],
      [d.processes!.length ? 'winhealth.exe is calling out' : 'No calls out', !d.processes!.length],
      [`Port 3389: ${f === 'any' ? 'open to anyone' : f === 'off' ? 'closed' : `only ${f.join(', ')}`}`, f !== 'any'],
    ]
  },
}

// ---- The box in the loading bay: it starts in the warehouse ----

const boxPort = 5

function bay(): Site {
  const base = warehouse()
  const running = { ...base.switch!.running, ports: base.switch!.running.ports.map((p, i) => i === 4 || i === 5 ? { vlan: 10, mode: 'access' as const, up: true, secure: false } : p) }
  let site: Site = {
    ...base,
    switch: { ...base.switch!, running, startup: structuredClone(running) },
    devices: {
      ...base.devices,
      stock: { ...base.devices.server, id: 'stock', sessions: [{ id: 2, user: 'scanner' }], processes: ['relay'], files: ['C:\\Shares\\Stock\\relay.ps1'] },
      box: { id: 'box', name: 'unknown device', kind: 'pc', mac: 'b827.eb9f.4c21', address: { dhcp: true } },
    },
    cables: { ...base.cables, stock: 1, box: boxPort },
    dns: { ...base.dns, 'sync.parcel-relay.example': relay },
    accounts: { scanner: { name: 'scanner', enabled: true, passwordReset: false, groups: ['Stock'] }, mo: { name: 'mo', enabled: true, passwordReset: false, groups: ['Stock'] } },
    clock: Date.UTC(2026, 2, 9, 18, 0),
  }
  delete (site.devices as Record<string, unknown>).server
  delete (site.cables as Record<string, unknown>).server
  const log = (time: number, e: Omit<SiteEvent, 'time'>) => { site = record(site, { ...e, time }) }
  const at = (day: number, hour: number, minute = 0) => Date.UTC(2026, 2, day, hour, minute)
  const scanners = addressOf(site, 'scanners'), box = addressOf(site, 'box')
  site.devices.stock.sessions![0].source = box
  // Staff mistype the scanner PIN now and then.
  for (const [hour, minute] of [[8, 2], [8, 3], [12, 40], [16, 15], [16, 16]]) log(at(9, hour, minute), { computer: 'stock', kind: 'failed', source: scanners, user: 'mo' })
  log(at(9, 16, 17), { computer: 'stock', kind: 'signin', source: scanners, user: 'mo' })
  log(at(9, 19, 12), { computer: 'sw-bay', kind: 'link-up', fields: { port: String(boxPort), mac: 'b827.eb9f.4c21' } })
  log(at(9, 19, 13), { computer: 'firewall', kind: 'dhcp-lease', source: box, fields: { mac: 'b827.eb9f.4c21', name: '(none)' } })
  for (const [i, port] of [22, 80, 135, 445, 3389].entries()) log(at(9, 19, 20) + i * 1000, { computer: 'stock', kind: 'connection', source: box, fields: { port: String(port) } })
  for (let i = 0; i < 14; i++) log(at(9, 19, 25) + i * 40_000, { computer: 'stock', kind: 'failed', source: box, user: 'scanner' })
  log(at(9, 19, 35), { computer: 'stock', kind: 'signin', source: box, user: 'scanner' })
  log(at(9, 19, 37), { computer: 'stock', kind: 'file-created', user: 'scanner', fields: { path: 'C:\\Shares\\Stock\\relay.ps1' } })
  for (let i = 0; i < 6; i++) log(at(9, 20, i * 10), { computer: 'stock', kind: 'outbound', source: addressOf(site, 'stock'), fields: { name: 'sync.parcel-relay.example', to: relay } })
  return site
}

const spareOpen = (s: Site) => s.switch!.running.ports.flatMap((p, i) =>
  p.up && !p.secure && !Object.entries(s.cables).some(([id, n]) => n === i + 1 && id !== 'box') ? [i + 1] : [])

const box: Incident = {
  id: 'secops-bay-box',
  title: 'The box in the loading bay',
  brief: 'The warehouse firm next door has asked for help. Their stock server is talking to a name on the internet every ten minutes, and the cleaner saw a small box with a blinking light under the bay desk. Find it, shut it out, and keep the loading bay working.',
  site: bay,
  tasks: [
    task('The box is off the network', (s) => !linked(s, 'box'), 'The box has no link.', 'The box is still on the stock network.'),
    task('No spare port is left open', (s) => spareOpen(s).length === 0, 'Every empty port is shut or secured.', (s) => `Port ${spareOpen(s).join(' and ')} would take a second box.`),
    task('Its session on the server is over', (s) => !session(s, 'stock'), 'Nobody was left signed in.', 'The session as scanner stayed open.'),
    task('Its script is stopped and removed', (s) => !s.devices.stock.processes!.length && !s.devices.stock.files!.length, 'Nothing ran overnight.', 'relay.ps1 is still there.'),
    task('The guessed password no longer works', (s) => s.accounts.scanner.passwordReset, 'The old password was refused.', 'The scanner password is still the one that was guessed.'),
    task('The scanners can still sign in', (s) => s.accounts.scanner.enabled, 'The morning shift scanned as usual.', 'The scanner account is disabled, so the bay cannot scan.'),
    task('The address it called is blocked', (s) => s.firewall.blocked.includes(relay), 'Nothing left for the relay.', `Traffic to ${relay} is still allowed.`),
    task('The loading bay still works', (s) => ['printer', 'scanners', 'office'].every((id) => reaches(s, id, 'stock')), 'Labels printed and pallets scanned.', 'Something in the bay can no longer reach the stock server.'),
    task('The switch keeps its settings', (s) => !unsaved(s), 'The changes survived the power cut at 4 AM.', 'A power cut at 4 AM undid the unsaved switch changes.'),
    ...ruleTasks('192.168.10.150', [addressOf(bay(), 'box')]),
  ],
  night: (s) => attempt(s, '192.168.10.150', 'scanner'),
  consoles: { fw: 'fw', dc: 'dc', rds: 'stock', sw: 'sw' },
  signals: [['failed', 'failed sign-ins'], ['signin', 'successful sign-ins'], ['connection', 'connections to the server']],
  live: (s) => [
    [linked(s, 'box') ? 'Unknown device on the network' : 'No unknown device', !linked(s, 'box')],
    [session(s, 'stock') ? 'Session scanner from .100: ACTIVE' : 'No strange session', !session(s, 'stock')],
    [s.devices.stock.processes!.length && !s.firewall.blocked.includes(relay) ? 'Stock server is calling out' : 'No calls out', !s.devices.stock.processes!.length || s.firewall.blocked.includes(relay)],
    [`Spare ports open: ${spareOpen(s).join(', ') || 'none'}`, !spareOpen(s).length],
  ],
}

export const incidents = { beacon, bay: box }
export type IncidentKey = keyof typeof incidents
