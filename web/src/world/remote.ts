/**
 * The first thing the world does: somebody needs remote desktop from home, and the player decides who else gets it.
 * Right: only that one address. Too open and strangers find it, too closed and a colleague cannot work. Everybody and
 * every address here is made up, the addresses are from the ranges kept for documentation, and nothing leaves the page.
 */
import { block, byId, connections, emptySite, fromOutside, record, type Site } from '../site/model'
import { begin, chain, failed, run, type Book, type Change, type Entry, type World } from './engine'

export const home = '192.0.2.61'
export const server = 'rds'
/** Where the guessing can come from. The seed picks one, and blocking it brings the next. */
const strangers = ['203.0.113.77', '198.51.100.226', '198.51.100.189', '203.0.113.50', '203.0.113.14']

export function site(): Site {
  return {
    ...emptySite(),
    clock: Date.UTC(2026, 2, 9, 22, 0),
    devices: byId([{ id: server, name: 'STO-RDS01', kind: 'server', mac: '001a.4c00.0015', address: { ip: '10.20.1.15', mask: '255.255.255.0', gateway: '10.20.1.1' }, sessions: [] }]),
    firewall: { forwards: [{ port: 3389, device: server, from: 'off' }], blocked: [], between: [] },
    accounts: {
      'it.admin': { name: 'it.admin', enabled: true, passwordReset: false, groups: ['Domain Admins'] },
      'ibrahim.lindqvist': { name: 'ibrahim.lindqvist', enabled: true, passwordReset: false, groups: ['Domain Users'] },
    },
  }
}

export const stranger = (w: World) => strangers[(Math.floor(w.seed) + (w.tally.moved ?? 0)) % strangers.length]
const forward = (s: Site) => s.firewall.forwards[0].from
const sessions = (s: Site) => s.devices[server].sessions ?? []
const intruder = (s: Site) => sessions(s).find((x) => x.source && x.source !== home)
const admin = (s: Site) => s.accounts['it.admin']
const homeWorks = (s: Site) => fromOutside(s, home, 3389) === server && s.accounts['ibrahim.lindqvist'].enabled

const signIn = (s: Site, user: string, source: string): Site => {
  const had = sessions(s)
  const next = { ...s, devices: { ...s.devices, [server]: { ...s.devices[server], sessions: [...had, { id: Math.max(2, ...had.map((x) => x.id)) + 1, user, source }] } } }
  return record(next, { computer: server, kind: 'remote', source, user })
}
const guesses = (s: Site, source: string, many: number) => {
  let next = s
  for (let i = 0; i < many; i++) next = record(next, { time: s.clock - (many - i) * 700, computer: server, kind: 'failed', source, user: 'it.admin' })
  return next
}

const person = (from: string, text: string, more: Partial<Change> = {}): Change => ({ kind: 'people', from, text, ...more })

export const book: Book = {
  facts: {
    reachable: (w) => !!fromOutside(w.site, stranger(w), 3389),
    blocked: (w) => w.site.firewall.blocked.includes(stranger(w)),
    everyone: (w) => forward(w.site) === 'any',
    found: (w) => (w.tally.found ?? 0) > 0,
    busy: (w) => (w.tally.tries ?? 0) >= 12,
    wornDown: (w) => (w.tally.tries ?? 0) >= 32,
    guessable: (w) => admin(w.site).enabled && !admin(w.site).passwordReset && !admin(w.site).locked && !w.site.lockout,
    lockout: (w) => !!w.site.lockout,
    locked: (w) => !!admin(w.site).locked,
    stolen: (w) => !!w.tally.stolen && admin(w.site).enabled && !admin(w.site).passwordReset,
    inside: (w) => !!intruder(w.site),
    copying: (w) => (w.tally.copied ?? 0) >= 40,
    homeWorks: (w) => homeWorks(w.site),
    homeIn: (w) => sessions(w.site).some((x) => x.source === home),
  },
  effects: {
    scan: (w) => ({
      site: record(w.site, { computer: 'firewall', kind: 'connection', source: stranger(w), fields: { port: '3389' } }),
      tally: { found: (w.tally.found ?? 0) + 1 }, sign: true,
      text: `${stranger(w)} knocked on 3389, and something answered.`,
    }),
    guess: (w) => ({
      site: guesses(w.site, stranger(w), 4),
      tally: { tries: (w.tally.tries ?? 0) + 4 }, sign: true,
      text: `${stranger(w)}: four wrong passwords for it.admin.`,
    }),
    slow: () => person('Office manager', 'Is something wrong with the server? My screen on it is crawling.', { sign: true }),
    moveOn: (w) => ({ tally: { moved: (w.tally.moved ?? 0) + 1 }, sign: true, text: `The attempts from ${stranger(w)} stopped at your block. They carry on from another address.` }),
    lock: (w) => ({
      site: record({ ...w.site, accounts: { ...w.site.accounts, 'it.admin': { ...admin(w.site), locked: true } } }, { computer: 'directory', kind: 'account-locked', user: 'it.admin' }),
      tally: { tries: 0 }, sign: true, harm: 'setback', kind: 'site',
      text: 'it.admin locked after too many wrong passwords. The guessing stops there, and so does the administrator.',
    }),
    breakIn: (w) => ({
      site: signIn(w.site, 'it.admin', stranger(w)),
      tally: { stolen: 1 }, harm: 'incident',
      text: `${stranger(w)} signed in as it.admin. Somebody is on the server.`,
    }),
    comeBack: (w) => ({ site: signIn(w.site, 'it.admin', stranger(w)), harm: 'incident', text: `${stranger(w)} signed straight back in with the password they already have.` }),
    copy: (w) => {
      const copied = (w.tally.copied ?? 0) + 20
      return {
        site: record(w.site, { computer: server, kind: 'outbound', source: '10.20.1.15', fields: { to: intruder(w.site)!.source!, sent: `${copied * 12} MB` } }),
        tally: { copied }, sign: true,
        ...(copied >= 100 ? { harm: 'failed' as const, text: 'The whole records folder has left the building.' } : { text: `The server is sending files out: ${copied}% of the records folder gone.` }),
      }
    },
    wipe: (w) => ({
      site: record({ ...w.site, events: w.site.events.filter((e) => e.kind !== 'failed') }, { computer: server, kind: 'log-cleared', user: 'it.admin' }),
      sign: true, text: 'The security log on STO-RDS01 was cleared.',
    }),
    cannot: () => person('Ibrahim Lindqvist', 'I am at home and remote desktop will not connect. I have month end to do.', { harm: 'setback' }),
    ibrahimIn: (w) => ({ ...person('Ibrahim Lindqvist', 'I am in, thanks. Working on the month end now.'), site: signIn(w.site, 'ibrahim.lindqvist', home) }),
    dropped: (w) => ({
      ...person('Ibrahim Lindqvist', 'My session just dropped in the middle of a sheet. Was that you?', { sign: true }),
      site: { ...w.site, devices: { ...w.site.devices, [server]: { ...w.site.devices[server], sessions: sessions(w.site).filter((x) => x.source !== home) } } },
    }),
  },
  rules: [
    { id: 'scan', when: ['reachable', '!found'], after: [5, 12], then: 'scan' },
    { id: 'guess', when: ['reachable', 'found', '!inside', '!locked'], after: [8, 13], again: true, then: 'guess' },
    { id: 'slow', when: ['reachable', 'busy'], after: [3, 8], then: 'slow' },
    { id: 'moveOn', when: ['blocked', 'everyone', 'found'], after: [10, 18], again: true, then: 'moveOn' },
    { id: 'lock', when: ['reachable', 'busy', 'lockout', '!locked'], after: [4, 9], again: true, then: 'lock' },
    { id: 'breakIn', when: ['reachable', 'wornDown', 'guessable', '!inside', '!stolen'], after: [10, 20], then: 'breakIn' },
    { id: 'comeBack', when: ['reachable', 'stolen', '!inside', '!locked'], after: [12, 22], again: true, then: 'comeBack' },
    { id: 'copy', when: ['inside'], after: [12, 16], again: true, then: 'copy' },
    { id: 'wipe', when: ['inside', 'copying'], after: [4, 9], then: 'wipe' },
    { id: 'cannot', when: ['!homeWorks'], after: [70, 90], then: 'cannot' },
    { id: 'ibrahimIn', when: ['homeWorks', '!homeIn'], after: [15, 30], again: true, times: 3, then: 'ibrahimIn' },
    { id: 'dropped', when: ['homeIn', '!homeWorks'], after: [1, 2], again: true, then: 'dropped' },
  ],
}

export const start = (seed: number) => begin(site(), seed, book, 'You took the job with remote desktop closed to everyone outside.')

export const killSessions = (s: Site, source: string) => block(s, source)

export type Goal = { name: string; ok: boolean; detail: string }

/** What the job asks, judged from how things are now and what has happened, never from what was typed. */
export function goals(w: World): Goal[] {
  const s = w.site, from = forward(s)
  const goal = (name: string, ok: boolean, good: string, bad: string): Goal => ({ name, ok, detail: ok ? good : bad })
  const outsiders = connections(s).filter((c) => c.source !== home)
  return [
    goal('Ibrahim can work from home', homeWorks(s), `${home} reaches the server.`, 'Ibrahim cannot get in.'),
    goal('Nobody else can reach remote desktop', Array.isArray(from) ? from.every((a) => a === home) : from === 'off',
      'Only the addresses that need it.', from === 'any' ? 'The whole internet can knock on 3389.' : 'Addresses that do not need it are allowed in.'),
    goal('No stranger is signed in', outsiders.length === 0, 'Only your own people.', `${outsiders[0]?.source} is on the server.`),
    goal('Nothing was copied out', !w.tally.copied, 'The records stayed in the building.', `${w.tally.copied}% of the records folder left.`),
    goal('The administrator password cannot simply be guessed', admin(s).passwordReset || !!s.lockout, admin(s).passwordReset ? 'It has a new password.' : 'Wrong guesses lock it out.',
      'It still has the old password and takes any number of guesses.'),
    goal('The administrator can still work', admin(s).enabled && !admin(s).locked, 'The account is usable.', admin(s).locked ? 'it.admin is still locked.' : 'it.admin is disabled.'),
  ]
}

/** The rest of the evening, played at once: what was left open gets found. */
export const overnight = (w: World) => run(w, book, 600)

const advice: Record<string, string> = {
  reachable: 'Let only the address that needs it through: forward 3389 only <address>.',
  guessable: 'Give the account a new password, and have wrong guesses lock it: Set-ADDefaultDomainPasswordPolicy -LockoutThreshold 5.',
  '!homeWorks': 'Allow the home address on the form, and check that it is the right one.',
}

export type Report = {
  outcome: 'safe' | 'setback' | 'incident' | 'failed'
  /** How the worst thing that happened came about, oldest first. */
  story: Entry[]
  /** Seconds between the first warning and the first real harm, when there was both. */
  warned?: number
  advice: string[]
}

export function report(w: World): Report {
  const worst = (['failed', 'incident', 'setback'] as const).find((h) => w.record.some((e) => e.harm === h))
  const hit = worst && w.record.find((e) => e.harm === worst)!
  // What led to it, with the first of each warning that was there to be seen on the way.
  const warnings = hit ? w.record.filter((e, i) => e.sign && e.id < hit.id && w.record.findIndex((x) => x.rule === e.rule) === i) : []
  const story = hit ? [...new Set([...chain(w, hit.id), ...warnings])].sort((a, b) => a.id - b.id) : []
  const sign = hit && w.record.find((e) => e.sign && e.id <= hit.id)
  const tips = new Set<string>()
  if (hit) {
    if (story.some((e) => e.from === 'Ibrahim Lindqvist')) tips.add(advice['!homeWorks'])
    else { tips.add(advice.reachable); tips.add(advice.guessable) }
  }
  for (const g of goals(w)) {
    if (g.ok) continue
    if (g.name.startsWith('Nobody else')) tips.add(advice.reachable)
    if (g.name.startsWith('The administrator password')) tips.add(advice.guessable)
    if (g.name.startsWith('Ibrahim')) tips.add(advice['!homeWorks'])
  }
  return { outcome: worst ?? 'safe', story, warned: sign && hit && sign !== hit ? hit.at - sign.at : undefined, advice: [...tips] }
}

export { failed }
