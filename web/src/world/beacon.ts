/**
 * "The server that calls out", as a world. Somebody is already in, quietly. Half measures tell them they have been seen,
 * and then they dig in and start taking things. Way in of this first version: the old contractor's account, through a
 * port that was opened for a few days and never closed. The seed changes the addresses, the timing and one surprise.
 */
import { addAccount, byId, emptySite, fromOutside, record, setDevice, type Account, type Device, type Gear, type Site, type SiteEvent } from '../site/model'
import { beaconCalls } from './beaconCalls'
import { people } from './dialogue'
import { begin, chain, failed, roll, run, step, type Book, type Change, type Entry, type Harm, type Rule, type World } from './engine'
import { answerCall, ignored, knows, trustIn } from './people'

export const server = 'rds'
export const domain = 'updates.winhealth-status.example'
export const home = '192.0.2.61'
const outsiders = ['203.0.113.77', '198.51.100.226', '198.51.100.189', '203.0.113.50']
/** What the seed hides until the middle: an account that looks like somebody's here, or a backup that is already bad. */
export const surprise = (seed: number) => roll(seed, 'surprise', 0) < 0.5 ? 'account' as const : 'backup' as const
export const shadow = 'j.morgan-adm'
const task = 'WinHealthUpdate'
const where = (seed: number, n = 0) => outsiders[Math.floor(roll(seed, 'from', n) * outsiders.length)]

const HOUR = 3_600_000, saturday = Date.UTC(2026, 2, 7, 9, 0), now = Date.UTC(2026, 2, 9, 14, 0)

function site(seed: number): Site {
  const device = (d: Omit<Device, 'mac' | 'address'> & { ip: string }): Device => ({ ...d, mac: '00:00:00:00:00:00', address: { ip: d.ip, mask: '255.255.255.0', gateway: '10.20.1.1' } })
  const account = (name: string, groups: string[]): Account => ({ name, enabled: true, passwordReset: false, groups })
  const gear: Gear = { lead: 'in', imager: 'shelf', drives: { friday: 'shelf', sunday: 'shelf' }, infected: surprise(seed) === 'backup' ? ['sunday'] : [], tested: [] }
  const from = where(seed)
  let made: Site = {
    ...emptySite(),
    devices: byId([
      device({
        id: server, name: 'STO-RDS01', kind: 'server', ip: '10.20.1.15', sessions: [], processes: ['winhealth'],
        services: { WinHealthSvc: { state: 'running', start: 'auto' } }, files: ['C:\\ProgramData\\winhealth\\winhealth.exe'], tasks: [],
      }),
    ]),
    firewall: { forwards: [{ port: 3389, device: server, from: 'any' }], blocked: [], between: [] },
    accounts: Object.fromEntries([account('it.admin', ['Domain Admins']), account('apex.support', ['Remote Desktop Users', 'Administrators']), account('ibrahim.lindqvist', ['Remote Desktop Users']), account('j.morgan', ['Staff']), account('elena.vance', ['Staff'])].map((a) => [a.name, a])),
    gear,
  }
  // The week so far, as the log has it.
  const past: SiteEvent[] = []
  const add = (time: number, computer: string, kind: string, source?: string, user?: string, fields?: Record<string, string>) => past.push({ time, computer, kind, source, user, fields })
  add(Date.UTC(2026, 2, 3, 20, 15), 'firewall', 'forward', undefined, undefined, { port: '3389', from: 'any' })
  for (let day = 2; day <= 6; day++) {
    for (const [i, [ip, user]] of [['10.20.10.21', 'elena.vance'], ['10.20.10.34', 'j.morgan'], ['10.20.10.100', 'it.admin'], [home, 'ibrahim.lindqvist']].entries()) add(Date.UTC(2026, 2, day, 14, 5 + i * 7), user === 'ibrahim.lindqvist' ? server : 'STO-DC01', 'signin', ip, user)
    add(Date.UTC(2026, 2, day, 19, 40), server, 'blocked', outsiders[(day + 1) % 4], 'administrator')
  }
  for (let i = 0; i < 6; i++) add(saturday - 2 * HOUR + i * 40_000, server, 'failed', from, ['administrator', 'backup', 'scanner', 'apex', 'apex.support', 'apex.support'][i])
  add(saturday + 120_000, server, 'signin', from, 'apex.support', { logon: 'remote desktop' })
  add(saturday + 200_000, server, 'service-install', undefined, 'apex.support', { name: 'WinHealthSvc', path: 'C:\\ProgramData\\winhealth\\winhealth.exe' })
  add(saturday + 240_000, server, 'dns', undefined, undefined, { name: domain })
  add(saturday + 600_000, server, 'logoff', from, 'apex.support')
  for (let i = 1; i < 6; i++) add(saturday + i * 9 * HOUR + 240_000, server, 'dns', undefined, undefined, { name: domain })
  past.sort((a, b) => a.time - b.time)
  made = { ...made, events: past, clock: now }
  return made
}

const rds = (s: Site) => s.devices[server]
const running = (s: Site) => (rds(s).processes ?? []).includes('winhealth')
const present = (s: Site) => rds(s).services?.WinHealthSvc !== undefined && rds(s).services!.WinHealthSvc.state !== 'deleted' || (rds(s).tasks ?? []).includes(task)
const usable = (s: Site, name: string) => !!s.accounts[name]?.enabled && !s.accounts[name].passwordReset
const extra = (s: Site) => !!s.accounts[shadow]?.enabled
const forward = (s: Site) => s.firewall.forwards[0].from
/** An account of theirs or the contractor's that an outsider could use, through the port that is still open. */
const wayIn = (s: Site, source: string) => !!fromOutside(s, source, 3389) && (usable(s, 'apex.support') || extra(s))
const intruder = (s: Site) => (rds(s).sessions ?? []).some((x) => x.source && x.source !== home)
export const homeWorks = (s: Site) => !!fromOutside(s, home, 3389) && s.accounts['ibrahim.lindqvist'].enabled && !rds(s).isolated && s.gear?.lead === 'in'
const theirs = (w: World) => where(w.seed, w.tally.moved ?? 0)
const clean = (s: Site) => !running(s) && !present(s)
const closed = (s: Site) => forward(s) !== 'any' && !usable(s, 'apex.support') && !extra(s)

const person = (who: string) => people[who].name
const ring: [string, string[], [number, number]][] = [
  ['b_start', [], [4, 6]],
  ['b_morgan', [], [100, 160]],
  ['b_marcus', ['looked'], [60, 110]],
  ['b_blame', ['looked'], [260, 360]],
  ['b_devon', ['looked'], [420, 520]],
  ['b_quiet', ['cutOff'], [15, 30]],
  ['b_confess', ['stoodBy'], [40, 70]],
  ['b_sour', ['blamed'], [40, 70]],
]
const callRules: Rule[] = ring.map(([id, when, after]) => ({ id, when, after, times: 1, then: id }))
const callEffects = Object.fromEntries(beaconCalls.map((c) => [c.id, (): Change => ({ kind: 'people', from: person(c.who), text: c.text, tally: c.id === 'b_confess' ? { 'knows:f_marcus_apex': 1 } : undefined })]))

const startProgram = (s: Site) => record(setDevice(s, server, { processes: [...new Set([...(rds(s).processes ?? []), 'winhealth'])] }), { computer: server, kind: 'process', fields: { name: 'winhealth.exe' } })

export const book: Book = {
  facts: {
    running: (w) => running(w.site) && !rds(w.site).isolated,
    present: (w) => present(w.site),
    dormant: (w) => present(w.site) && !running(w.site) && !rds(w.site).isolated,
    reach: (w) => wayIn(w.site, theirs(w)),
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
      const done = !usable(s, 'apex.support') || forward(s) !== 'any' || !running(s) || s.firewall.blocked.length > 0 || !present(s)
      return done && !rds(s).isolated && (running(s) || present(s) || wayIn(s, theirs(w)))
    },
    copied: (w) => (w.tally.copied ?? 0) > 0,
    copying: (w) => (w.tally.copied ?? 0) >= 56,
    hasFoothold: (w) => !rds(w.site).isolated && (running(w.site) || intruder(w.site)),
    contained: (w) => clean(w.site) && closed(w.site) && !intruder(w.site),
    imaging: (w) => w.site.gear?.imager === 'server',
  },
  effects: {
    ...callEffects,
    call: (w) => ({ site: record(w.site, { computer: server, kind: 'dns', fields: { name: domain } }) }),
    office: (w) => {
      const [source, user] = [['10.20.10.21', 'elena.vance'], ['10.20.10.34', 'j.morgan'], ['10.20.10.57', 'marcus.thorne']][Math.floor(roll(w.seed, 'office', w.tally.office ?? 0) * 3)]
      return { site: record(w.site, { computer: 'STO-DC01', kind: 'signin', source, user }), tally: { office: (w.tally.office ?? 0) + 1 } }
    },
    stirred: (w) => ({ tally: { noticed: 1 }, kind: 'them', sign: true, text: 'What you did reached them. The program sent a longer message out.', site: record(w.site, { computer: server, kind: 'outbound', fields: { name: domain, bytes: '48 KB', note: 'longer than usual' } }) }),
    impatient: (w) => ({ tally: { noticed: 1 }, sign: true, text: 'The program has started listing the client folders.', site: record(w.site, { computer: server, kind: 'folder-list', fields: { path: 'D:\\Clients' } }) }),
    // They make a second way back.
    dig: (w) => {
      let next = setDevice(w.site, server, { tasks: [task] })
      next = record(next, { computer: server, kind: 'task-created', fields: { name: task, runs: 'winhealth.exe every 10 minutes' } })
      if (surprise(w.seed) === 'account') next = addAccount(next, { name: shadow, enabled: true, passwordReset: false, groups: ['Remote Desktop Users', 'Administrators'] })
      return { site: next, sign: true, text: surprise(w.seed) === 'account' ? `A new account has appeared: ${shadow}. It is not the front desk’s.` : 'A scheduled task has appeared on the server.' }
    },
    restart: (w) => ({ site: startProgram(w.site), sign: true, text: 'The program you stopped is running again.' }),
    signBack: (w) => {
      const source = theirs(w), user = extra(w.site) ? shadow : 'apex.support'
      const next = setDevice(w.site, server, { sessions: [{ id: 3, user, source }] })
      return { site: record(next, { computer: server, kind: 'signin', source, user, fields: { logon: 'remote desktop' } }), harm: 'incident', text: `${source} signed in as ${user}. They are back on the server.` }
    },
    moveOn: (w) => ({ tally: { moved: (w.tally.moved ?? 0) + 1 }, text: 'The guesses now come from a different address.', sign: true, site: record(w.site, { computer: server, kind: 'blocked', source: where(w.seed, (w.tally.moved ?? 0) + 1) }) }),
    copy: (w) => {
      const copied = (w.tally.copied ?? 0) + 14
      const next = record(w.site, { computer: server, kind: 'outbound', source: theirs(w), fields: { name: domain, bytes: '2 GB' } })
      return copied >= 100
        ? { tally: { copied: 100 }, site: next, harm: 'failed', text: 'Every client folder has left the building.' }
        : { tally: { copied }, site: next, harm: 'incident', text: `Client files are being sent out: ${copied}% of the folders.` }
    },
    wipe: (w) => ({ site: record({ ...w.site, events: rds(w.site).logsSaved ? w.site.events : w.site.events.filter((e) => e.computer !== server) }, { computer: server, kind: 'log-cleared' }), sign: true, text: 'The security log on STO-RDS01 was cleared.' }),
    imaged: (w) => ({ site: record({ ...w.site, gear: { ...w.site.gear!, imager: 'copied' } }, { computer: server, kind: 'disk-imaged' }), kind: 'site', text: 'The copy of the server’s disk is finished. Take it to the evidence locker.' }),
    safe: () => ({ kind: 'site', text: 'Nothing of theirs can run or sign in. Now make the server one you can trust again.' }),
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
export const tick = (w: World) => ignored(step(w, book))

export const goals = (w: World) => {
  const s = w.site, gear = s.gear!
  const goal = (name: string, ok: boolean, yes: string, no: string) => ({ name, ok, detail: ok ? yes : no })
  return [
    goal('Nobody from outside is signed in', !intruder(s), 'Only your own people.', 'Somebody is on the server now.'),
    goal('The program is gone and cannot come back', clean(s), 'No service, task or process of theirs.', 'Something of theirs is still there.'),
    goal('The way in is shut', closed(s), 'No account of theirs can sign in from outside.', forward(s) === 'any' ? 'Remote desktop is still open to anyone.' : extra(s) ? 'An account they made still works.' : 'The contractor’s account still works.'),
    goal('The server is rebuilt from a backup you checked', !!gear.restored && gear.tested.includes(gear.restored) && !gear.infected.includes(gear.restored), 'It came from a clean backup.', !gear.restored ? 'It has not been rebuilt, and nobody knows what else was changed.' : gear.infected.includes(gear.restored) ? 'The backup you used already had the program in it.' : 'You did not look through the backup first.'),
    goal('The server is back in service', !rds(s).isolated && gear.lead === 'in', 'People can work on it.', 'It is still cut off.'),
    goal('Ibrahim can work from home', homeWorks(s), 'His address reaches it.', 'His address does not get in.'),
    goal('There is evidence to show', !!rds(s).logsSaved || gear.imager === 'locker', gear.imager === 'locker' ? 'A copy of the disk is sealed in the locker.' : 'You kept the security log.', 'Neither the log nor a disk copy was kept.'),
    goal('Client files stayed in the building', !w.tally.copied, 'Nothing was copied out.', `${w.tally.copied}% of the client folders went out.`),
  ]
}

/** Something the player can put in front of the partners: a record they pinned, a paper they read or a fact they heard. */
export type Proof = { pins: SiteEvent[]; found: string[] }
const pinned = (p: Proof, test: (e: SiteEvent) => boolean) => p.pins.some(test)
const outsideAddress = (e: SiteEvent) => !!e.source && !e.source.startsWith('10.') && e.source !== home

export const statements: { id: string; text: string; true: (w: World) => boolean; shown: (w: World, p: Proof) => boolean; needs: string }[] = [
  { id: 'outside', text: 'Somebody outside came in over remote desktop, which was open to the whole internet.', true: () => true, shown: (_, p) => pinned(p, (e) => e.kind === 'signin' && outsideAddress(e)) || pinned(p, (e) => e.kind === 'forward'), needs: 'a sign-in from outside, or the firewall being opened' },
  { id: 'contractor', text: 'They used the old contractor’s account, which was never switched off.', true: () => true, shown: (w, p) => pinned(p, (e) => e.user === 'apex.support') || knows(w, 'f_devon_leftover_rule'), needs: 'a record of apex.support signing in' },
  { id: 'program', text: 'A program was installed on the server and kept calling out.', true: () => true, shown: (_, p) => pinned(p, (e) => e.kind === 'service-install' || e.kind === 'dns'), needs: 'the service being installed, or the calls out' },
  { id: 'exception', text: 'The opening was a short exception that nobody was ever asked to close.', true: () => true, shown: (w, p) => knows(w, 'f_elena_temp_exception') || p.found.includes('firewall'), needs: 'the tag on the firewall, or whoever approved it saying so' },
  { id: 'marcus', text: 'Marcus did this.', true: () => false, shown: () => false, needs: 'nothing you can find says so' },
  { id: 'nothing', text: 'No client files left the building.', true: (w) => !w.tally.copied, shown: (w, p) => !w.tally.copied && (!!rds(w.site).logsSaved || p.found.includes('locker-disk')), needs: 'a saved log or a disk copy that shows no sending' },
  { id: 'some', text: 'Some client files were sent out, and clients must be told.', true: (w) => !!w.tally.copied, shown: (_, p) => pinned(p, (e) => e.kind === 'outbound' && e.fields?.bytes === '2 GB'), needs: 'a record of files going out' },
  { id: 'closed', text: 'It is over: the way in is shut and the server was rebuilt from a checked backup.', true: (w) => goals(w).slice(0, 4).every((g) => g.ok), shown: (w) => goals(w).slice(0, 4).every((g) => g.ok), needs: 'the job being finished' },
]

export function judge(w: World, chosen: string[], proof: Proof) {
  return statements.filter((s) => chosen.includes(s.id)).map((s) => ({ ...s, right: s.true(w) && s.shown(w, proof), honest: s.true(w) }))
}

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
  if (w.tally.noticed) tips.push('Read first, then cut everything at once: the lead or isolate, so nothing you do afterwards can be seen or answered.')
  if (w.tally.copied) tips.push('Once files are moving, only cutting the server off stops them at once.')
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
    const next = record(setDevice(s, server, { isolated: out, sessions: out ? [] : device.sessions }), { computer: server, kind: 'cable', fields: { lead: out ? 'pulled' : 'plugged in' } })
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
  return g.imager === 'full' ? to({ imager: 'locker' }, record(s, { computer: 'evidence', kind: 'sealed', fields: { item: 'disk copy of STO-RDS01' } })) : { why: 'You have nothing to seal.' }
}

/** Answering a call. What is said about Marcus is remembered by Marcus. */
export function answer(w: World, id: string, reply: number): World {
  const call = beaconCalls.find((c) => c.id === id)!
  const next = answerCall(w, id, call.replies[reply])
  if (id !== 'b_blame') return next
  const trust = Math.max(0, Math.min(100, trustIn(next, 'marcus') + [10, -30, 25][reply]))
  return { ...next, tally: { ...next.tally, blame: reply + 1, 'trust:marcus': trust } }
}
