/**
 * The first thing the world does: somebody needs remote desktop from home, and the player decides who else gets it.
 * Right: only that one address. Too open and strangers find it, too closed and a colleague cannot work. Everybody and
 * every address here is made up, the addresses are from the ranges kept for documentation, and nothing leaves the page.
 */
import { block, byId, connections, emptySite, fromOutside, record, type Site } from '../site/model'
import { calls, people } from './dialogue'
import { begin, chain, failed, roll, run, step, type Book, type Change, type Entry, type Rule, type World } from './engine'
import { arrange, ignored } from './people'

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
      'elena.vance': { name: 'elena.vance', enabled: true, passwordReset: false, groups: ['Domain Users'] },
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

/** Ordinary traffic, which is most of what a log ever holds. */
const noise = (w: World, name: string) => roll(w.seed, name, w.tally[name] ?? 0)
const staff = [['10.20.10.21', 'elena.vance'], ['10.20.10.34', 'j.morgan'], ['10.20.10.100', 'it.admin'], ['10.20.10.57', 'marcus.thorne']]
const scanners = ['198.51.100.77', '198.51.100.141', '192.0.2.200']
const names = ['administrator', 'backup', 'scanner', 'reception', 'test']

/** What makes each of the calls in the dialogue ring: a fact, or nothing but time. */
const rings: Record<string, string[]> = {
  greeting: [], askAboutPast: [], askAboutServer: [], homeIn: ['homeIn'], idle: ['found'], remoteStaffLockedOut: ['shutOut'],
  serviceDown: ['cutOff'], serviceSlow: ['busy', 'reachable'], serviceRestored: ['restored'], serverExposed: ['everyone'],
  strangeSignIn: ['guessed'], accountLocked: ['locked'], incidentStarted: ['inside'], incidentContained: ['contained'],
}
const callRules: Rule[] = calls.filter((c) => rings[c.when]).map((c) => ({ id: c.id, when: rings[c.when], after: [c.delay, c.delay + 8], times: 1, then: c.id }))
const callEffects = Object.fromEntries(calls.map((c) => [c.id, (): Change => ({ kind: 'people', from: people[c.who].name, text: c.text })]))

const person = (from: string, text: string, more: Partial<Change> = {}): Change => ({ kind: 'people', from, text, ...more })

export const book: Book = {
  facts: {
    reachable: (w) => !!fromOutside(w.site, stranger(w), 3389),
    blocked: (w) => w.site.firewall.blocked.includes(stranger(w)),
    everyone: (w) => forward(w.site) === 'any',
    found: (w) => (w.tally.found ?? 0) > 0,
    busy: (w) => (w.tally.tries ?? 0) >= 12,
    wornDown: (w) => (w.tally.tries ?? 0) >= 36,
    guessed: (w) => (w.tally.tries ?? 0) >= 8,
    guessable: (w) => admin(w.site).enabled && !admin(w.site).passwordReset && !admin(w.site).locked && !w.site.lockout,
    lockout: (w) => !!w.site.lockout,
    locked: (w) => !!admin(w.site).locked,
    stolen: (w) => !!w.tally.stolen && admin(w.site).enabled && !admin(w.site).passwordReset,
    cutOff: (w) => !!w.site.devices[server].isolated,
    restored: (w) => !!w.tally.wasDown && !w.site.devices[server].isolated,
    shutOut: (w) => !!w.tally.homeWas && !homeWorks(w.site),
    contained: (w) => !!w.tally.broke && !intruder(w.site) && !(admin(w.site).enabled && !admin(w.site).passwordReset),
    copied: (w) => (w.tally.copied ?? 0) > 0,
    inside: (w) => !!intruder(w.site),
    copying: (w) => (w.tally.copied ?? 0) >= 40,
    copyingMore: (w) => (w.tally.copied ?? 0) >= 60,
    copyingMost: (w) => (w.tally.copied ?? 0) >= 80,
    homeWorks: (w) => homeWorks(w.site),
    homeIn: (w) => sessions(w.site).some((x) => x.source === home),
  },
  effects: {
    ...callEffects,
    office: (w) => {
      const [source, user] = staff[Math.floor(noise(w, 'office') * staff.length)], typo = noise(w, 'typo') < 0.15
      const first = record(w.site, { computer: 'STO-DC01', kind: typo ? 'failed' : 'signin', source, user })
      return { site: typo ? record(first, { time: w.site.clock + 400, computer: 'STO-DC01', kind: 'signin', source, user }) : first, tally: { office: (w.tally.office ?? 0) + 1, typo: (w.tally.typo ?? 0) + 1 } }
    },
    sweep: (w) => {
      const source = scanners[Math.floor(noise(w, 'sweep') * scanners.length)]
      let next = w.site
      for (const [i, port] of [22, 23, 443, 3389].entries()) next = record(next, { time: w.site.clock + i * 200, computer: 'firewall', kind: port === 3389 && fromOutside(next, source, port) ? 'connection' : 'blocked', source, fields: { port: String(port) } })
      return { site: next, tally: { sweep: (w.tally.sweep ?? 0) + 1 } }
    },
    stray: (w) => ({
      site: record(w.site, { computer: server, kind: 'failed', source: '198.51.100.14', user: names[Math.floor(noise(w, 'stray') * names.length)] }),
      tally: { stray: (w.tally.stray ?? 0) + 1 },
    }),
    homeSeen: () => ({ tally: { homeWas: 1 } }),
    downSeen: () => ({ tally: { wasDown: 1 } }),
    contain: () => ({ kind: 'site', text: 'The stranger is out: nobody from outside is on the server, and the stolen password no longer works.' }),
    scan: (w) => ({
      site: record(w.site, { computer: 'firewall', kind: 'connection', source: stranger(w), fields: { port: '3389' } }),
      tally: { found: (w.tally.found ?? 0) + 1 }, sign: true,
      text: `${stranger(w)} tried port 3389 from the internet, and remote desktop answered.`,
    }),
    guess: (w) => ({
      site: guesses(w.site, stranger(w), 4),
      tally: { tries: (w.tally.tries ?? 0) + 4 }, sign: true,
      text: `${stranger(w)}: four wrong passwords for it.admin.`,
    }),
    slow: () => person(people.elena.name, 'Is something wrong with the server? My screen on it is crawling.', { sign: true }),
    moveOn: (w) => ({ tally: { moved: (w.tally.moved ?? 0) + 1 }, sign: true, text: `You blocked ${stranger(w)}, but the guessing goes on from another address.` }),
    lock: (w) => ({
      site: record({ ...w.site, accounts: { ...w.site.accounts, 'it.admin': { ...admin(w.site), locked: true } } }, { computer: 'directory', kind: 'account-locked', user: 'it.admin' }),
      tally: { tries: 0 }, sign: true, harm: 'setback', kind: 'site',
      text: 'it.admin was locked after too many wrong passwords. That stops the guessing, but the administrator cannot sign in either.',
    }),
    breakIn: (w) => ({
      site: signIn(w.site, 'it.admin', stranger(w)),
      tally: { stolen: 1, broke: 1 }, harm: 'incident',
      text: `${stranger(w)} signed in as it.admin. Somebody is on the server.`,
    }),
    comeBack: (w) => ({ site: signIn(w.site, 'it.admin', stranger(w)), harm: 'incident', text: `${stranger(w)} signed straight back in with the password they already have.` }),
    copy: (w) => {
      const copied = (w.tally.copied ?? 0) + 20
      return {
        site: record(w.site, { computer: server, kind: 'outbound', source: '10.20.1.15', fields: { to: intruder(w.site)!.source!, sent: `${copied * 12} MB` } }),
        tally: { copied }, sign: true,
        // With the setting that keeps the shift going, the loss is as bad and nobody is sent home.
        ...(copied >= 100 ? { harm: w.tally.noEnd ? 'incident' as const : 'failed' as const, text: 'The whole records folder has been copied out.' } : { text: `The server is sending files out: ${copied}% of the records folder has been copied.` }),
      }
    },
    wipe: (w) => ({
      site: record({ ...w.site, events: w.site.events.filter((e) => e.kind !== 'failed') }, { computer: server, kind: 'log-cleared', user: 'it.admin' }),
      sign: true, text: 'The security log on STO-RDS01 was cleared.',
    }),
    // A guesser who tries real names locks real people out.
    thrownOut: (w) => ({
      ...person('Elena Vance', 'I was signed out just now, and my password is refused. Did you do that?', { sign: true }),
      site: record({ ...w.site, accounts: { ...w.site.accounts, 'elena.vance': { ...w.site.accounts['elena.vance'], locked: true } } }, { computer: 'directory', kind: 'account-locked', user: 'elena.vance' }),
      tally: { thrown: 1 },
    }),
    rename: () => ({ tally: { renamed: 1 }, sign: true, harm: 'incident', text: 'Files on STO-RDS01 are being renamed to .locked, one after another.' }),
    demand: () => ({ tally: { note: 1 }, sign: true, text: 'A note has appeared on the server’s screen: pay, or the files stay locked.' }),
    lastChance: () => person('Elena Vance', 'Last chance. Cut the server off at the firewall now, or we lose the records.', { sign: true }),
    screens: () => ({ tally: { dark: 1 }, sign: true, harm: 'incident', text: 'Screens on the floor are going dark one after another.' }),
    cannot: () => person('Ibrahim Lindqvist', 'I am at home and remote desktop will not connect. The month-end accounts have to be done tonight.', { harm: 'setback' }),
    ibrahimIn: (w) => ({ ...person('Ibrahim Lindqvist', 'I am in, thanks. I am working on the month-end accounts now.'), site: signIn(w.site, 'ibrahim.lindqvist', home) }),
    dropped: (w) => ({
      ...person('Ibrahim Lindqvist', 'Remote desktop just cut out while I was working on a spreadsheet. Was that you?', { sign: true }),
      site: { ...w.site, devices: { ...w.site.devices, [server]: { ...w.site.devices[server], sessions: sessions(w.site).filter((x) => x.source !== home) } } },
    }),
  },
  rules: [
    ...callRules,
    { id: 'office', when: [], after: [9, 20], again: true, then: 'office' },
    { id: 'sweep', when: [], after: [25, 60], again: true, then: 'sweep' },
    { id: 'stray', when: ['reachable'], after: [35, 70], again: true, then: 'stray' },
    { id: 'homeSeen', when: ['homeWorks'], after: [1, 1], then: 'homeSeen' },
    { id: 'downSeen', when: ['cutOff'], after: [1, 1], then: 'downSeen' },
    { id: 'contain', when: ['contained'], after: [3, 6], then: 'contain' },
    { id: 'scan', when: ['reachable', '!found'], after: [3, 8], then: 'scan' },
    { id: 'guess', when: ['reachable', 'found', '!inside', '!locked'], after: [20, 30], again: true, then: 'guess' },
    { id: 'thrownOut', when: ['reachable', 'busy', '!inside'], after: [20, 35], then: 'thrownOut' },
    { id: 'slow', when: ['reachable', 'busy'], after: [3, 8], then: 'slow' },
    { id: 'moveOn', when: ['blocked', 'everyone', 'found'], after: [10, 18], again: true, then: 'moveOn' },
    { id: 'lock', when: ['reachable', 'busy', 'lockout', '!locked'], after: [4, 9], again: true, then: 'lock' },
    { id: 'breakIn', when: ['reachable', 'wornDown', 'guessable', '!inside', '!stolen'], after: [20, 50], then: 'breakIn' },
    { id: 'comeBack', when: ['reachable', 'stolen', '!inside', '!locked'], after: [20, 40], again: true, then: 'comeBack' },
    // They look around before they take anything, which is the time to throw them out.
    { id: 'firstCopy', when: ['inside', '!copied'], after: [60, 90], then: 'copy' },
    { id: 'copy', when: ['inside', 'copied'], after: [30, 45], again: true, then: 'copy' },
    { id: 'rename', when: ['inside', 'copying'], after: [4, 8], then: 'rename' },
    { id: 'demand', when: ['inside', 'copyingMore'], after: [3, 6], then: 'demand' },
    { id: 'lastChance', when: ['inside', 'copyingMore'], after: [8, 12], then: 'lastChance' },
    { id: 'screens', when: ['inside', 'copyingMost'], after: [3, 6], then: 'screens' },
    { id: 'wipe', when: ['inside', 'copying'], after: [10, 20], then: 'wipe' },
    { id: 'cannot', when: ['!homeWorks'], after: [240, 300], then: 'cannot' },
    { id: 'ibrahimIn', when: ['homeWorks', '!homeIn'], after: [15, 30], again: true, times: 3, then: 'ibrahimIn' },
    { id: 'dropped', when: ['homeIn', '!homeWorks'], after: [1, 2], again: true, then: 'dropped' },
  ],
}

export const start = (seed: number) => begin(site(), seed, book, 'You took the job with remote desktop closed to everyone outside.')

/** One second of the job as it is played: the world, and people noticing that they were not answered. */
export const tick = (w: World, onScreen = false) => ignored(arrange(step(w, book, onScreen), callRules))

export const killSessions = (s: Site, source: string) => block(s, source)

export type Goal = { name: string; ok: boolean; detail: string }

/** What the job asks, judged from how things are now and what has happened, never from what was typed. */
export function goals(w: World): Goal[] {
  const s = w.site, from = forward(s)
  const goal = (name: string, ok: boolean, good: string, bad: string): Goal => ({ name, ok, detail: ok ? good : bad })
  const outsiders = connections(s).filter((c) => c.source !== home)
  return [
    goal('Ibrahim can work from home', homeWorks(s), `${home} reaches the server.`, 'Ibrahim cannot reach the server from home.'),
    goal('Nobody else can reach remote desktop', Array.isArray(from) ? from.every((a) => a === home) : from === 'off',
      'Only the addresses that need it.', from === 'any' ? 'Anyone on the internet can try to sign in, through port 3389.' : 'The firewall also lets in addresses that do not need it.'),
    goal('No stranger is signed in', outsiders.length === 0, 'Only your own people.', `${outsiders[0]?.source} is on the server.`),
    goal('Nothing was copied out', !w.tally.copied, 'The records stayed in the building.', `${w.tally.copied}% of the records folder was copied out.`),
    goal('The administrator password cannot simply be guessed', admin(s).passwordReset || !!s.lockout, admin(s).passwordReset ? 'It has a new password.' : 'Wrong guesses lock it out.',
      'it.admin still has its old password, and nothing stops somebody from guessing again and again.'),
    goal('The administrator can still work', admin(s).enabled && !admin(s).locked, 'it.admin can sign in.', admin(s).locked ? 'it.admin is still locked, so nobody can look after the servers.' : 'it.admin is disabled, so nobody can look after the servers.'),
    goal('The server is in service', !s.devices[server].isolated, 'It is on the network.', 'It is still cut off, so nobody can work on it.'),
    ...(w.tally.broke ? [goal('What happened can still be shown', !!s.devices[server].logsSaved || !s.events.some((e) => e.kind === 'log-cleared'), s.devices[server].logsSaved ? 'You kept a copy of the security log.' : 'The security log is still there.', 'The stranger cleared the security log, and you had not kept a copy.')] : []),
  ]
}

/** The rest of the evening, played at once: what was left open gets found. */
export const overnight = (w: World) => run(w, book, 1200)

const advice: Record<string, string> = {
  reachable: 'Let in only the address that needs it. At the firewall: forward 3389 only <address>.',
  guessable: 'Give it.admin a new password, or lock it after five wrong guesses: Set-ADDefaultDomainPasswordPolicy -Identity corp.example -LockoutThreshold 5.',
  '!homeWorks': 'Allow the home address on the form, and check that it is the right one.',
}

export type Report = {
  outcome: 'safe' | 'setback' | 'incident' | 'failed'
  contained: boolean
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
  if (w.tally.broke) tips.add('Once a stranger is in: first keep a copy of the security log, then isolate the server or end their session, and give the account a new password.')
  // Thrown out before everything was gone.
  const contained = worst === 'incident' && !!w.holds.contained
  return { contained, outcome: worst ?? 'safe', story, warned: sign && hit && sign !== hit ? hit.at - sign.at : undefined, advice: [...tips].map((t) => t.replace('<address>', home)) }
}

/** What was tried or done by the stranger, as ATT&CK ids. Nothing is named if nobody tried. */
export function techniques(w: World) {
  const did = (...rules: string[]) => w.record.some((e) => rules.includes(e.rule ?? ''))
  return [
    ...did('breakIn') ? ['T1133'] : [], ...did('guess') ? ['T1110.001'] : [], ...did('breakIn') ? ['T1078.002'] : [],
    ...did('wipe') ? ['T1685.005'] : [], ...did('rename') ? ['T1486'] : [],
  ]
}

export { failed }
