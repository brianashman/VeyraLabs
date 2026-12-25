/**
 * "The server that calls out", as a world. Somebody is already in, quietly. Half measures tell them they have been seen,
 * and then they dig in and start taking things. The firm has three old weak spots in every game: a port opened for a few
 * days and never closed, a password that was once sent by email, and the old contractor's account. The seed picks which
 * one was used, the address, the timing and one surprise. Papers show the weak spots; only the logs show which.
 */
import { canReturn, addAccount, byId, emptySite, fromOutside, record, setDevice, type Account, type Device, type Gear, type Site, type SiteEvent } from '../site/model'
import { beaconCalls } from './beaconCalls'
import { calls, endings, papers, statements as texts, talk, type Phase, type Talking, type Way } from './callsOutText'
import { people } from './dialogue'
import type { Said } from './callsOutText'
import { begin, chain, failed, roll, run, step, type Book, type Change, type Entry, type Harm, type Rule, type World } from './engine'
import { arrange, converse, reply, isCall, onTheLine, ringing, trustIn } from './people'

export const server = 'rds'
export const domain = 'updates.winhealth-status.example'
export const home = '192.0.2.61'
const outsiders = ['203.0.113.77', '198.51.100.226', '198.51.100.189', '203.0.113.50']
/** What the seed hides until the middle: an account that looks like somebody's here, or a backup that is already bad. */
export const surprise = (seed: number) => roll(seed, 'surprise', 0) < 0.5 ? 'account' as const : 'backup' as const
export const shadow = 'j.morgan-adm'
export const ways: Way[] = ['forward', 'mailed_password', 'contractor_account']
export const way = (seed: number) => ways[Math.floor(roll(seed, 'way', 0) * ways.length)]
/** The account each way in used. */
export const used: Record<Way, string> = { forward: 'it.admin', mailed_password: 'temp.clerk', contractor_account: 'support_apex' }
const task = 'WinHealthUpdate'
const where = (seed: number, n = 0) => outsiders[Math.floor(roll(seed, 'from', n) * outsiders.length)]

const HOUR = 3_600_000, saturday = Date.UTC(2026, 2, 7, 9, 0), now = Date.UTC(2026, 2, 9, 14, 0)
/** When the player arrives: everything before this is in the log for them to find. */
export const arrived = now

function site(seed: number): Site {
  const device = (d: Omit<Device, 'mac' | 'address'> & { ip: string }): Device => ({ ...d, mac: '00:00:00:00:00:00', address: { ip: d.ip, mask: '255.255.255.0', gateway: '10.20.1.1' } })
  const account = (name: string, groups: string[]): Account => ({ name, enabled: true, passwordReset: false, groups })
  const gear: Gear = { lead: 'in', imager: 'shelf', drives: { friday: 'shelf', sunday: 'shelf' }, infected: surprise(seed) === 'backup' ? ['sunday'] : [], tested: [] }
  const from = where(seed), how = way(seed), thief = used[how]
  let made: Site = {
    ...emptySite(),
    devices: byId([
      device({
        id: server, name: 'STO-RDS01', kind: 'server', ip: '10.20.1.15', sessions: [], processes: ['winhealth'],
        services: { WinHealthSvc: { state: 'running', start: 'auto' } }, files: ['C:\\ProgramData\\winhealth\\winhealth.exe'], tasks: [],
      }),
    ]),
    firewall: { forwards: [{ port: 3389, device: server, from: 'any' }], blocked: [], between: [] },
    accounts: Object.fromEntries([account('it.admin', ['Domain Admins']), account('support_apex', ['Remote Desktop Users', 'Administrators']), account('temp.clerk', ['Remote Desktop Users']), account('ibrahim.lindqvist', ['Remote Desktop Users']), account('j.morgan', ['Staff']), account('elena.vance', ['Staff'])].map((a) => [a.name, a])),
    gear,
  }
  // The week so far, as the log has it. The old weak spots show in it whether or not they were used.
  const past: SiteEvent[] = []
  const add = (time: number, computer: string, kind: string, source?: string, user?: string, fields?: Record<string, string>) => past.push({ time, computer, kind, source, user, fields })
  add(Date.UTC(2026, 0, 29, 19, 40), 'mail', 'mail-sent', undefined, 'temp.clerk', { to: 'mail-drop.example', subject: 'Login for tomorrow' })
  add(Date.UTC(2026, 1, 3, 15, 10), server, 'signin', '192.0.2.50', 'support_apex', { logon: 'remote desktop' })
  add(Date.UTC(2026, 2, 3, 20, 15), 'firewall', 'forward', undefined, undefined, { port: '3389', from: 'any' })
  for (let day = 2; day <= 6; day++) {
    for (const [i, [ip, user]] of [['10.20.10.21', 'elena.vance'], ['10.20.10.34', 'j.morgan'], ['10.20.10.100', 'it.admin'], [home, 'ibrahim.lindqvist']].entries()) add(Date.UTC(2026, 2, day, 14, 5 + i * 7), user === 'ibrahim.lindqvist' ? server : 'STO-DC01', 'signin', ip, user)
    add(Date.UTC(2026, 2, day, 19, 40), server, 'blocked', outsiders[(day + 1) % 4], ['administrator', 'support_apex', 'temp.clerk', 'it.admin', 'scanner'][day - 2])
  }
  // A guessed password takes many tries; a password somebody already has works at once.
  const tries = how === 'forward' ? Array(14).fill(thief) : how === 'contractor_account' ? ['administrator', thief] : []
  for (const [i, user] of tries.entries()) add(saturday - 2 * HOUR + i * 40_000, server, 'failed', from, user)
  add(saturday + 120_000, server, 'signin', from, thief, { logon: 'remote desktop' })
  add(saturday + 200_000, server, 'service-install', undefined, thief, { name: 'WinHealthSvc', path: 'C:\\ProgramData\\winhealth\\winhealth.exe' })
  add(saturday + 240_000, server, 'dns', undefined, undefined, { name: domain })
  add(saturday + 600_000, server, 'logoff', from, thief)
  for (let i = 1; i < 6; i++) add(saturday + i * 9 * HOUR + 240_000, server, 'dns', undefined, undefined, { name: domain })
  past.sort((a, b) => a.time - b.time)
  made = { ...made, events: past, clock: now }
  return made
}

/** What the intruder did, as ATT&CK ids. The way in depends on the seed, and the rest on how far they got. */
export const techniques = (w: World) => [
  'T1133', ...way(w.seed) === 'forward' ? ['T1110.001'] : [], way(w.seed) === 'forward' ? 'T1078.002' : 'T1078', 'T1543.003',
  ...w.site.events.some((e) => e.kind === 'task-created') ? ['T1053.005'] : [], ...w.site.accounts[shadow] ? ['T1136'] : [],
]

const rds = (s: Site) => s.devices[server]
const running = (s: Site) => (rds(s).processes ?? []).includes('winhealth')
/** Whether something of theirs would start again: the service, unless deleted or stopped and disabled, or the task. */
const present = (s: Site) => { const service = rds(s).services?.WinHealthSvc; return (service !== undefined && canReturn(service)) || (rds(s).tasks ?? []).includes(task) }
const usable = (s: Site, name: string) => !!s.accounts[name]?.enabled && !s.accounts[name].passwordReset
const extra = (s: Site) => usable(s, shadow)
const forward = (s: Site) => s.firewall.forwards[0].from
/** The account they came in with, or one they made, through the port while it is still open. */
const wayIn = (w: World, source = theirs(w)) => !!fromOutside(w.site, source, 3389) && (usable(w.site, used[way(w.seed)]) || extra(w.site))
const intruder = (s: Site) => (rds(s).sessions ?? []).some((x) => x.source && x.source !== home)
export const homeWorks = (s: Site) => !!fromOutside(s, home, 3389) && s.accounts['ibrahim.lindqvist'].enabled && !rds(s).isolated && s.gear?.lead === 'in'
const theirs = (w: World) => where(w.seed, w.tally.moved ?? 0)
const clean = (s: Site) => !running(s) && !present(s)
const closed = (w: World) => forward(w.site) !== 'any' && !usable(w.site, used[way(w.seed)]) && !extra(w.site)
export const phase = (w: World): Phase => w.holds.contained && w.tally.looked ? 'after' : w.tally.copied ? 'racing' : w.tally.noticed ? 'noticed' : 'quiet'

const person = (who: string) => people[who].name
const triggers: Record<string, string[]> = {
  workStopped: ['cutOff', '!noticed'], serverIsolated: ['cutOff', 'noticed'], accountDisabled: ['disabled'], passwordChanged: ['reset'],
  strangeSignIn: ['inside'], filesMissing: ['copied'], playerAccusedMarcus: ['blamed'], playerDefendedMarcus: ['stoodBy'], promiseDue: ['promised'], allClear: ['contained', 'looked'],
}
const rings: [string, string[], [number, number]][] = [
  ['b_start', [], [4, 6]],
  ['b_ibrahim', [], [150, 210]],
  ['b_kept', ['keptElena'], [8, 14]],
  ['b_broke', ['brokeElena'], [4, 8]],
  ['b_blame', ['looked'], [260, 360]],
  // One after another, so two do not ring at once.
  ...calls.map((c): [string, string[], [number, number]] => {
    const nth = calls.filter((x) => x.trigger === c.trigger).indexOf(c), wait = (c.trigger === 'promiseDue' ? 300 : 12) + nth * 45
    return [c.id, triggers[c.trigger], [wait, wait + 10]]
  }),
]
const callRules: Rule[] = rings.map(([id, when, after]) => ({ id, when, after, times: 1, then: id }))
const callEffects = Object.fromEntries(beaconCalls.map((c) => [c.id, (): Change => ({ kind: 'people', from: person(c.who), text: c.text, tally: c.id === 'b_kept' ? { 'knows:f_elena_temp_exception': 1 } : c.id === 'b_broke' ? { atDoor: 1 } : undefined })]))

const startProgram = (s: Site) => record(setDevice(s, server, { processes: [...new Set([...(rds(s).processes ?? []), 'winhealth'])] }), { computer: server, kind: 'process', fields: { name: 'winhealth.exe' } })

export const book: Book = {
  facts: {
    running: (w) => running(w.site) && !rds(w.site).isolated,
    present: (w) => present(w.site),
    dormant: (w) => present(w.site) && !running(w.site) && !rds(w.site).isolated,
    reach: (w) => wayIn(w),
    disabled: (w) => Object.values(w.site.accounts).some((a) => !a.enabled),
    reset: (w) => Object.values(w.site.accounts).some((a) => a.passwordReset),
    promised: (w) => !!w.tally.promised,
    keptElena: (w) => w.tally.pElena === 2,
    brokeElena: (w) => w.tally.pElena === 3,
    blocked: (w) => w.site.firewall.blocked.includes(theirs(w)),
    inside: (w) => intruder(w.site),
    everyone: (w) => forward(w.site) === 'any' && !rds(w.site).isolated,
    cutOff: (w) => !!rds(w.site).isolated,
    looked: (w) => !!w.tally.looked,
    stoodBy: (w) => w.tally.blame === 1 || w.tally.blame === 3,
    blamed: (w) => w.tally.blame === 2,
    noticed: (w) => !!w.tally.noticed,
    // Something has been done to them while something of theirs can still act.
    stirred: (w) => {
      const s = w.site
      const done = !usable(s, used[way(w.seed)]) || forward(s) !== 'any' || !running(s) || s.firewall.blocked.length > 0 || !present(s)
      return done && !rds(s).isolated && (running(s) || present(s) || wayIn(w))
    },
    copied: (w) => (w.tally.copied ?? 0) > 0,
    copying: (w) => (w.tally.copied ?? 0) >= 56,
    hasFoothold: (w) => !rds(w.site).isolated && (running(w.site) || intruder(w.site)),
    contained: (w) => clean(w.site) && closed(w) && !intruder(w.site),
    imaging: (w) => w.site.gear?.imager === 'server',
  },
  effects: {
    ...callEffects,
    call: (w) => ({ site: record(w.site, { computer: server, kind: 'dns', fields: { name: domain } }) }),
    office: (w) => {
      const [source, user] = [['10.20.10.21', 'elena.vance'], ['10.20.10.34', 'j.morgan'], ['10.20.10.57', 'marcus.thorne']][Math.floor(roll(w.seed, 'office', w.tally.office ?? 0) * 3)]
      return { site: record(w.site, { computer: 'STO-DC01', kind: 'signin', source, user }), tally: { office: (w.tally.office ?? 0) + 1 } }
    },
    stirred: (w) => ({ tally: { noticed: 1 }, kind: 'them', sign: true, text: 'The intruder has noticed you. The program on the server sent out a longer message than usual.', site: record(w.site, { computer: server, kind: 'outbound', fields: { name: domain, bytes: '48 KB', note: 'longer than usual' } }) }),
    impatient: (w) => ({ tally: { noticed: 1 }, sign: true, text: 'The program has started listing the client folders.', site: record(w.site, { computer: server, kind: 'folder-list', fields: { path: 'D:\\Clients' } }) }),
    // They make a second way back.
    dig: (w) => {
      let next = setDevice(w.site, server, { tasks: [task] })
      next = record(next, { computer: server, kind: 'task-created', fields: { name: task, runs: 'winhealth.exe every 10 minutes' } })
      if (surprise(w.seed) === 'account') next = addAccount(next, { name: shadow, enabled: true, passwordReset: false, groups: ['Remote Desktop Users', 'Administrators'] })
      return { site: next, sign: true, text: surprise(w.seed) === 'account' ? `A new account has appeared: ${shadow}. It does not belong to J. Morgan at the front desk.` : 'A scheduled task has appeared on the server.' }
    },
    restart: (w) => ({ site: startProgram(w.site), sign: true, text: 'The program you stopped is running again.' }),
    signBack: (w) => {
      const source = theirs(w), user = extra(w.site) ? shadow : used[way(w.seed)]
      const next = setDevice(w.site, server, { sessions: [{ id: 3, user, source }] })
      return { site: record(next, { computer: server, kind: 'signin', source, user, fields: { logon: 'remote desktop' } }), harm: 'incident', text: `${source} signed in as ${user}. The intruder is back on the server.` }
    },
    moveOn: (w) => ({ tally: { moved: (w.tally.moved ?? 0) + 1 }, text: 'You blocked one address. The intruder is trying again from a different one.', sign: true, site: record(w.site, { computer: server, kind: 'blocked', source: where(w.seed, (w.tally.moved ?? 0) + 1) }) }),
    copy: (w) => {
      const copied = (w.tally.copied ?? 0) + 14
      const next = record(w.site, { computer: server, kind: 'outbound', source: theirs(w), fields: { name: domain, bytes: '2 GB' } })
      return copied >= 100
        ? { tally: { copied: 100 }, site: next, harm: 'failed', text: 'Every client folder has been copied out.' }
        : { tally: { copied }, site: next, harm: 'incident', text: `Client files are being sent out: ${copied}% of the folders so far.` }
    },
    wipe: (w) => ({ site: record({ ...w.site, events: rds(w.site).logsSaved ? w.site.events : w.site.events.filter((e) => e.computer !== server) }, { computer: server, kind: 'log-cleared' }), sign: true, text: 'The security log on STO-RDS01 was cleared.' }),
    imaged: (w) => ({ site: record({ ...w.site, gear: { ...w.site.gear!, imager: 'copied' } }, { computer: server, kind: 'disk-imaged' }), kind: 'site', text: 'The copy of the server’s disk is finished. Take it to the evidence locker.' }),
    safe: () => ({ kind: 'site', text: 'The intruder is shut out: their program cannot run, and they cannot sign in. Now restore the server from a backup you have checked.' }),
  },
  rules: [
    ...callRules,
    { id: 'call', when: ['running'], after: [110, 170], again: true, then: 'call' },
    { id: 'office', when: [], after: [25, 55], again: true, then: 'office' },
    { id: 'stirred', when: ['stirred', '!noticed'], after: [20, 35], then: 'stirred' },
    { id: 'impatient', when: ['running', '!noticed'], after: [960, 1140], then: 'impatient' },
    { id: 'dig', when: ['noticed', 'hasFoothold'], after: [25, 45], times: 1, then: 'dig' },
    { id: 'restart', when: ['noticed', 'dormant'], after: [50, 80], again: true, then: 'restart' },
    { id: 'signBack', when: ['noticed', 'reach', '!inside'], after: [60, 90], again: true, then: 'signBack' },
    { id: 'moveOn', when: ['noticed', 'blocked', 'everyone'], after: [20, 35], again: true, then: 'moveOn' },
    { id: 'copy', when: ['noticed', 'hasFoothold'], after: [55, 75], again: true, then: 'copy' },
    { id: 'wipe', when: ['copying', 'hasFoothold'], after: [15, 30], then: 'wipe' },
    { id: 'imaged', when: ['imaging'], after: [45, 60], again: true, then: 'imaged' },
    { id: 'safe', when: ['contained', 'looked'], after: [4, 8], then: 'safe' },
  ],
}

export const start = (seed: number) => begin(site(seed), seed, book, 'The DNS watch shows STO-RDS01 asking for a name nobody knows.')
export const tick = (w: World, onScreen = false) => ringOut(arrange(promises(step(w, book, onScreen)), callRules))

const note = (w: World, from: string, text: string): World => ({ ...w, record: [...w.record, { id: w.record.length + 1, at: w.at, kind: 'people', from, text, cause: [] }] })
const moved = (w: World, who: string, by: number) => Math.max(0, Math.min(100, trustIn(w, who) + by))

/** A promise to give warning is kept or broken the moment the server is cut off. */
export function promises(w: World): World {
  if (w.tally.pElena !== 1 || !rds(w.site).isolated) return w
  const kept = !!w.tally.warned
  return { ...w, tally: { ...w.tally, pElena: kept ? 2 : 3, 'trust:elena': moved(w, 'elena', kept ? 15 : -20) } }
}

/** Ringing Elena before cutting the server off, or Ibrahim once it is safe. */
export function ring(w: World, who: 'elena' | 'ibrahim'): World {
  if (who === 'elena') return note({ ...w, tally: { ...w.tally, warned: 1 } }, person('elena'), 'Thank you for the warning. Give me two minutes, and everyone will have saved their work.')
  const safe = goals(w).slice(0, 3).every((g) => g.ok) && homeWorks(w.site)
  if (!safe) return note({ ...w, tally: { ...w.tally, 'trust:ibrahim': moved(w, 'ibrahim', -8) } }, person('ibrahim'), 'I tried, and it is not ready yet. Please ring me when it is really safe to work.')
  const kept = w.tally.pIbrahim === 1
  return note({ ...w, tally: { ...w.tally, pIbrahim: 2, 'trust:ibrahim': moved(w, 'ibrahim', kept ? 15 : 5) } }, person('ibrahim'), 'Signed in from home, and it is just me. Thank you for ringing.')
}

/** What happens when a call is left ringing: the thing the person does instead. */
export function ringOut(w: World): World {
  let next = w
  // The call that rings is given a minute. A message somebody acts on is given four before they do.
  const rung = onTheLine(w).slice(0, 1).filter(({ call }) => w.at - (w.tally[`rang:${call.id}`] ?? w.at) >= 60)
  const waited = ringing(w).filter(({ call, since }) => !isCall(call) && ['call_03', 'call_06', 'call_17'].includes(call.id) && w.at - since >= 240)
  for (const { call } of [...rung, ...waited].slice(0, 1)) {
    const extra = calls.find((c) => c.id === call.id)
    next = { ...next, tally: { ...next.tally, [`answered:${call.id}`]: 1, [`missed:${call.id}`]: 1, ...(rung.length ? { quietUntil: w.at + 180 } : {}), [`trust:${call.who}`]: moved(next, call.who, -5) } }
    next = note(next, person(call.who), extra ? extra.ifIgnored : 'I could not reach you. I will remember that.')
    // Some of what they do instead changes the job.
    if (call.id === 'call_01' || call.id === 'call_03') next = { ...next, tally: { ...next.tally, atDoor: 1 } }
    if (call.id === 'call_06') next = { ...next, site: setDevice(next.site, server, { logsSaved: next.site.clock }) }
    if (call.id === 'call_17') next = { ...next, tally: { ...next.tally, 'trust:marcus': moved(next, 'marcus', -10) } }
  }
  return next
}

/** What to do next while the server is still to be restored from a backup. */
export const restoreStep = (s: Site) => {
  const gear = s.gear!, inside = (['friday', 'sunday'] as const).find((d) => gear.drives[d] === 'server')
  if (!inside) return carrying(gear) && carrying(gear) !== 'imager' ? 'Put the backup disk in STO-RDS01’s front drive socket.' : 'Plug a backup disk from the trolley into STO-RDS01.'
  if (!gear.tested.includes(inside)) return 'On the STO-RDS01 console, type: Test-Backup'
  if (gear.infected.includes(inside)) return 'This backup already has the program in it. Take it out and try the other disk.'
  return rds(s).isolated ? 'This backup is clean. On the STO-RDS01 console, type: Restore-Backup' : 'This backup is clean. Cut STO-RDS01 off at the firewall, then type Restore-Backup on the server.'
}
export const goals = (w: World) => {
  const s = w.site, gear = s.gear!
  const goal = (name: string, ok: boolean, yes: string, no: string) => ({ name, ok, detail: ok ? yes : no })
  return [
    goal('Nobody from outside is signed in', !intruder(s), 'Only your own people.', 'Somebody is on the server now.'),
    goal('The program is gone and cannot come back', clean(s), 'Nothing the intruder installed is left.', 'Something the intruder installed is still on the server. Look at its services, processes and scheduled tasks.'),
    goal('The way in is shut', closed(w), 'The intruder has no account that works from outside.', forward(s) === 'any' ? 'Remote desktop is still open to anyone on the internet.' : extra(s) ? 'An account the intruder made still works.' : 'The account the intruder used still works.'),
    goal('The server is restored from a backup you checked', !!gear.restored && gear.tested.includes(gear.restored) && !gear.infected.includes(gear.restored), 'It came from a clean backup.', !gear.restored ? 'It has not been restored, so nobody knows what else the intruder changed on it.' : gear.infected.includes(gear.restored) ? 'The backup you used already had the program in it.' : 'You did not check the backup before you used it, so nobody can say it was clean.'),
    goal('The server is back in service', !rds(s).isolated && gear.lead === 'in', 'People can work on it.', 'It is still cut off, so nobody can work on it.'),
    goal('Ibrahim can work from home', homeWorks(s), 'Ibrahim’s home address reaches the server.', 'Ibrahim cannot reach the server from home.'),
    goal('There is evidence to show', !!rds(s).logsSaved || gear.imager === 'locker', gear.imager === 'locker' ? 'A copy of the disk is sealed in the locker.' : 'You kept the security log.', 'You have kept neither the security log nor a copy of the disk, so there is nothing to show what happened.'),
    goal('Client files stayed in the building', !w.tally.copied, 'Nothing was copied out.', `${w.tally.copied}% of the client folders were copied out.`),
  ]
}

/** Something the player can put in front of the partners: the records they pinned and the papers they read. */
export type Proof = { pins: SiteEvent[]; found: string[] }
const outsideAddress = (e: SiteEvent) => !!e.source && !e.source.startsWith('10.') && e.source !== home && e.source !== '192.0.2.50'
const signedInAs = (e: SiteEvent, user: string) => e.kind === 'signin' && e.user === user && outsideAddress(e)
type Claim = { papers: string[]; log?: (e: SiteEvent, w: World) => boolean; also?: (w: World) => boolean; needs: string }

const signin = (w: Way) => (e: SiteEvent) => signedInAs(e, used[w])
const beacon = (e: SiteEvent) => e.kind === 'dns' && e.fields?.name === domain
const rotated = (w: World) => !usable(w.site, used[way(w.seed)])
const claims: Record<string, Claim> = {
  stmt_01: { papers: ['paper_fwd_p1', 'paper_fwd_p2'], log: signin('forward'), needs: 'the form or printout that shows the opening, and the sign-in that used it' },
  stmt_02: { papers: ['paper_fwd_p1'], log: (e) => e.kind === 'forward', needs: 'the exception form, and the record of the port being opened' },
  stmt_03: { papers: ['paper_fwd_p2'], log: signin('forward'), needs: 'the router printout, and the sign-in from outside' },
  stmt_04: { papers: ['paper_any_03'], log: (e) => e.kind === 'forward' && e.fields?.from === home, needs: 'Ibrahim’s address, and the record of the port being narrowed to it' },
  stmt_05: { papers: ['paper_fwd_p1'], log: signin('forward'), needs: 'the signed exception, and the sign-in that used the opening' },
  stmt_06: { papers: ['paper_mail_p1', 'paper_mail_p2'], log: signin('mailed_password'), needs: 'the emailed password, and the sign-in with that account' },
  stmt_07: { papers: ['paper_mail_p2'], log: signin('mailed_password'), needs: 'the mail audit, and the sign-in with that account' },
  stmt_08: { papers: ['paper_mail_p1'], log: signin('mailed_password'), also: (w) => w.record.some((e) => e.rule === 'signBack'), needs: 'the email, the sign-in, and having seen them come back' },
  stmt_09: { papers: ['paper_mail_h1'], log: signin('mailed_password'), needs: 'Marcus’s reminder, and the sign-in with the mailed password' },
  stmt_10: { papers: ['paper_mail_p1'], log: signin('mailed_password'), also: rotated, needs: 'the email, the sign-in, and the password changed' },
  stmt_11: { papers: ['paper_con_p1', 'paper_con_p2'], log: signin('contractor_account'), needs: 'the offboarding list or account export, and the sign-in with that account' },
  stmt_12: { papers: ['paper_any_12', 'paper_con_p2'], log: signin('contractor_account'), needs: 'ApexNet’s own address, and the sign-in from somewhere else' },
  stmt_13: { papers: ['paper_con_p1'], log: signin('contractor_account'), needs: 'the offboarding checklist, and the sign-in with that account' },
  stmt_14: { papers: ['paper_con_p1'], log: signin('contractor_account'), also: rotated, needs: 'the checklist, the sign-in, and the account shut' },
  stmt_15: { papers: ['paper_any_07'], log: beacon, needs: 'the note of the strange name, and a call to it in the log' },
  stmt_16: { papers: ['paper_any_05'], also: (w) => w.site.gear!.tested.length > 0, needs: 'the backup log, and a backup you looked through' },
}
/** Which statements are so in this game. */
const trueIn = (w: World, id: string, claimed: Way | 'any') => {
  if (!claims[id]) return false
  // What the player did with the firewall is so however the intruder first got in.
  if (id === 'stmt_04') return homeWorks(w.site) && forward(w.site) !== 'any'
  if (claimed !== 'any' && claimed !== way(w.seed)) return false
  if (id === 'stmt_10' || id === 'stmt_14') return rotated(w)
  if (id === 'stmt_08') return w.record.some((e) => e.rule === 'signBack')
  return true
}
export const statements = texts
export function judge(w: World, chosen: string[], proof: Proof) {
  return texts.filter((s) => chosen.includes(s.id)).map((s) => {
    const claim = claims[s.id], honest = trueIn(w, s.id, s.way)
    const paper = !!claim?.papers.some((p) => proof.found.includes(p)), record = !claim?.log || proof.pins.some((e) => claim.log!(e, w))
    return { ...s, honest, right: honest && paper && record && (claim.also?.(w) ?? true), needs: claim?.needs ?? 'nothing you can find shows that', blames: s.id === 'stmt_17' || s.id === 'stmt_18' }
  })
}

/** Which of the ten endings this was. */
export function ending(w: World, said: ReturnType<typeof judge>) {
  const g = goals(w).map((x) => x.ok), [signedOut, gone, shut, rebuilt, inService, ibrahim, evidence, kept] = g
  const safe = signedOut && gone && shut, right = said.filter((s) => s.right).length
  const blamed = w.tally.blame === 2 || said.some((s) => s.blames)
  const id = (w.tally.copied ?? 0) >= 100 ? 'end_10'
    : !safe ? (!usable(w.site, used[way(w.seed)]) || forward(w.site) !== 'any' ? (w.tally.noticed ? 'end_05' : 'end_08') : right ? 'end_07' : 'end_09')
      : blamed ? 'end_03'
        : !inService || !ibrahim ? 'end_06'
          : !kept ? 'end_07'
            : !evidence || right < 2 ? 'end_04'
              : rebuilt && right === 3 && !w.tally.noticed ? 'end_01' : 'end_02'
  return endings.find((e) => e.id === id)!
}

/** What somebody says when spoken to: about this phase and this way in, as far as they trust the player. */
export function talkLine(w: World, who: string): Talking {
  const trust = trustIn(w, who), now = phase(w)
  const mine = talk.filter((l) => l.who === who && (l.way === 'any' || l.way === way(w.seed)) && trust >= l.min && trust <= l.max)
  const fit = mine.filter((l) => l.phase === now)
  const list = fit.length ? fit : mine.length ? mine : talk.filter((l) => l.who === who)
  return list[(w.tally[`met:${who}`] ?? 0) % list.length]
}

/** What came of what was promised and said. */
export function aftermath(w: World) {
  const out: string[] = []
  if (w.tally.pElena === 2) out.push('You warned Elena before cutting the server off, as you said you would. She told the partners so.')
  if (w.tally.pElena === 3) out.push('You told Elena you would warn her before cutting the server off, and you did not. She told the partners that too.')
  if (w.tally.pIbrahim === 2) out.push('You rang Ibrahim when it was safe, and Ibrahim worked from home that night.')
  if (w.tally.pIbrahim === 1) out.push('You told Ibrahim you would ring, and you did not. Ibrahim drove in through the sleet instead.')
  if (w.tally.toldMaintenance && w.tally.copied) out.push('You had J. Morgan tell callers it was only maintenance. Now the same clients have to be told that their files were copied, and J. Morgan has to take those calls.')
  return out
}

/** The weak spots this game did not use, which somebody still ought to hear about. */
export function stillWeak(w: World) {
  const how = way(w.seed), out: string[] = []
  if (how !== 'contractor_account' && usable(w.site, 'support_apex')) out.push('The contractor’s account, support_apex, is still enabled.')
  if (how !== 'mailed_password' && usable(w.site, 'temp.clerk')) out.push('The password that went out by email, for temp.clerk, was never changed.')
  if (how !== 'forward' && usable(w.site, 'it.admin')) out.push('it.admin still has its old password.')
  return out
}

/** The papers lying at each place in the office. */
export { papers }

export function report(w: World) {
  const order = { setback: 1, incident: 2, failed: 3 }
  const harms = w.record.filter((e) => e.harm)
  const worst = harms.map((e) => e.harm!).sort((a, b) => order[b] - order[a])[0] as Harm | undefined
  const harm = harms.find((e) => e.harm === worst)
  const story: Entry[] = []
  if (harm) {
    for (const e of [...w.record.filter((x) => x.sign && x.at <= harm.at && w.record.findIndex((y) => y.rule === x.rule) === x.id - 1), ...chain(w, harm.id)]) if (!story.includes(e)) story.push(e)
    story.sort((a, b) => a.id - b.id)
  }
  const tips: string[] = []
  if (w.tally.noticed) tips.push('Look first, then cut the server off in one go, by pulling its network lead or with isolate at the firewall. After that, the intruder cannot see what you do or react to it.')
  if (w.tally.copied) tips.push('Once files are being sent out, only cutting the server off stops it at once.')
  if (w.site.accounts[shadow]) tips.push(`Remove the account ${shadow}. They made it, so nobody should be able to use it.`)
  return { outcome: worst ?? 'safe', story, warned: undefined as number | undefined, advice: tips, contained: false }
}

export { failed, run }
export const finish = (w: World) => run(w, book, 600)

/** What the hands can do, as changes to the site. The room draws it; these are the rules. */
export type Thing = 'lead' | 'bay' | 'imager' | 'friday' | 'sunday' | 'locker'

export const carrying = (g: Gear): 'imager' | 'friday' | 'sunday' | undefined =>
  g.imager === 'hand' || g.imager === 'full' ? 'imager' : (['friday', 'sunday'] as const).find((d) => g.drives[d] === 'hand')
export const inBay = (g: Gear): 'imager' | 'friday' | 'sunday' | undefined =>
  g.imager === 'server' || g.imager === 'copied' ? 'imager' : (['friday', 'sunday'] as const).find((d) => g.drives[d] === 'server')

export function handle(s: Site, thing: Thing): { site?: Site; why?: string } {
  const g = s.gear!, hand = carrying(g), bay = inBay(g)
  const to = (gear: Partial<Gear>, site = s) => ({ site: { ...site, gear: { ...g, ...gear } } })
  const drive = (d: 'friday' | 'sunday', where: 'shelf' | 'hand' | 'server') => to({ drives: { ...g.drives, [d]: where } })
  const full = { why: 'Your hands are full. Put that down first.' }
  if (thing === 'lead') {
    const out = g.lead === 'in', device = rds(s)
    const off = out || !!device.held
    const next = record(setDevice(s, server, { isolated: off, sessions: off ? [] : device.sessions }), { computer: server, kind: 'cable', fields: { lead: out ? 'pulled' : 'plugged in' } })
    return to({ lead: out ? 'out' : 'in' }, next)
  }
  if (thing === 'imager') return g.imager === 'hand' ? to({ imager: 'shelf' }) : g.imager !== 'shelf' ? { why: 'The blank disk is not on the shelf.' } : hand ? full : to({ imager: 'hand' })
  if (thing === 'friday' || thing === 'sunday') return g.drives[thing] === 'hand' ? drive(thing, 'shelf') : g.drives[thing] !== 'shelf' ? { why: 'That backup is not on the shelf.' } : hand ? full : drive(thing, 'hand')
  if (thing === 'bay') {
    if (hand) {
      if (bay) return { why: 'Something is already plugged in here.' }
      if (hand === 'imager') return g.imager === 'full' ? { why: 'That disk holds your copy now. It belongs in the evidence locker.' } : to({ imager: 'server' })
      return drive(hand, 'server')
    }
    if (bay === 'imager') return g.imager === 'server' ? { why: 'Still copying. Leave it in.' } : to({ imager: 'full' })
    return bay ? drive(bay, 'hand') : { why: 'Nothing is plugged in. Bring a disk from the shelf.' }
  }
  return g.imager === 'full' ? to({ imager: 'locker' }, record(s, { computer: 'evidence', kind: 'sealed', fields: { item: 'disk copy of STO-RDS01' } })) : { why: 'You have nothing to put in here yet. A finished copy of the server’s disk belongs here.' }
}

/** A reply to a call or a question. What is said about Marcus is remembered by Marcus, and a promise is remembered. */
export function say(w: World, who: string, said: Said): World {
  let next = reply(w, who, said)
  const tally = { ...next.tally }
  // Offering to get back to somebody is a promise. Saying what you will do yourself is not.
  if (/I(\x27|\u2019| wi)ll (ring|tell|ping|warn|give you|keep you|coordinate)|keep you posted|(two|five|ten|few)( more)? minutes/i.test(said.text)) tally.promised ??= 1
  if (who === 'elena' && /warn you|hear from me before/i.test(said.text)) tally.pElena ??= 1
  if (who === 'ibrahim' && /I(\x27|\u2019| wi)ll (ring|tell|ping)/i.test(said.text)) tally.pIbrahim ??= 1
  if (said.blames === 'marcus') { tally.blame = 2; tally['trust:marcus'] = Math.max(0, trustIn(next, 'marcus') - 30) }
  return { ...next, tally }
}

export function answer(w: World, id: string, index: number): World {
  const call = beaconCalls.find((c) => c.id === id)!
  let next = converse(say(w, call.who, call.replies[index]), call.who, call.replies[index])
  next = { ...next, tally: { ...next.tally, [`answered:${id}`]: 1, [`missed:${id}`]: 0 } }
  // Clients told it was only maintenance, and a copy put back onto a server that may not be clean.
  if (id === 'call_05' && index === 0) next = { ...next, tally: { ...next.tally, toldMaintenance: 1 } }
  if (id === 'call_14' && index === 1 && present(next.site)) next = note({ ...next, tally: { ...next.tally, copied: Math.min(99, (next.tally.copied ?? 0) + 14) } }, person('ibrahim'), 'I have put my copy back on the server. Now the server is sending something out.')
  if (id === 'call_17' && index === 1) next = { ...next, tally: { ...next.tally, 'trust:marcus': 0 } }
  if (id !== 'b_blame') return next
  const trust = Math.max(0, Math.min(100, trustIn(w, 'marcus') + [10, -30, 25][index]))
  return { ...next, tally: { ...next.tally, blame: index + 1, 'trust:marcus': trust } }
}
