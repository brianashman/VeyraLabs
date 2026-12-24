/**
 * Talking with the people of a world. What they say follows the situation and how far they trust the player, and what
 * they remember is a few counts in the world itself, so it is saved, replayed and tested with everything else.
 */
import type { World } from './engine'
import { beaconCalls } from './beaconCalls'
import { calls, lines, people, type Line, type Reply } from './dialogue'

const allCalls = [...calls, ...beaconCalls]

export const trustIn = (w: World, who: string) => w.tally[`trust:${who}`] ?? people[who].trust
export const knows = (w: World, fact: string) => !!w.tally[`knows:${fact}`]
export const learned = (w: World) => Object.values(people).flatMap((p) => Object.entries(p.facts).filter(([id]) => knows(w, id)).map(([, text]) => text))

/** What is going on, most pressing first. The first of these a person has something to say about is what they say. */
function situations(w: World): string[] {
  const server = w.site.devices.rds
  return [
    w.record.some((e) => e.harm === 'failed') && 'dataLost',
    w.holds.inside && 'incidentStarted',
    w.holds.contained && 'incidentContained',
    w.holds.locked && 'accountLocked',
    !!server.isolated && 'serviceDown',
    w.holds.busy && w.holds.reachable && 'serviceSlow',
    w.holds.everyone && 'serverExposed',
    !!w.tally.broke && 'strangeSignIn',
    w.holds.shutOut && 'remoteStaffLockedOut',
    !!w.tally.wasDown && !server.isolated && 'serviceRestored',
  ].filter((s): s is string => !!s)
}

const fitting = (w: World, who: string, when: string) => {
  const trust = trustIn(w, who)
  return lines.filter((l) => l.who === who && l.when === when && trust >= l.min && trust <= l.max)
}

/** What they say when spoken to: about the situation, or hello the first time, or small talk. */
export function greeting(w: World, who: string): Line {
  for (const when of [...situations(w), ...(w.tally[`met:${who}`] ? ['idle'] : ['greeting', 'idle'])]) {
    const found = fitting(w, who, when)
    if (found.length) return found[w.tally[`met:${who}`] ? (w.tally[`met:${who}`] - 1) % found.length : 0]
  }
  return lines.find((l) => l.who === who && l.when === 'greeting')!
}

export const asked = (w: World, who: string, when: 'askAboutServer' | 'askAboutPast') => fitting(w, who, when)[0]

/** What they have not told, once they trust the player enough. */
export function secret(w: World, who: string) {
  const { needs, fact } = people[who].secret
  return trustIn(w, who) >= needs && !knows(w, fact) ? fact : undefined
}

const note = (w: World, change: Record<string, number>): World => ({ ...w, tally: { ...w.tally, ...change } })
export const met = (w: World, who: string) => note(w, { [`met:${who}`]: (w.tally[`met:${who}`] ?? 0) + 1 })
export const tell = (w: World, fact: string) => note(w, { [`knows:${fact}`]: 1 })

/** The player's answer: it moves their trust, and may get something out of them. */
export function reply(w: World, who: string, said: Reply): World {
  return note(w, { [`trust:${who}`]: Math.max(0, Math.min(100, trustIn(w, who) + said.trust)), ...(said.fact ? { [`knows:${said.fact}`]: 1 } : {}) })
}

/** Keeps both sides on the phone: what the player said, and what came back. */
export function converse(w: World, who: string, said: { text: string; followUp?: string }): World {
  const record = [...w.record, { id: w.record.length + 1, at: w.at, kind: 'you' as const, text: said.text, to: people[who].name, cause: [] }]
  if (said.followUp) record.push({ id: record.length + 1, at: w.at, kind: 'people' as const, text: said.followUp, from: people[who].name, answer: true, cause: [] } as (typeof record)[number])
  return { ...w, record }
}

export const answerCall = (w: World, id: string, said: Reply) => {
  const call = allCalls.find((c) => c.id === id)!
  return note(converse(reply(w, call.who, said), call.who, said), { [`answered:${id}`]: 1, [`missed:${id}`]: 0, ...(isCall(call) ? { quietUntil: w.at + QUIET } : {}) })
}

/** Only what the player has to decide now rings the phone. Everything else is a message. */
export const isCall = (c: { id: string; when: string }) => c.id === 'b_start' || c.id === 'b_blame' || ['incidentStarted', 'remoteStaffLockedOut', 'workStopped', 'promiseDue'].includes(c.when)
/** Seconds the phone stays quiet after a call, unless something serious happens. */
const QUIET = 180
/** The calls ringing or waiting on the line, the one that rings first. */
export function onTheLine(w: World) {
  const quiet = w.at < (w.tally.quietUntil ?? 0)
  return ringing(w).filter(({ call }) => isCall(call) && (!quiet || call.id === 'b_start' || ['incidentStarted', 'workStopped'].includes(call.when) || w.tally[`rang:${call.id}`] !== undefined))
}

/** Calls about something going wrong now. They ring before the rest. */
const urgent = ['workStopped', 'serverIsolated', 'strangeSignIn', 'filesMissing', 'promiseDue', 'incidentStarted', 'remoteStaffLockedOut',
  'accountLocked', 'serviceDown', 'serverExposed', 'serviceSlow', 'accountDisabled', 'passwordChanged']
const rank = (c: { id: string; when: string }) => c.id === 'b_start' ? 0 : urgent.includes(c.when) ? 1 : 2

/**
 * Calls still waiting for an answer, the most urgent first and then the longest waiting. Only the first rings and the
 * second waits on the line; the rest are messages that can be answered when there is time.
 */
export const ringing = (w: World) => w.record.flatMap((e) => {
  const call = allCalls.find((c) => c.id === e.rule)
  return call && !w.tally[`answered:${call.id}`] ? [{ call, since: e.at }] : []
}).sort((a, b) => rank(a.call) - rank(b.call) || a.since - b.since)

/**
 * Keeps the messages short: one about something that is no longer so is dropped, and of two from one person, or two
 * with the same complaint, only one stays open. What was said can still be read. Then it notes since when a call rings.
 */
export function arrange(w: World, rules: { id: string; when: string[] }[]): World {
  const tally = { ...w.tally }, heard = new Set<string>(), complaints = new Set<string>()
  // Of several people with the same complaint, the first to ring speaks for them all.
  for (const { call } of ringing(w).sort((a, b) => a.since - b.since)) {
    if (!call.when) continue
    if (complaints.has(call.when)) tally[`answered:${call.id}`] = 1
    complaints.add(call.when)
  }
  const over = (id: string) => rules.find((r) => r.id === id)?.when.some((f) => f.startsWith('!') ? w.holds[f.slice(1)] : !w.holds[f])
  const newestFirst = ringing({ ...w, tally }).sort((a, b) => rank(a.call) - rank(b.call) || b.since - a.since)
  for (const { call } of newestFirst) {
    if (over(call.id) || heard.has(call.who)) tally[`answered:${call.id}`] = 1
    // The first call of all is the job itself, and stands in for nothing else.
    else if (call.id !== 'b_start') heard.add(call.who)
  }
  // A missed call about something that is over, or followed by a newer one from the same person, is let go.
  const callers = new Set<string>()
  for (const call of missedCalls({ ...w, tally }).reverse()) {
    if (over(call.id) || callers.has(call.who)) tally[`missed:${call.id}`] = 0
    callers.add(call.who)
  }
  const [head, ...rest] = onTheLine({ ...w, tally })
  for (const { call } of rest) delete tally[`rang:${call.id}`]
  if (head) tally[`rang:${head.call.id}`] ??= w.at
  return { ...w, tally }
}

/** Calls that rang out, which can still be returned. */
export const missedCalls = (w: World) => w.record.flatMap((e) => w.tally[`missed:${e.rule}`] ? allCalls.filter((c) => c.id === e.rule) : [])

/** A call left ringing too long is noticed. */
export function ignored(w: World): World {
  let next = w
  for (const { call } of onTheLine(w).slice(0, 1)) {
    if (w.at - (w.tally[`rang:${call.id}`] ?? w.at) < 60) continue
    const who = people[call.who], said = fitting(w, call.who, 'playerIgnoredMe')[0]
    next = note(next, { quietUntil: w.at + QUIET, [`answered:${call.id}`]: 1, [`missed:${call.id}`]: 1, [`trust:${call.who}`]: Math.max(0, trustIn(next, call.who) - 5) })
    if (said) next = { ...next, record: [...next.record, { id: next.record.length + 1, at: next.at, kind: 'people', from: who.name, text: said.text, cause: [] }] }
  }
  return next
}
