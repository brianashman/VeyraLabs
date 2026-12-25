/**
 * The incidents the security room can be set to. The tools never change; an incident is only a starting site, what has
 * to be true of it afterwards, and what the night does. See docs/site-model.md.
 */
import { mayEnter, swipe, type Premises } from '../site/physical'
import { alerts, addressOf, byId, canReturn, emptySite, fromOutside, linked, reaches, record, unsaved, type Site, type SiteEvent } from '../site/model'
import type { Scenario, Task } from '../site/scenario'
import { warehouse } from '../site/warehouse'
import type { Console } from './sim'

export const attacker = '198.51.100.226', sprayer = '198.51.100.189', home = '192.0.2.61', nextAttacker = '203.0.113.77', relay = '203.0.113.50'

export type Incident = Scenario & {
  /** What the intruder did, as ATT&CK ids, named in the report. */
  techniques: string[]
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
      (s) => s.rules.length ? 'Your rule raised no alert when a new address tried to get in.' : 'No rule was saved, so nobody was told.'),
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
  techniques: ['T1133', 'T1078.002', 'T1543.003'],
  title: 'The server that calls out',
  brief: 'A review of the DNS records shows the remote desktop server asking for a name nobody recognizes. Find out how someone got in, then shut them out without stopping people working.',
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
    task('The service cannot come back', (s) => !canReturn(s.devices[rds].services!.WinHealthSvc), 'No service came back after the restart.', 'The server restarted at 3 AM and the service was there again.'),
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
      [`WinHealthSvc: ${d.services!.WinHealthSvc.state}`, !canReturn(d.services!.WinHealthSvc)],
      [d.processes!.length ? 'winhealth.exe is calling out' : 'No calls out', !d.processes!.length],
      [`Port 3389: ${f === 'any' ? 'open to anyone' : f === 'off' ? 'closed' : `only ${f.join(', ')}`}`, f !== 'any'],
    ]
  },
}

// ---- The box in the loading bay: it starts in the warehouse ----

const boxPort = 5
export const lostBadge = 'B-014'

/** Who may go where, what the two cameras watch, and what really happened on the floor on Monday evening. */
function premises(): Premises {
  const at = (hour: number, minute = 0) => Date.UTC(2026, 2, 9, hour, minute)
  const moved = (hour: number, minute: number, area: string, who: string, does: string, x: number, y: number) => ({ time: at(hour, minute), area, who, does, at: [x, y] as [number, number] })
  return {
    doors: {
      closet: { name: 'Network closet', allow: ['network'] },
      bay: { name: 'Loading bay door', allow: ['staff'] },
      rack: { name: 'Security rack room', allow: ['security'] },
    },
    badges: {
      'B-001': { holder: 'you', roles: ['security', 'network'], active: true },
      [lostBadge]: { holder: 'jo.park', roles: ['staff', 'network'], active: true },
      'B-021': { holder: 'mo', roles: ['staff'], active: true },
      'B-022': { holder: 'sam.okafor', roles: ['staff'], active: true },
    },
    cameras: {
      camera: { name: 'Bay camera', area: 'bay', outages: [] },
      // The closet camera restarts for its own updates every evening, which is why it saw nothing.
      doorcam: { name: 'Closet door camera', area: 'closet-door', outages: [6, 7, 8, 9].map((day) => ({ from: Date.UTC(2026, 2, day, 19, 0), to: Date.UTC(2026, 2, day, 19, 15) })) },
    },
    movements: [
      moved(8, 1, 'bay', 'Mo, orange work vest', 'starts scanning pallets', 30, 62),
      moved(14, 30, 'closet-door', 'Jo, blue fleece and work vest', 'checks the closet, leaves', 52, 40),
      moved(16, 2, 'bay', 'Jo, blue fleece and work vest', 'goes home by the front', 86, 70),
      moved(17, 5, 'bay', 'Mo, orange work vest', 'goes home by the front', 86, 68),
      moved(19, 2, 'bay', 'Grey hooded jacket, no vest', 'comes in by the bay door with a small box', 10, 78),
      moved(19, 4, 'bay', 'Grey hooded jacket, no vest', 'walks to the network closet corridor', 66, 30),
      moved(19, 5, 'closet-door', 'Grey hooded jacket, no vest', 'holds a badge to the closet reader', 48, 45),
      moved(19, 16, 'bay', 'Grey hooded jacket, no vest', 'comes back from the corridor and crouches behind the cartons by the east wall', 64, 32),
      moved(19, 18, 'bay', 'Grey hooded jacket, no vest', 'leaves by the bay door without the box', 8, 80),
    ],
    player: 'B-001',
  }
}

function bay(): Site {
  const base = warehouse()
  const running = { ...base.switch!.running, ports: base.switch!.running.ports.map((p, i) => i === 4 || i === 5 ? { vlan: 10, mode: 'access' as const, up: true, secure: false } : i === 7 ? { vlan: 30, mode: 'access' as const, up: true, secure: false } : p) }
  let site: Site = {
    ...base,
    switch: { ...base.switch!, running, startup: structuredClone(running) },
    devices: {
      ...base.devices,
      stock: { ...base.devices.server, id: 'stock', sessions: [{ id: 2, user: 'scanner' }], processes: ['relay'], files: ['C:\\Shares\\Stock\\relay.ps1'] },
      doorcam: { ...base.devices.camera, id: 'doorcam', name: 'closet door camera', mac: '001a.4b30.0008' },
      box: { id: 'box', name: 'unknown device', kind: 'pc', mac: 'b827.eb9f.4c21', address: { dhcp: true } },
    },
    cables: { ...base.cables, stock: 1, box: boxPort, doorcam: 8 },
    premises: premises(),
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
  const read = (day: number, hour: number, minute: number, door: string, badge: string) => { site = swipe(site, door, badge, at(day, hour, minute)).site }
  read(9, 7, 58, 'bay', 'B-021')
  read(9, 9, 10, 'closet', 'B-022')
  read(9, 14, 30, 'closet', lostBadge)
  read(9, 19, 1, 'bay', lostBadge)
  read(9, 19, 5, 'closet', lostBadge)
  for (const day of [8, 9]) {
    log(at(day, 19, 0), { computer: 'sw-bay', kind: 'link-down', fields: { port: '8' } })
    log(at(day, 19, 0), { computer: 'doorcam', kind: 'camera-offline', fields: { reason: 'scheduled firmware update' } })
    log(at(day, 19, 15), { computer: 'sw-bay', kind: 'link-up', fields: { port: '8' } })
    log(at(day, 19, 15), { computer: 'doorcam', kind: 'camera-online' })
  }
  log(at(9, 19, 17), { computer: 'sw-bay', kind: 'link-up', fields: { port: String(boxPort), mac: 'b827.eb9f.4c21' } })
  log(at(9, 19, 13), { computer: 'firewall', kind: 'dhcp-lease', source: box, fields: { mac: 'b827.eb9f.4c21', name: '(none)' } })
  for (const [i, port] of [22, 80, 135, 445, 3389].entries()) log(at(9, 19, 20) + i * 1000, { computer: 'stock', kind: 'connection', source: box, fields: { port: String(port) } })
  for (let i = 0; i < 14; i++) log(at(9, 19, 25) + i * 40_000, { computer: 'stock', kind: 'failed', source: box, user: 'scanner' })
  log(at(9, 19, 35), { computer: 'stock', kind: 'signin', source: box, user: 'scanner' })
  log(at(9, 19, 37), { computer: 'stock', kind: 'file-created', user: 'scanner', fields: { path: 'C:\\Shares\\Stock\\relay.ps1' } })
  for (let i = 0; i < 6; i++) log(at(9, 20, i * 10), { computer: 'stock', kind: 'outbound', source: addressOf(site, 'stock'), fields: { name: 'sync.parcel-relay.example', to: relay } })
  return { ...site, events: [...site.events].sort((a, b) => a.time - b.time) }
}

const spareOpen = (s: Site) => s.switch!.running.ports.flatMap((p, i) =>
  p.up && !p.secure && !Object.entries(s.cables).some(([id, n]) => n === i + 1 && id !== 'box') ? [i + 1] : [])

const box: Incident = {
  id: 'secops-bay-box',
  techniques: ['T1200', 'T1046', 'T1110.001', 'T1078'],
  title: 'The box in the loading bay',
  brief: 'The warehouse firm next door has asked for help. Jo, their shift lead, cannot find their badge. Their stock server has started talking to a name on the internet, and the cleaner saw a small box with a blinking light. Work out what happened from the doors, the cameras and the network, shut it out, and keep the bay working.',
  site: bay,
  tasks: [
    task('The lost badge opens nothing', (s) => !s.premises!.badges[lostBadge].active, 'The lost badge was refused at the bay door.', 'The lost badge still opens the bay door and the network closet.'),
    task('Jo can still get to work', (s) => Object.keys(s.premises!.badges).some((b) => b !== lostBadge && s.premises!.badges[b].holder === 'jo.park' && mayEnter(s, b, 'bay') && mayEnter(s, b, 'closet')),
      'Jo badged in at 06:55 with the new card.', 'Jo is still without a working badge of their own that opens what they need.'),
    task('Nobody else lost access', (s) => mayEnter(s, 'B-021', 'bay') && mayEnter(s, 'B-022', 'bay') && mayEnter(s, 'B-001', 'rack'), 'Everyone else came and went as usual.', 'Somebody who had done nothing was locked out.'),
    task('The cameras still record', (s) => linked(s, 'camera') && linked(s, 'doorcam'), 'Both cameras recorded all night.', (s) => `${linked(s, 'camera') ? 'The closet door camera' : 'The bay camera'} is off the network.`),
    task('The box is off the network', (s) => !linked(s, 'box'), 'The box has no link.', 'The box is still on the stock network.'),
    task('No spare port is left open', (s) => spareOpen(s).length === 0, 'Every empty port is shut or secured.', (s) => `Port ${spareOpen(s).join(' and ')} would take a second box.`),
    task('Its session on the server is over', (s) => !session(s, 'stock'), 'Nobody was left signed in.', 'The session as scanner stayed open.'),
    task('Its script is stopped and removed', (s) => !s.devices.stock.processes!.length && !s.devices.stock.files!.length, 'Nothing ran overnight.', 'relay.ps1 is still there.'),
    task('The guessed password no longer works', (s) => s.accounts.scanner.passwordReset, 'The old password was refused.', 'The scanner password is still the one that was guessed.'),
    task('The scanners can still sign in', (s) => s.accounts.scanner.enabled, 'The morning shift scanned as usual.', 'The scanner account is disabled, so the bay cannot scan.'),
    task('The address it called is blocked', (s) => s.firewall.blocked.includes(relay), 'Nothing left for the relay.', `Traffic to ${relay} is still allowed.`),
    task('The loading bay still works', (s) => ['printer', 'scanners', 'office'].every((id) => reaches(s, id, 'stock')), 'Labels printed and pallets scanned.',
      (s) => `${['printer', 'scanners', 'office'].filter((id) => !reaches(s, id, 'stock')).map((id) => s.devices[id].name).join(' and ')} can no longer reach the stock server.`),
    task('The switch keeps its settings', (s) => !unsaved(s), 'The changes survived the power cut at 4 AM.', 'A power cut at 4 AM undid the unsaved switch changes.'),
    ...ruleTasks('192.168.10.150', [addressOf(bay(), 'box')]),
  ],
  // At 2 AM somebody tries the badge again, and then the same guessing is tried from a new address.
  night: (s) => attempt(swipe(s, 'bay', lostBadge, s.clock + 1_800_000).site, '192.168.10.150', 'scanner'),
  consoles: { fw: 'fw', dc: 'dc', rds: 'stock', sw: 'sw', badges: 'access' },
  signals: [['failed', 'failed sign-ins'], ['signin', 'successful sign-ins'], ['connection', 'connections to the server']],
  live: (s) => [
    [s.premises!.badges[lostBadge].active ? `Lost badge ${lostBadge}: STILL ACTIVE` : `Lost badge ${lostBadge}: revoked`, !s.premises!.badges[lostBadge].active],
    [linked(s, 'box') ? 'Unknown device on the network' : 'No unknown device', !linked(s, 'box')],
    [session(s, 'stock') ? 'Session scanner from .100: ACTIVE' : 'No strange session', !session(s, 'stock')],
    [s.devices.stock.processes!.length && !s.firewall.blocked.includes(relay) ? 'Stock server is calling out' : 'No calls out', !s.devices.stock.processes!.length || s.firewall.blocked.includes(relay)],
    [`Spare ports open: ${spareOpen(s).join(', ') || 'none'}`, !spareOpen(s).length],
  ],
}

/** What to do about each thing that would still go wrong tonight. Anything not listed says what is wrong instead. */
const bayNext: Record<string, string> = {
  'The lost badge opens nothing': 'Turn off Jo’s lost badge at the badge console, on the desks.',
  'Jo can still get to work': 'Give Jo a new badge for the loading bay and the network closet, at the badge console.',
  'The box is off the network': 'Get the unknown box off the network. Shut its port at the switch console, or find the box in the loading bay.',
  'No spare port is left open': 'Shut the empty ports at the switch console so nobody can plug in another box.',
  'Its session on the server is over': 'Sign the intruder out of the stock server.',
  'Its script is stopped and removed': 'Stop the script on the stock server and delete it.',
  'The guessed password no longer works': 'Change the scanner password at the domain controller.',
  'The address it called is blocked': 'Block the address the stock server keeps calling, at the firewall. The log shows it.',
  'The switch keeps its settings': 'Save the switch settings, so a power cut does not undo them.',
}

/** For somebody who is stuck: where to look, what to look for, then what to type. */
export const bayHints = [
  'Where to look: the analyst console. Follow Monday evening from 19:00 in the log, then watch the bay camera for the same minutes. Note the badge, the switch port and the address that turn up.',
  'Start with the badge. At the badge console type: show badges   then: revoke <badge>   then give Jo a new one with the same roles: issue jo.park staff,network',
  'Next, the box. At the switch console type: show ports   and: show mac   Shut the box’s port and every empty port with: shutdown <port>   Then type: write memory',
  'Then the stock server. Type: quser   and: logoff <id>   to end the stranger’s session. Stop-Process -Name relay   comes before   Remove-Item relay.ps1   because a running script cannot be deleted.',
  'Last, keep them out. At the domain controller type: Set-ADAccountPassword scanner -Reset   At the firewall type: block <address>   with the address the stock server keeps calling.',
  'For the rule, count what the box did and staff did not: many failed sign-ins from one address in a short time. Staff mistype now and then, so set the number above what they reach.',
]

/** The next step in the loading bay, from what would still go wrong if the night passed now. */
export function bayStep(site: Site) {
  for (const { name, check } of box.tasks) {
    // The rule is only tried against tonight's attempt, so until then writing one is enough.
    if (name.startsWith('Your rule')) {
      if (!site.rules.length) return 'Write a rule that would have told you, at the detection rule desk.'
      const caught = addressOf(bay(), 'box')
      if (!site.rules.some((r) => alerts(r, site.events).includes(caught))) return 'Your rule raises no alert for what the box did. Change it at the detection rule desk and save it again.'
      continue
    }
    const result = check(site)
    if (!result.ok) return name === 'No spare port is left open' ? `${bayNext[name]} ${result.detail}` : bayNext[name] ?? result.detail
  }
  return 'Everything you can check is done. Press Let the night pass.'
}

export const incidents = { beacon, bay: box }
export type IncidentKey = keyof typeof incidents
