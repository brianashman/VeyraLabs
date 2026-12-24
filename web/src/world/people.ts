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

export const answerCall = (w: World, id: string, said: Reply) => note(reply(w, allCalls.find((c) => c.id === id)!.who, said), { [`answered:${id}`]: 1, [`missed:${id}`]: 0 })

/** Calls still waiting for an answer. */
export const ringing = (w: World) => w.record.flatMap((e) => {
  const call = allCalls.find((c) => c.id === e.rule)
  return call && !w.tally[`answered:${call.id}`] ? [{ call, since: e.at }] : []
})

/** Calls that rang out, which can still be returned. */
export const missedCalls = (w: World) => allCalls.filter((c) => w.tally[`missed:${c.id}`])

/** A call left ringing too long is noticed. */
export function ignored(w: World): World {
  let next = w
  for (const { call, since } of ringing(w)) {
    if (w.at - since < 60) continue
    const who = people[call.who], said = fitting(w, call.who, 'playerIgnoredMe')[0]
    next = note(next, { [`answered:${call.id}`]: 1, [`missed:${call.id}`]: 1, [`trust:${call.who}`]: Math.max(0, trustIn(next, call.who) - 5) })
    if (said) next = { ...next, record: [...next.record, { id: next.record.length + 1, at: next.at, kind: 'people', from: who.name, text: said.text, cause: [] }] }
  }
  return next
}
