/**
 * The morning at Kestrel Freight: the clock from 07:40, the people, what they can be asked for, the phone, and the
 * 08:30 lorry. The network itself stays in the site model; this only reads it. One plain object, nothing drawn.
 * The words are data in morning-texts.json.
 */
import texts from './morning-texts.json' with { type: 'json' }
import { grade } from './scenario'
import { outage } from './scenarios/warehouse-outage'
import { cable, linked, reaches, storm, unsaved, vlanOf, type Site } from './model'

export type Who = 'priya' | 'dana' | 'rui' | 'efua' | 'vic'
export const PEOPLE = Object.fromEntries(texts.people.map((p) => [p.id, p])) as Record<Who, (typeof texts.people)[number]>
export type Variation = 'original' | 'double' | 'uplink'
export type Reply = { text: string; trustChange: number; followUp: string }
export type Said = { id: string; who: Who; text: string; replies: Reply[]; answer?: string }

export type Morning = {
  variation: Variation
  /** Seconds of morning since 07:40. The lorry, the parcels and your promises run on this, and it stands still while you are on a screen. */
  t: number
  /** Seconds that have really gone by. Calls come and ring out by this, screen or not. */
  beat?: number
  trust: Record<Who, number>
  ringing: string | null
  /** Written messages not yet answered. They never ring. */
  unread?: string[]
  /** When the phone last rang, and whether the driver has given his five more minutes. */
  rungAt?: number
  lastCall?: boolean
  /** Calls that rang out, which can be returned. */
  missed?: string[]
  waiting: string[]
  rang: string[]
  since: number
  /** Lines of talk already heard, requests already made. */
  heard: string[]
  asked: string[]
  /** What each request did that lasts. */
  got: Record<string, boolean>
  promise: { to: Who; by: number } | null
  kept: number
  broken: number
  /** Extra seconds the lorry has been talked into waiting. */
  hold: number
  labelled: number
  loaded: number
  /** What the lorry took when it went, and when. */
  gone: { loaded: number; at: number; ok: boolean } | null
  /** Leads pulled that were doing their job, and whether dispatch ever lost the office PC. */
  wrongPulls: number
  officeDown: number | null
  /** Leads moved without having traced or been told where they ran. */
  guessed: number
  /** Leads pulled, right or wrong. */
  moves?: number
  restarted: boolean
  log: { t: number; text: string; you?: boolean }[]
  ended: boolean
}

export const PARCELS = 42
/** Seconds from 07:40. */
export const at = (hours: number, minutes: number) => (hours * 60 + minutes - (7 * 60 + 40)) * 60
export const clock = (t: number) => {
  const m = 7 * 60 + 40 + Math.floor(t / 60)
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
/** How many seconds of morning pass in one real second: fifty minutes go by in about twelve. */
export const RATE = 4
const ARRIVES = at(8, 20), DUE = at(8, 30), LAST = at(9, 0), PATIENCE = 4 * 60, GRACE = 5 * 60
/** The few that ring. Everything else is a written message. Never two calls close together. */
const RINGS = ['call_001', 'call_003', 'call_012'], APART = 8 * 60

export function start(variation: Variation = 'original'): Morning {
  return {
    variation, t: 0, trust: Object.fromEntries(texts.people.map((p) => [p.id, p.startingTrust])) as Record<Who, number>,
    ringing: null, waiting: [], rang: [], since: 0, heard: [], asked: [], got: {}, promise: null, kept: 0, broken: 0, hold: 0,
    labelled: 0, loaded: 0, gone: null, wrongPulls: 0, officeDown: null, guessed: 0, restarted: false, ended: false,
    log: [{ t: 0, text: 'No labels print, and the scanners in the loading bay cannot connect. The first lorry leaves at 08:30.' }],
  }
}

/** The network as this morning finds it. */
export function site(variation: Variation): Site {
  const found = outage.site()
  if (variation === 'original') return found
  // Both others start from a tidy cabinet: only what that morning's cause moved is wrong.
  const tidy = { ...found, cables: { ...found.cables, scanners: 3, printer: 4, guest: 7, camera: 9 } }
  return variation === 'double'
    ? { ...tidy, cables: { ...tidy.cables, guest: 3, scanners: 8, printer: 6 } }
    : cable({ ...tidy, cables: { ...tidy.cables, printer: 7, guest: 4 } }, 'router', 0)
}

const note = (m: Morning, text: string, you = false): Morning => ({ ...m, log: [...m.log, { t: m.t, text, you }] })
const trusts = (m: Morning, who: Who, by: number): Morning => ({ ...m, trust: { ...m.trust, [who]: Math.max(0, Math.min(100, m.trust[who] + by)) } })
const beat = (m: Morning) => m.beat ?? m.t
const spend = (m: Morning, minutes: number): Morning => ({ ...m, t: m.t + minutes * 60, beat: beat(m) + minutes * 60 })
export const departs = (m: Morning) => DUE + m.hold + (m.lastCall ? GRACE : 0)
/** Parcels that have come down to the bench and have no label yet. */
export const unlabelled = (m: Morning) => Math.max(0, Math.min(PARCELS, 8 + m.t / 60) - m.labelled)
export const arrived = (m: Morning) => m.t >= ARRIVES && !m.gone

/** What is true of the bay just now. */
export function facts(net: Site) {
  return {
    labels: reaches(net, 'printer', 'server'), scanners: reaches(net, 'scanners', 'server'), office: reaches(net, 'office', 'server'),
    exposed: reaches(net, 'guest', 'server'), cameraOnStock: linked(net, 'camera') && vlanOf(net, 'camera') === 10,
    allFixed: grade(outage, net).every((r) => r.ok),
  }
}

/** When each call may come, and what has to be so for its words to be true. */
const CALLS: Record<string, (m: Morning, f: ReturnType<typeof facts>, net: Site) => boolean> = {
  call_001: (m) => m.variation === 'original',
  call_002: (m, f) => m.variation === 'original' && !f.allFixed,
  call_003: (_, f) => !f.allFixed,
  call_004: (m, f) => !f.labels && !m.got.address && m.variation !== 'double' && m.t < at(8, 40),
  call_005: (_, f) => !f.scanners,
  call_006: (_, f) => f.exposed,
  call_007: (_, f) => !f.allFixed,
  call_008: (m, f) => f.office && !m.restarted && !f.allFixed,
  call_009: () => true,
  call_010: (_, f) => !f.allFixed,
  call_011: (_, f) => !f.scanners,
  call_012: (m) => !m.gone,
  call_013: (_, f) => f.exposed,
  call_014: (m, f) => !f.labels && !m.gone,
  call_015: (m, _, net) => m.variation === 'original' && net.cables.camera === 3,
  call_016: (m, f) => !m.gone && !(f.labels && f.scanners),
  call_017: (m) => !m.gone && m.t > DUE,
  call_018: () => true,
  call_019: (_, f) => !f.allFixed,
  call_020: () => true,
}
const due = (when: string) => at(Number(when.slice(0, 2)), Number(when.slice(3)))

export const call = (id: string) => texts.calls.find((c) => c.id === id)! as { id: string; person: Who; when: string; text: string; playerReplies: Reply[] }
/** A reply that gives a time is a promise. */
function promised(m: Morning, who: Who, reply: Reply): Morning {
  const time = /(?:at|until) (\d\d):(\d\d)/.exec(reply.text)
  return time ? { ...m, promise: { to: who, by: at(Number(time[1]), Number(time[2])) } } : m
}

/** `seconds` go by. On a screen the morning's clock and its work stand still, and only the calls go on. */
export function tick(was: Morning, net: Site, seconds = RATE, onScreen = false, onPhone = false): Morning {
  if (was.ended) return was
  const passed = onScreen ? 0 : seconds
  let m: Morning = { ...was, t: was.t + passed, beat: beat(was) + seconds }
  const f = facts(net)
  const minutes = passed / 60

  // Parcels: labelled by the printer, or by hand at a crawl; aboard by scanner, or on paper at a crawl.
  m.labelled = Math.min(PARCELS, m.labelled + minutes * (f.labels ? (m.got.roll ? 9 : 7) : m.got.byHand ? 1.2 : 0))
  if (arrived(m)) m.loaded = Math.min(m.labelled, m.loaded + minutes * (f.scanners ? 7 : m.got.paper ? 2.5 : 0))
  if (was.t < ARRIVES && m.t >= ARRIVES) m = note(m, 'The lorry has backed up to door one.')
  // Before he goes short, the driver says so and gives five more minutes, once.
  if (!m.gone && !m.lastCall && m.t >= departs(m) && m.loaded < PARCELS) {
    m = note({ ...m, lastCall: true }, `The driver: “I am ${PARCELS - Math.floor(m.loaded)} parcels short. Five more minutes, then I have to go.”`)
  }
  if (!m.gone && m.t >= departs(m)) {
    const aboard = Math.floor(m.loaded)
    m.gone = { loaded: aboard, at: m.t, ok: aboard >= PARCELS }
    m = note(m, aboard >= PARCELS ? `The lorry left at ${clock(m.t)} with all ${PARCELS} parcels.` : aboard ? `The lorry left at ${clock(m.t)} with ${aboard} of ${PARCELS} parcels.` : `The lorry left at ${clock(m.t)}, empty.`)
  }

  const flooded = storm(net) !== undefined
  if (flooded !== !!m.got.storm) {
    m = note({ ...m, got: { ...m.got, storm: flooded } }, flooded ? 'Every light on the switch is flickering at once. One lead joins two of its ports, and that floods the network.' : 'The lights on the switch are back to normal.')
  }

  // The office PC going dark is noticed at once.
  if (!f.office && m.officeDown === null) {
    m = note(trusts({ ...m, officeDown: m.t }, 'priya', -8), 'The office PC in dispatch lost the stock system. Priya calls through the door that the screen went dead.')
  }
  if (f.office && m.officeDown !== null && m.officeDown >= 0) m.officeDown = -1

  if (m.promise && m.t > m.promise.by) {
    m = note(trusts({ ...m, broken: m.broken + 1 }, m.promise.to, -10), `${PEOPLE[m.promise.to].name}: the time you gave has passed, and they have not heard from you.`)
    m.promise = null
  }

  // It does not ring out under somebody's eyes.
  if (m.ringing && onPhone) m.since = beat(m)
  if (m.ringing && beat(m) - m.since > PATIENCE) {
    const c = call(m.ringing)
    m = note(trusts(m, c.person, -4), `A call from ${PEOPLE[c.person].name} rang out. They wanted to say: “${c.text}”`)
    m = missedToo(m, c.id)
    m = { ...m, ringing: m.waiting[0] ?? null, waiting: m.waiting.slice(1), since: beat(m) }
  }
  for (const c of texts.calls) {
    // Its words name the time, so the clock on the wall says when. Only ringing is timed by the beat.
    if (m.rang.includes(c.id) || m.t < due(c.when) || !CALLS[c.id](m, f, net)) continue
    // Too late to be worth saying.
    if (m.t > due(c.when) + 8 * 60) continue
    m = { ...m, rang: [...m.rang, c.id] }
    if (RINGS.includes(c.id) && !m.ringing && beat(m) - (m.rungAt ?? -APART) >= APART) m = { ...m, ringing: c.id, since: beat(m), rungAt: beat(m) }
    // One from each person, the newest.
    else m = { ...m, unread: [...(m.unread ?? []).filter((x) => call(x).person !== call(c.id).person), c.id] }
  }
  // A call about something that is no longer so is let go.
  if (m.missed?.some((id) => !CALLS[id](m, f, net))) m = { ...m, missed: m.missed.filter((id) => CALLS[id](m, f, net)) }
  if (m.unread?.some((id) => !CALLS[id](m, f, net))) m = { ...m, unread: m.unread.filter((id) => CALLS[id](m, f, net)) }
  if (m.t >= LAST) m.ended = true
  return m
}

/** One missed call for each caller, the newest. */
const missedToo = (m: Morning, id: string): Morning => ({ ...m, missed: [...(m.missed ?? []).filter((x) => call(x).person !== call(id).person), id] })

export const callBack = (m: Morning, id: string): Morning =>
  m.ringing ? m : { ...m, ringing: id, since: beat(m), missed: m.missed?.filter((x) => x !== id) }

/** Answers the ringing call, or with `message` one of the written ones. */
export function answer(m: Morning, which: number, message?: string): Morning {
  const id = message ?? m.ringing
  if (!id) return m
  const c = call(id), reply = c.playerReplies[which]
  let next = promised(trusts(m, c.person, reply.trustChange), c.person, reply)
  next = note(next, `${PEOPLE[c.person].name}: “${c.text}”`)
  next = note(next, `You: “${reply.text}” — “${reply.followUp}”`, true)
  if (message) return { ...next, unread: next.unread?.filter((x) => x !== message) }
  return { ...next, ringing: next.waiting[0] ?? null, waiting: next.waiting.slice(1), since: beat(next) }
}

/** Which moments are live for what a person might say, most pressing first. */
function moments(m: Morning, f: ReturnType<typeof facts>): string[] {
  return [
    !f.office && 'officeWentOffline',
    m.wrongPulls > 0 && !f.allFixed && 'wrongCablePulled',
    m.gone && (m.gone.ok ? 'lorryLeftFull' : 'lorryLeftEmpty'),
    f.allFixed && 'allFixed',
    arrived(m) && m.t > DUE && 'lorryWaiting',
    arrived(m) && 'lorryArrived',
    m.broken > 0 && 'promiseBroken',
    m.kept > 0 && 'promiseKept',
    m.promise && 'playerPromised',
    m.t < 5 * 60 && 'arrival',
    f.exposed && m.t > 8 * 60 && 'guestSeesStock',
    !f.exposed && 'guestFixed',
    f.cameraOnStock && m.t > 8 * 60 && 'cameraOnStock',
    f.labels ? 'labelsWork' : 'labelsStillDown',
    f.scanners ? 'scannersWork' : 'scannersDown',
    'arrival',
    'idle',
  ].filter(Boolean) as string[]
}

/** The next thing a person has to say to you, or undefined when they have said it all. */
export function says(m: Morning, net: Site, who: Who): Said | undefined {
  for (const when of moments(m, facts(net))) {
    const line = texts.talk.find((t) => t.person === who && t.when === when && !m.heard.includes(t.id) && m.trust[who] >= t.minTrust && m.trust[who] <= t.maxTrust
      && (m.variation === 'original' || !/\bVic\b|camera by the|yellow reel/.test(t.text + t.playerReplies.map((r) => r.text + r.followUp).join(' '))))
    if (line) return { id: line.id, who, text: line.text, replies: line.playerReplies }
  }
}

export function reply(m: Morning, said: Said, which: number): Morning {
  const r = said.replies[which]
  let next = promised(trusts({ ...m, heard: [...m.heard, said.id] }, said.who, r.trustChange), said.who, r)
  next = note(next, `${PEOPLE[said.who].name}: “${said.text}”`)
  return note(next, `You: “${r.text}” — “${r.followUp}”`, true)
}

/** Ringing or going to someone inside the time you gave them keeps your word. */
export function report_in(m: Morning, who: Who): Morning {
  if (!m.promise || m.promise.to !== who) return m
  return note(trusts({ ...m, promise: null, kept: m.kept + 1 }, who, 8), `You got back to ${PEOPLE[who].name} inside the time you gave.`, true)
}

export type Request = { id: string; who: Who; label: string; minutes: number }
/** What can be asked, in your words, and how many minutes of the morning it takes. */
const ASK: Record<string, [string, number]> = {
  req_001: ['Hold the lorry at the gate for ten more minutes', 1], req_002: ['Write the first labels by hand', 1], req_003: ['Watch the light on column two while I move a lead', 2],
  req_004: ['Refresh your phone and tell me what the guest Wi-Fi shows', 2], req_005: ['Tell everyone to leave the server alone', 2], req_006: ['Press the printer’s test button and read me the address', 1],
  req_007: ['Walk me through every lead you unplugged', 3], req_008: ['Turn the scanners off and check pallets on paper', 1], req_009: ['Show me the visitor book entry', 1],
  req_010: ['Let the camera wait until the lorry is loaded', 1], req_011: ['Watch the printer’s light while I re-patch it', 2], req_012: ['Which color lead did you use for the guest Wi-Fi?', 2],
  req_013: ['Clear the aisle by the comms room door', 2], req_014: ['Give the lorry driver an honest time', 1], req_015: ['Agree to redraw the port map after this', 2], req_016: ['Load a fresh label roll ready', 1],
}
/** What there is no longer any reason to ask, once the thing it was about works. */
function moot(id: string, net: Site) {
  const f = facts(net)
  return f.labels && ['req_002', 'req_006', 'req_011', 'req_016'].includes(id) || f.scanners && ['req_003', 'req_008'].includes(id) || f.allFixed && ['req_007', 'req_012'].includes(id)
}
export const requests = (m: Morning, who: Who, net: Site): Request[] => texts.requests.filter((r) => r.person === who && !m.asked.includes(r.id) && !moot(r.id, net)
  && !(m.variation !== 'original' && ['req_007', 'req_012', 'req_010'].includes(r.id))
  && !(m.gone && ['req_001', 'req_002', 'req_008', 'req_014', 'req_016'].includes(r.id)))
  .map((r) => ({ id: r.id, who, label: ASK[r.id][0], minutes: ASK[r.id][1] }))

/** Makes a request. Whether it is granted turns on what they think of you; either way it takes the time it takes. */
export function ask(was: Morning, net: Site, id: string): { morning: Morning; answer: string } {
  const r = texts.requests.find((x) => x.id === id)!, who = r.person as Who
  const yes = was.trust[who] >= r.minTrust
  const f = facts(net)
  let answer = yes ? r.answerYes : r.answerNo
  let m: Morning = spend({ ...was, asked: [...was.asked, id] }, yes ? ASK[id][1] : 1)
  m = note(m, `You asked ${PEOPLE[who].name}: ${ASK[id][0].toLowerCase()}.`, true)
  if (yes) {
    const got = (key: string) => { m.got = { ...m.got, [key]: true } }
    if (id === 'req_001') { m.hold += 10 * 60; m = trusts(m, 'priya', -4) }
    if (id === 'req_002') got('byHand')
    if (id === 'req_003') { got('apWatched'); answer = `${answer} “Box on column two is ${linked(net, 'scanners') ? 'lit' : 'dark'}.”` }
    if (id === 'req_004') { got('guestChecked'); answer = f.exposed ? `${answer} “Still the stock sign-in page.”` : `${answer} “Just the welcome page. No stock system.”` }
    if (id === 'req_005') got('serverSafe')
    if (id === 'req_006') { got('address'); answer = f.labels ? '“It says 192.168.10 something, and server OK.”' : linked(net, 'printer') ? `“Pressing now. It says 192.168.${vlanOf(net, 'printer')} something.”` : '“Nothing. It says no link.”' }
    if (id === 'req_007') got('leads')
    if (id === 'req_008') got('paper')
    if (id === 'req_009') got('book')
    if (id === 'req_010') got('cameraWaits')
    if (id === 'req_011') { got('printerWatched') }
    if (id === 'req_012') got('colour')
    if (id === 'req_013') got('aisle')
    if (id === 'req_014') { m.hold += 5 * 60; got('driverTold') }
    if (id === 'req_015') { got('newMap'); m = trusts(m, 'priya', 6) }
    if (id === 'req_016') got('roll')
  }
  return { morning: note(m, `${PEOPLE[who].name}: “${answer.replace(/[“”]/g, '')}”`), answer }
}

/** What a move of a lead means to the people watching. `known` is whether it had been traced first. */
export function moved(m: Morning, before: Site, device: string, known: boolean): Morning {
  const worked = device === 'router' || device === 'camera' ? false : device === 'guest' ? vlanOf(before, 'guest') === 20 : reaches(before, device, 'server')
  let next: Morning = { ...m, moves: (m.moves ?? 0) + 1, guessed: m.guessed + (known ? 0 : 1) }
  if (worked) next = note(trusts({ ...next, wrongPulls: next.wrongPulls + 1 }, 'priya', -3), `You pulled a lead that was in the right place (${before.devices[device].name}).`, true)
  return next
}

/** Priya's sticky note says restart it. Doing so costs the minutes and fixes nothing. */
export const restart = (m: Morning): Morning => m.restarted || m.got.serverSafe ? m
  : note(spend(trusts({ ...m, restarted: true }, 'priya', -5), 6), 'You restarted the stock server. Six minutes later it was up again, and nothing had changed. The server was not the cause.', true)

/** Lets the clock run until the lorry has gone, for somebody with nothing left to do. */
export function waitForLorry(m: Morning, net: Site): Morning {
  let next = m
  while (!next.gone && !next.ended) next = tick(next, net)
  return next
}

export const signOff = (m: Morning): Morning => m.gone ? { ...note(m, 'You signed off the morning.', true), ended: true } : m

function ending(m: Morning, net: Site) {
  const f = facts(net), aboard = m.gone?.loaded ?? Math.floor(m.loaded), full = aboard >= PARCELS
  const id = m.restarted && !full ? 'end_008'
    : aboard === 0 ? f.allFixed ? 'end_004' : 'end_010'
    : !full ? m.got.byHand ? 'end_006' : m.broken ? 'end_009' : 'end_011'
    : m.officeDown !== null && m.hold ? 'end_007'
    : f.exposed ? 'end_002'
    : f.cameraOnStock ? 'end_005'
    : !f.allFixed ? m.broken ? 'end_009' : 'end_013'
    : m.hold ? 'end_003'
    : m.guessed ? 'end_012' : 'end_001'
  const end = texts.endings.find((e) => e.id === id)!
  // An ending speaks of pulled cables only when some were.
  return !m.moves && 'textNothingPulled' in end ? { ...end, text: end.textNothingPulled as string } : end
}

/** How the morning went: the tasks as the network stands, the lorry, and what each person has to say. */
export function report(m: Morning, net: Site) {
  const aboard = m.gone?.loaded ?? 0
  const lines = [
    { name: 'The lorry', ok: aboard >= PARCELS, detail: m.gone ? `left at ${clock(m.gone.at)} with ${aboard} of ${PARCELS}` : 'is still at the door' },
    ...grade(outage, net).map((r) => ({ name: r.name, ok: r.ok, detail: r.detail })),
    { name: 'Nothing pulled that was working', ok: m.wrongPulls === 0, detail: m.wrongPulls ? `${m.wrongPulls} working lead${m.wrongPulls > 1 ? 's' : ''} pulled` : m.moves ? 'every lead you pulled needed moving' : 'you pulled no leads' },
    { name: 'Traced before moving', ok: m.guessed === 0, detail: m.guessed ? `${m.guessed} moved without knowing where ${m.guessed > 1 ? 'they' : 'it'} ran` : m.moves ? 'you knew where each one ran' : 'you moved no leads' },
    { name: 'Your word', ok: m.broken === 0 && !m.promise, detail: m.broken ? 'a time you gave passed without a word' : m.promise ? `${PEOPLE[m.promise.to].name} is still waiting to hear` : m.kept ? 'kept' : 'you missed no promise' },
  ]
  const after = [
    m.got.byHand && !facts(net).labels && 'One box with a hand-written label went to the wrong town.',
    m.got.paper && 'The pallets counted on paper and the loading list differ by two.',
    m.got.cameraWaits && facts(net).cameraOnStock && 'The camera you let wait is still on the stock network.',
    m.got.newMap && 'A new port map is on the cabinet door.',
    unsaved(net) && 'The switch configuration was not saved, so the next power cut undoes your work.',
  ].filter(Boolean) as string[]
  const people = (['priya', 'dana', 'efua', 'rui'] as Who[]).map((who) => {
    // What they remember comes first from what you made them do, then from how you treated them.
    const good = m.trust[who] >= PEOPLE[who].startingTrust - 10, full = aboard >= PARCELS
    const says = who === 'priya' ? m.officeDown !== null ? '“My screen went dark in the middle of the manifest. Do not do that again.”' : !good ? '“Next time, tell me what is happening before I have to ask.”' : full ? '“The lorry is gone, and it was full. Thank you.”' : '“You told me honestly how things stood. That counts.”'
      : who === 'dana' ? m.got.byHand ? '“My hand still hurts from that marker.”' : !good ? '“Next time, talk to me before you touch my printer.”' : facts(net).labels ? '“The labels are printing again. You can have the good chair at break.”' : '“Still not a single label.”'
      : who === 'efua' ? m.got.paper ? '“Counting pallets on paper. Never again.”' : full ? '“The scanners work and the lorry went out full. Good work.”' : '“I sat on that forklift a long while.”'
      : m.got.driverTold ? '“I was glad to talk to the other driver for you.”' : facts(net).exposed ? '“Your stock page still opens on my phone, you know.”' : good ? '“You were friendly about it. I will be back.”' : '“I have waited in many places. This was one of the longer mornings.”'
    return { name: PEOPLE[who].name, says }
  })
  return { ending: ending(m, net), lines, after, people, log: m.log }
}

/** Kept for a later scenario in this building, in the same shape the other places use. */
export function keepBehind(m: Morning, net: Site) {
  try {
    const open = grade(outage, net).filter((r) => !r.ok).map((r) => r.name)
    const next = { scenario: 'morning', outcome: ending(m, net).title, open, promises: m.promise ? [`${PEOPLE[m.promise.to].name} was to hear by ${clock(m.promise.by)}`] : [], trust: m.trust, portMapRedrawn: !!m.got.newMap }
    const before = JSON.parse(localStorage.getItem('veyralabs.office.warehouse') ?? '[]') as { scenario: string }[]
    localStorage.setItem('veyralabs.office.warehouse', JSON.stringify([...before.filter((l) => l.scenario !== 'morning'), next]))
  } catch { /* A full or closed store only means a later scenario starts fresh. */ }
}
