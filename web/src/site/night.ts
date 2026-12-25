/**
 * "One good copy": the hall's long shift. A tripped feed and a failed drive at once, each with its own clock.
 * One plain object holds the night; the drive and power state stay in hall.ts and feed.ts, which the room shows.
 * The words (calls, notes, log lines, manual, endings) are data in night-texts.json. Nothing here draws.
 */
import { marks } from './round'
import { fed, feed, FAULTY, SERVERS, type Feed } from './feed'
import { array, FAILED, hall, REBUILD, type Hall } from './hall'
import { CALLS, logs, REPORTS, type Who } from './night-texts'

export type Copy = 'important' | 'all'
/** Which night it is: a failing supply, too much load on feed B, or a spare that lies about what it is. */
export type Kind = 'supply' | 'overload' | 'label'
export const KINDS: Kind[] = ['supply', 'overload', 'label']
export type Errand = 'panel' | 'cage' | 'room'
export type Night = {
  kind: Kind
  /** Seconds since the shift began, not counting time spent reading or on the phone. */
  /** The night's clock: the drive, the breaker, the export and your promises run on this. */
  t: number
  beat?: number
  /** What is left of the surviving drive in the failed drive's mirror, from 100. */
  health: number
  copying: { what: Copy; done: number } | null
  copied: Copy[]
  /** Amps on breaker A4, and for how long it has been over what it can stand. */
  load: number
  over: number
  /** The call ringing now, those waiting behind it, all that have rung, and since when this one has. */
  ringing: string | null
  /** Calls that rang out, which can be returned. */
  missed?: string[]
  waiting: string[]
  rung: string[]
  since: number
  /** What each person thinks of you, and whether anyone was told something untrue. */
  trust: Record<Who, number>
  lied: boolean
  /** Whether you have actually spoken to the shop, not only had it ring. */
  told?: boolean
  /** Whether the mirror was rebuilt while cage 2 hung on one feed. */
  risked: boolean
  /** A time you gave the shop for hearing from you again, and how that went. */
  promise: number | null
  kept: number
  broken: number
  /** The guard's errand, the one wake-up call, the shop's export, and the tag on the bad lead. */
  guard: { back: number; errand: Errand } | null
  errands: Errand[]
  doorUnwatched: boolean
  woken: boolean
  paused: boolean
  tagged: boolean
  /** Paper notes read, and what was ticked in the handover. */
  found: string[]
  handover: string[]
  log: { t: number; text: string; you?: boolean }[]
  /** Amps on A4 and B4, sampled every few seconds, for the desk's graph. */
  trace: [number, number][]
  /** What has been written on the round sheet. */
  round: Record<string, string>
  ended: 'no' | 'handed' | 'lost'
}
export type State = { night: Night; drive: Hall; feed: Feed }

/** A first minute to look round, then the clocks. */
export const CALM = 60
/** A4 is rated 16 A, but held above this for long enough, warm as it is, it trips. */
export const LIMIT = 12
export const EXPORT = 8 * 60
const LIFE = 15 * 60, PARTNER = FAILED.bay ^ 1, ERRAND = 60, PATIENCE = 90
const SECONDS: Record<Copy, number> = { important: 30, all: 150 }
const WEAR: Record<Copy, number> = { important: 10, all: 45 }
const REBUILD_WEAR = 35

export const start = (kind: Kind = 'supply'): State => ({
  night: {
    kind, t: 0, health: 100, copying: null, copied: [], load: 10.7, over: 0, trace: [[10.7, 0]], round: {},
    risked: false, ringing: null, waiting: [], rung: [], since: 0, trust: { customer: 0, oncall: 0, security: 0, dayshift: 0 }, lied: false, promise: null, kept: 0, broken: 0,
    guard: null, errands: [], doorUnwatched: false, woken: false, paused: false, tagged: false, found: [], handover: [], ended: 'no',
    log: [{ t: 0, text: 'Shift starts. B4 is tripped, so cage 2 is on feed A alone. files-02 bay 3 has failed.' }],
  },
  drive: hall(),
  feed: kind === 'overload' ? { ...feed(), supply: 'new', rig: true } : kind === 'label' ? { ...feed(), odd: true } : feed(),
})

/** Seconds that have really gone by. Calls, the guard and the log go by this; `t` stands still while you are on a screen. */
const beat = (night: Night) => night.beat ?? night.t
export const clock = (t: number) => {
  const minutes = 2 * 60 + 50 + Math.floor(t / 60)
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}
const note = (night: Night, text: string, you = false): Night => ({ ...night, log: [...night.log, { t: night.t, text, you }] })
/** A call rings once a night. While another is ringing it waits its turn. */
const ring = (night: Night, id: string): Night => night.rung.includes(id) ? night
  : !night.ringing ? { ...night, rung: [...night.rung, id], ringing: id, since: beat(night) }
  : !night.waiting.length ? { ...night, rung: [...night.rung, id], waiting: [id] }
  // The line is full: the rest leave a message.
  : missedToo(note({ ...night, rung: [...night.rung, id] }, `${CALLS[id].from} left a message: “${CALLS[id].says}”`), id)
/** One missed call for each caller, the newest. */
const missedToo = (night: Night, id: string): Night => ({ ...night, missed: [...(night.missed ?? []).filter((x) => CALLS[x].from !== CALLS[id].from), id] })
const hungUp = (night: Night): Night => ({ ...night, ringing: night.waiting[0] ?? null, waiting: night.waiting.slice(1), since: beat(night) })
const trusts = (night: Night, who: Who, change: number): Night => ({ ...night, trust: { ...night.trust, [who]: night.trust[who] + change } })

export const rebuilding = (s: State) => array(s.drive, FAILED.server, s.night.t * 1000) === 'rebuilding'
/** Whether the file servers' rack and the cage have any power at all: both hang on boards A4 and B4. */
export const dark = (f: Feed) => f.breakers.A4 !== 'on' && f.breakers.B4 !== 'on'
export const redundant = (f: Feed) => SERVERS.every((x) => fed(f, 'a', x) && fed(f, 'b', x))

function amps(night: Night, power: Feed, side: 'A4' | 'B4') {
  if (power.breakers[side] !== 'on') return 0
  const shared = power.breakers[side === 'A4' ? 'B4' : 'A4'] === 'on'
  const exporting = night.t >= EXPORT && !night.paused ? (shared ? 1 : 2) : 0
  return (side === 'A4' ? shared ? 5.4 : 10.7 : shared ? 5.2 : 10.6) + exporting
}

/**
 * One second of the night. On a screen the clock and everything that races it stand still: the drive, the backup, the
 * rebuild, the hot breaker, the export and your promises. Calls and the guard go on. On the phone, nothing rings out.
 */
export function tick(s: State, onScreen = false, onPhone = false): State {
  if (s.night.ended !== 'no') return s
  const passed = onScreen ? 0 : 1
  let night: Night = { ...s.night, t: s.night.t + passed, beat: beat(s.night) + 1 }, drive = s.drive, power = s.feed
  const t = night.t, real = beat(night)
  if (onPhone) night.since = real
  if (real === 8) night = ring(night, 'c_02')
  if (real < CALM) return { night, drive, feed: power }
  if (real === CALM) night = note(night, `Monitoring: breaker A4 now carries all of cage 2, at ${amps(night, power, 'A4')} A of 16. The shop’s sales export starts at ${clock(EXPORT)}.`)
  if (real === CALM + 15) night = ring(night, 'c_03')

  night.load = amps(night, power, 'A4')
  if (real % 5 === 0) night.trace = [...night.trace, [night.load, amps(night, power, 'B4')] as [number, number]].slice(-90)
  if (passed && t === EXPORT) night = note(night, night.paused ? 'The sales export did not start: the shop has it paused.' : night.load > LIMIT ? `The sales export started. A4 is at ${night.load.toFixed(1)} A, and the board smells warm.` : `The sales export started. A4 is at ${night.load.toFixed(1)} A.`)
  night.over = night.load > LIMIT ? night.over + passed : 0
  // The last warning before the cage drops.
  if (passed && night.over === 45) night = note(night, 'A4 has been over 12 A for 45 seconds and is hot. It trips in about 45 seconds unless feed B comes back.')
  if (night.over === 90) {
    power = { ...power, breakers: { ...power.breakers, A4: 'tripped' } }
    night = note(night, 'A4 tripped, because it carried too much for too long.')
    night.over = 0
  }
  if (dark(power) && !dark(s.feed) || dark(power) && real === CALM + 1) {
    power = { ...power, dropped: true }
    night = ring(note(night, 'Cage 2 and the file servers have no power.'), 'c_07')
    if (rebuilding(s)) {
      drive = { ...drive, lost: true, rebuilding: null }
      night = note(night, 'The power went in the middle of the rebuild. The half-written mirror is lost.')
    }
  }

  // The surviving drive: it tires by itself, and reading all of it tires it fast.
  const busy = rebuilding({ night, drive, feed: power })
  // On the overload night the surviving drive is sound.
  if (passed && night.kind !== 'overload' && s.night.health > 0 && !(drive.rebuilding !== null && !busy)) {
    const copying = dark(power) ? null : night.copying
    const wear = 100 / LIFE + (copying ? WEAR[copying.what] / SECONDS[copying.what] : 0) + (busy ? REBUILD_WEAR / (REBUILD / 1000) : 0)
    night.health = Math.max(0, night.health - wear)
    if (s.night.health > 70 && night.health <= 70) night = note(night, 'files-02 log: read error in bay 4, data moved to a spare sector.')
    if (s.night.health > 35 && night.health <= 35) night = ring(note(night, 'files-02 bay 4 is clicking, and the log shows more read errors.'), 'c_22')
    // The last warning before the data goes.
    if (s.night.health > 15 && night.health <= 15 && night.health > 0 && !night.copied.includes('all')) {
      night = note(night, night.copied.includes('important')
        ? 'files-02 bay 4 keeps dropping out. It has about two minutes left. The important folders are copied, the rest is not.'
        : 'files-02 bay 4 keeps dropping out. It has about two minutes left. Nothing is copied yet: at the desk, type backup important. It takes half a minute.')
    }
    if (night.health === 0) {
      drive = { ...drive, lost: true, rebuilding: null, bays: { ...drive.bays, [FAILED.server]: drive.bays[FAILED.server].map((d, i) => i === PARTNER && d ? { ...d, failed: true } : d) } }
      night = note(night, 'The drive in files-02 bay 4 has failed. It held the last good copy of that mirror.')
      night.copying = null
    }
  }
  if (night.copying) {
    if (dark(power)) { night = note(night, 'The backup stopped: no power.'); night.copying = null }
    else {
      const done = night.copying.done + passed / SECONDS[night.copying.what]
      night.copying = { ...night.copying, done }
      if (done >= 1) {
        night.copied = [...night.copied, night.copying.what]
        night = note(night, night.copying.what === 'all' ? 'Backup of everything on files-02 finished.' : 'Backup of the important folders finished.')
        night.copying = null
      }
    }
  }

  // Who rings, and why.
  if (real === 4 * 60 && !redundant(power)) night = ring(night, 'c_13')
  if (night.copying?.what === 'all' && night.copying.done > 0.3) night = ring(night, 'c_25')
  if (busy) night = ring(night, 'c_29')
  if (busy && power.breakers.B4 !== 'on') night.risked = true
  if (night.rung.includes('c_07') && power.breakers.A4 === 'on' && power.breakers.B4 === 'on') night = ring(night, 'c_10')
  if (night.load > LIMIT) night = ring(night, night.paused ? 'c_13' : 'c_05')
  if (power.breakers.A3 !== 'on' || power.breakers.B3 !== 'on') night = ring(night, 'c_17')
  if (power.retrips > 0) night = ring(night, 'c_19')
  if (drive.lost) night = ring(night, 'c_31')
  if (night.lied && (dark(power) || drive.lost || real > 6 * 60 && !redundant(power))) night = ring(night, 'c_40')
  if (night.copied.length && redundant(power) && array(drive, FAILED.server, t * 1000) === 'healthy') night = ring(night, 'c_34')

  if (night.promise !== null && t > night.promise) {
    night = note(trusts({ ...night, promise: null, broken: night.broken + 1 }, 'customer', -10), 'The time you gave the shop has passed, and you have not called.')
    night = ring(night, 'c_46')
  }
  if (night.ringing && real - night.since > PATIENCE) {
    const was = night.ringing
    night = hungUp(note(trusts(night, CALLS[night.ringing].who, -5), `A call from ${CALLS[night.ringing].from} rang out unanswered. They wanted to say: “${CALLS[night.ringing].says}”`))
    night = missedToo(night, was)
  }
  if (night.guard && real >= night.guard.back) {
    const { errand } = night.guard
    night = note({ ...night, guard: null, doorUnwatched: true }, `Oskar, on the radio: “${found(night.kind, errand)}”`)
    night = note(night, 'The east door buzzed while Oskar was away from it. Nobody was there to answer.')
  }
  if (drive.lost && !night.copied.includes('all')) night.ended = 'lost'
  return { night, drive, feed: power }
}

/** What the guard finds where he was sent. Each is something that can also be seen for yourself. */
const found = (kind: Kind, errand: Errand) => errand === 'panel'
  ? 'Panel B door is lukewarm in the top corner. The painted label says B4 is cage 2. The B3 sticker says “cage 2 backup”, but under it in marker: coffee and storage.'
  : errand === 'cage'
  ? kind === 'overload' ? 'Cords look and smell fine to me. There is a yellow box on the cage floor with its fan going, plugged into the orange strip.' : 'The orange cord on shop-02 smells of hot plastic and feels soft near the plug. Its supply has an amber light.'
  : 'Battery room smells of nothing much. One of those cells on the rack is swollen, third shelf.'

export const ERRANDS: Record<Errand, string> = { panel: 'Feel the panel B door and read me the labels', cage: 'Look and smell along the cords in cage 2 (through the mesh)', room: 'Have a look in the power room' }

/** Sends the guard to look at something. It takes a minute, and nobody watches the east door meanwhile. */
export function send(s: State, errand: Errand): State {
  if (s.night.guard || s.night.errands.includes(errand)) return s
  return { ...s, night: note({ ...s.night, guard: { back: beat(s.night) + ERRAND, errand }, errands: [...s.night.errands, errand] }, `You asked Oskar to leave the door and check something.`, true) }
}

/** What the on-call engineer would say to the night as it stands. There is one wake-up call. */
export function advice(s: State): string {
  const { night, drive, feed: power } = s
  const safe = night.copied.length > 0, healthy = array(drive, FAILED.server, night.t * 1000) === 'healthy'
  if (drive.lost) return 'Do not write anything to those drives, and do not restart files-02. Write down what happened and when. I am coming in.'
  if (redundant(power) && healthy) return 'Everything is working, and you woke me for it? Next time, check the board first. Write the report.'
  if (dark(power)) return 'Get the power back first. Find what tripped B4 and unplug it, then switch B4 on, once. You can switch A4 off and on again: it only carried too much.'
  if (!safe && !healthy) return 'First of all, copy the important folders off files-02. It takes half a minute, and after that a mistake costs much less.'
  if (power.breakers.B4 !== 'on') return power.rig ? 'If no lamp in the cage is amber, something else is drawing on feed B. Go and look on the cage floor, unplug it, then switch B4 on.' : 'Read the supply lamps on the B side. Unplug the one with the amber lamp, then switch B4 on, once. Do it before the shop’s export starts, or ask them to hold it.'
  if (!healthy) return 'Before you rebuild, type smart 4 and see how healthy that drive is. The worst case is a power cut during a rebuild, so only start with both feeds up.'
  return 'The files are safe. Now get shop-02 back on two power supplies. Go by the part number on the supply, not by a sticker.'
}
export function wake(s: State): State {
  if (s.night.woken) return s
  const needless = redundant(s.feed) && array(s.drive, FAILED.server, s.night.t * 1000) === 'healthy'
  return { ...s, night: note(trusts({ ...s.night, woken: true }, 'oncall', needless ? -10 : 5), `Tove, woken: “${advice(s)}”`) }
}

/** Ringing the shop yourself. It keeps a promised update, and is the only way to ask them to hold their export. */
export function update(s: State): State {
  let night = s.night
  if (night.promise !== null) night = note(trusts({ ...night, promise: null, kept: night.kept + 1 }, 'customer', 8), 'You rang the shop inside the time you gave them.', true)
  const again = night.rung.includes('c_38')
  const id = night.promise === null && s.night.promise !== null ? 'c_43' : again ? 'c_13' : 'c_38'
  night = night.rung.includes(id) || id !== 'c_43' && redundant(s.feed) ? note(night, 'Maren: “Got it, thank you. Nothing new from my side.”') : ring(night, id)
  return { ...s, night: { ...night, told: true } }
}
export function pause(s: State): State {
  if (s.night.paused || s.night.t >= EXPORT) return s
  let night = { ...s.night, paused: true }
  if (night.lied) night = note(trusts(night, 'customer', -15), 'Maren: “I will hold the export. But an hour ago you told me everything was fine. I am writing that down.”')
  else night = note(trusts({ ...night, told: true }, 'customer', redundant(s.feed) ? -3 : 3), redundant(s.feed) ? 'Maren: “You want it held with both feeds up? All right. Our morning figures will be late.”' : 'Maren: “Held. Tell me when the second feed is back.”')
  return { ...s, night: note(night, 'You asked the shop to pause its sales export.', true) }
}

/** What was done by hand, noted for the log. */
export function did(s: State, drive: Hall, power: Feed): State {
  let night = s.night
  for (const id of Object.keys(power.breakers) as (keyof Feed['breakers'])[]) {
    if (power.breakers[id] !== s.feed.breakers[id]) night = note(night, power.breakers[id] === 'tripped' ? `${id} tripped again as you closed it.` : `You switched ${id} ${power.breakers[id]}.`, true)
  }
  if (power.cords.b[FAULTY] !== s.feed.cords.b[FAULTY]) night = note(night, `You ${power.cords.b[FAULTY] ? 'plugged in' : 'unplugged'} ${FAULTY} cord B.`, true)
  if (power.supply !== s.feed.supply && power.supply === 'new') night = note(night, `You fitted the spare supply to ${FAULTY}.`, true)
  if (power.rig !== s.feed.rig) night = note(night, `You ${power.rig ? 'plugged the test rig back in' : 'unplugged the test rig'}.`, true)
  if (power.supply === 'odd' && s.feed.supply !== 'odd') night = note(night, `You fitted the PS-550B supply to ${FAULTY}. Its lamp stays dark.`, true)
  if (dark(s.feed) && !dark(power)) night = note(night, 'Power is back to cage 2 and the file servers.')
  if (drive.bin.length > s.drive.bin.length) night = note(night, 'You put a drive in the returns bin.', true)
  if (drive.rebuilding !== null && s.drive.rebuilding === null) night = note(night, 'You put a new drive in. The mirror is rebuilding.', true)
  if (drive.pulled > s.drive.pulled) night = note(night, drive.lost ? 'You pulled the only good drive of a mirror.' : 'You pulled a working drive.', true)
  return { night, drive, feed: power }
}

export function backup(s: State, what: Copy): State {
  if (s.night.copying || dark(s.feed) || s.night.health === 0) return s
  return { ...s, night: note({ ...s.night, copying: { what, done: 0 } }, `You started a backup of ${what === 'all' ? 'everything' : 'the important folders'}.`, true) }
}

export const callBack = (s: State, id: string): State =>
  s.night.ringing ? s : { ...s, night: { ...s.night, ringing: id, since: beat(s.night), missed: s.night.missed?.filter((x) => x !== id) } }

export function answer(s: State, which: number): State {
  const id = s.night.ringing
  if (!id) return s
  const call = CALLS[id], reply = call.replies[which]
  let night = trusts(s.night, call.who, reply.trust)
  if (!reply.honest) night = { ...night, lied: true }
  if (reply.promises) night = { ...night, promise: night.t + reply.promises }
  if (call.who === 'customer') night.told = true
  night = note(night, `${call.from}: “${reply.back}”`)
  night = note(night, `You said: “${reply.say}”`, true)
  return { ...s, night: hungUp(night) }
}

export const read = (s: State, id: string): State => s.night.found.includes(id) ? s : { ...s, night: { ...s.night, found: [...s.night.found, id] } }
export const tag = (s: State): State => s.night.tagged ? s : { ...s, night: note({ ...s.night, tagged: true }, 'You tied a red tag on the bad lead.', true) }

/** What can be written for the next shift. Each is either true as things stand, or a claim they will find to be wrong. */
export const CLAIMS: { id: string; text: string; true: (s: State) => boolean }[] = [
  { id: 'fault-supply', text: 'B4 tripped on shop-02’s own supply. Its B lead is the bad one.', true: (s) => s.night.kind !== 'overload' },
  { id: 'fault-rig', text: 'B4 tripped on a test rig left plugged into feed B.', true: (s) => s.night.kind === 'overload' },
  { id: 'one-feed', text: 'shop-02 is still running on one feed.', true: (s) => !redundant(s.feed) },
  { id: 'both-feeds', text: 'Every server has both feeds again.', true: (s) => redundant(s.feed) },
  { id: 'bay4', text: 'files-02 bay 4 is failing. Replace it next.', true: (s) => s.night.kind !== 'overload' },
  { id: 'cell', text: 'A battery cell on the rack is swelling.', true: () => true },
  { id: 'shop-told', text: 'The shop has been told how things stand.', true: (s) => !s.night.lied && !!s.night.told },
]
export const claim = (s: State, id: string): State => ({ ...s, night: { ...s.night, handover: s.night.handover.includes(id) ? s.night.handover.filter((c) => c !== id) : [...s.night.handover, id] } })

export const handOver = (s: State): State => ({ ...s, night: { ...note(s.night, 'You handed over.', true), ended: 'handed' } })

/** Nothing urgent is going on: a place to come back to. */
export const calm = (s: State) => s.night.ended === 'no' && !s.night.copying && !rebuilding(s) && s.night.over === 0 && !dark(s.feed) && s.night.health > 45 && !s.drive.lost
  && !s.drive.hand && !s.feed.hand

/** The one of the written endings that fits best. */
function ending(s: State, healthy: boolean) {
  const { night, drive, feed: power } = s
  const trusted = !night.lied && night.trust.customer >= 0, saved = night.copied.length > 0
  const midRebuild = night.log.some((l) => l.text.startsWith('The power went in the middle'))
  const id = drive.lost
    ? power.dropped && !trusted ? 'r_12' : midRebuild ? 'r_11' : 'r_10'
    : power.dropped ? saved ? 'r_06' : power.retrips > 0 ? 'r_09' : 'r_16'
    : healthy && redundant(power) ? !trusted ? 'r_04' : power.retrips > 0 || night.broken > 0 ? 'r_03' : saved ? night.copied[0] === 'important' ? 'r_02' : 'r_01' : night.risked ? 'r_05' : 'r_17'
    : redundant(power) ? saved ? 'r_15' : 'r_07' : healthy ? 'r_13' : 'r_14'
  return REPORTS[id]
}

/** The shift counts as solved when you hand over with the files whole, the shop never down and both feeds back. */
export function solved({ night, drive, feed: power }: State) {
  return night.ended === 'handed' && !drive.lost && !power.dropped && redundant(power) && array(drive, FAILED.server, night.t * 1000) === 'healthy'
}

/** What the night came to, what the people make of you, and what the next shift will know. */
export function report(s: State) {
  const { night, drive, feed: power } = s
  const state = array(drive, FAILED.server, night.t * 1000), healthy = state === 'healthy'
  const sheet = marks(night.round, power.supply === 'odd' ? 'PS-550B' : power.supply === 'none' ? 'none' : 'PS-550A', drive.bin.length ? `f2-${FAILED.bay + 1}` : undefined)
  const lines = [
    { name: 'The files', ok: !drive.lost && healthy, detail: drive.lost ? night.copied.includes('all') ? 'the mirror was lost, but your full backup has all of it' : night.copied.includes('important') ? 'only the important folders survived' : 'half of files-02 is gone' : healthy ? 'both mirrors whole' : 'still waiting on a drive or a rebuild' },
    { name: 'The shop’s servers', ok: !power.dropped, detail: power.dropped ? 'they went dark' : night.paused ? 'never stopped; their export was held for you' : 'they never stopped' },
    { name: 'Two feeds to every server', ok: redundant(power), detail: redundant(power) ? 'restored' : power.breakers.B4 === 'on' ? `${FAULTY} is still on one feed` : 'feed B is still down' },
    { name: 'The truth', ok: !night.lied && (redundant(power) || !!night.told), detail: night.lied ? 'you told somebody something that was not true' : redundant(power) || night.told ? 'nothing was hidden' : 'the shop was never told that a feed is still missing' },
    { name: 'Promises', ok: night.broken === 0 && night.promise === null, detail: night.broken ? 'a time you gave passed without a word' : night.promise !== null ? `you told the shop they would hear from you by ${clock(night.promise)}, and left without ringing` : night.kept ? 'you rang back when you said you would' : 'you missed no promise' },
    { name: 'No breaker closed onto a fault', ok: power.retrips === 0, detail: power.retrips ? 'B4 tripped again as you switched it on' : 'the fault was removed first' },
    { name: 'The east door', ok: !night.doorUnwatched, detail: night.doorUnwatched ? 'stood unwatched while the guard ran your errand' : 'was watched all night' },
    // On the overload night the fault is a test rig, so there is no lead to mark.
    ...(night.kind === 'overload' ? [] : [{ name: 'The bad lead', ok: night.tagged, detail: night.tagged ? 'tagged, so the next shift can see which one it was' : 'not tagged, so nobody can tell which one it was' }]),
    { name: 'The round sheet', ok: sheet.right === sheet.of, detail: sheet.right === sheet.of ? 'every reading is right' : `${sheet.right} of ${sheet.of} right, ${sheet.of - sheet.filled} left blank` },
    { name: 'Left as found', ok: !drive.door && !power.gate && !power.key, detail: drive.door || power.gate ? 'a door was left open' : power.key ? 'the cage key is still in your pocket' : 'doors shut, key on its hook' },
  ]
  const next = [
    ...CLAIMS.filter((c) => night.handover.includes(c.id)).map((c) => ({ text: c.text, ok: c.true(s), after: c.true(s) ? 'They will act on it.' : 'That is not true. They will lose time finding that out.' })),
    ...CLAIMS.filter((c) => !night.handover.includes(c.id) && c.true(s) && ['one-feed', 'bay4', 'fault-rig', 'fault-supply'].includes(c.id) && !(healthy && c.id === 'bay4' && night.kind === 'overload')).map((c) => ({ text: c.text, ok: false, after: 'You did not write this down, so they will have to find it out themselves.' })),
  ]
  const trust = night.trust
  const people = [
    { name: 'Maren, the shop', says: night.lied ? '“I will be taking this up with your manager.”' : trust.customer > 10 ? '“Thank you. I hope you are on duty the next time something breaks.”' : trust.customer >= 0 ? '“We got through it. Please send me a short report.”' : '“I expected to hear more from you.”' },
    { name: 'Tove, on call', says: !night.woken ? '“Nobody called me. I hope that means it went well.”' : trust.oncall >= 5 ? '“You were right to call me. Do it again when it matters.”' : '“Next time, look at the board before you call me.”' },
    { name: 'Oskar, the guard', says: power.dropped ? '“I saw the lights go red in there. You all right?”' : night.doorUnwatched ? '“I left the door for you, and now I have to explain that to my boss.”' : trust.security > 0 ? '“Good night’s work. Coffee is fresh.”' : '“Quiet round. You know where I am.”' },
  ]
  const hints = [
    drive.lost && !night.copied.includes('important') && 'A backup of the important folders takes half a minute and hardly strains the drive. Made first, it would have saved them.',
    night.kind === 'overload' && (power.retrips > 0 || !redundant(power)) && 'It was not a power supply that tripped B4: the lamp on shop-02 was dark, not amber. It was a test rig on the cage floor, plugged into feed B.',
    night.kind === 'label' && !redundant(power) && 'The supply with the shop’s sticker is a PS-550B, but shop-02 needs a PS-550A. Go by the part number, not by the sticker.',
    night.health < 70 && 'The drive in bay 4 was failing all night. The day shift’s note may not say so, but “smart 4” at the desk showed it.',
    power.dropped && 'A4 could carry cage 2 alone, but not with the shop’s export on top. Getting B4 back, or asking the shop to hold the export, would have kept cage 2 up.',
  ].filter(Boolean) as string[]
  return { ending: ending(s, healthy), lines, next, people, hints, log: night.log }
}

/**
 * What the night leaves behind in the hall, for a later scenario there. The same shape as the world's other offices use
 * (world/legacy.ts on branch world), kept under 'veyralabs.office.hall'. Nothing reads it yet.
 */
export function leftBehind(s: State) {
  const { night, drive, feed: power } = s
  const open = [
    drive.lost && 'files-02 lost its mirror',
    !drive.lost && array(drive, FAILED.server, night.t * 1000) !== 'healthy' && 'files-02 is still running on one drive',
    night.kind !== 'overload' && night.health < 70 && !drive.lost && 'files-02 bay 4 is failing',
    !redundant(power) && `${FAULTY} is still on one feed`,
    night.kind !== 'overload' && !redundant(power) && !night.tagged && 'the lead at fault is not tagged',
    power.gate && 'cage 2 was left open',
    night.paused && 'the shop’s export is still held',
  ].filter(Boolean) as string[]
  const promises = night.promise !== null ? [`Maren was to hear from the night shift by ${clock(night.promise)}`] : []
  return { scenario: 'night-shift', outcome: report(s).ending.title, open, promises, trust: night.trust, told: night.handover, lied: night.lied }
}
export function keepBehind(s: State) {
  try {
    const before = JSON.parse(localStorage.getItem('veyralabs.office.hall') ?? '[]') as { scenario: string }[]
    localStorage.setItem('veyralabs.office.hall', JSON.stringify([...before.filter((l) => l.scenario !== 'night-shift'), leftBehind(s)]))
  } catch { /* A full or closed store only means a later scenario starts fresh. */ }
}

export type Board = { level: 'normal' | 'warning' | 'fault'; rows: [string, string][] }
/** What the big board in the hall shows: only what monitoring can know, so never which lead or why. */
export function board(s: State): Board {
  const { night, drive, feed: power } = s
  const mirror = array(drive, FAILED.server, night.t * 1000), cut = dark(power)
  const level = cut || drive.lost || night.load > LIMIT ? 'fault' : redundant(power) && mirror === 'healthy' ? 'normal' : 'warning'
  return { level, rows: [
    ['Feed A', `${amps(night, power, 'A4').toFixed(1)} A of 16`],
    ['Feed B', power.breakers.B4 === 'on' ? `${amps(night, power, 'B4').toFixed(1)} A of 16` : `B4 ${power.breakers.B4}`],
    ['Cage 2', cut ? 'NO POWER' : redundant(power) ? 'two feeds' : 'one feed only'],
    ['files-02', drive.lost ? 'DATA LOST' : mirror === 'healthy' ? 'mirror whole' : mirror === 'rebuilding' ? 'rebuilding' : 'one drive'],
    ['Export', night.paused ? 'held' : night.t >= EXPORT ? 'running' : `at ${clock(EXPORT)}`],
    ['East door', night.guard ? 'UNWATCHED' : 'watched'],
  ] }
}

/** The background chatter and the machines' own lines for the live log, mixed into what happened. */
export const chatter = (s: State) => logs(s)
