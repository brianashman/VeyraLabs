/**
 * "One good copy": the hall's long shift. A tripped feed and a failed drive at once, each with its own clock.
 * One plain object holds the night; the drive and power state stay in hall.ts and feed.ts, which the room shows.
 * Nothing here draws. When the shared world is ready this becomes its rules.
 */
import { marks } from './round'
import { fed, feed, FAULTY, SERVERS, type Feed } from './feed'
import { array, FAILED, hall, REBUILD, type Hall } from './hall'

export type Copy = 'important' | 'all'
export type Call = 'slow' | 'dark' | 'status'
/** Which night it is: a failing supply, too much load on feed B, or a spare that lies about what it is. */
export type Kind = 'supply' | 'overload' | 'label'
export const KINDS: Kind[] = ['supply', 'overload', 'label']
export type Night = {
  kind: Kind
  /** Seconds since the shift began, not counting time spent reading or on the phone. */
  t: number
  /** What is left of the surviving drive in the failed drive's mirror, from 100. */
  health: number
  copying: { what: Copy; done: number } | null
  copied: Copy[]
  /** Load on breaker A4 in percent, and for how long it has been over. */
  load: number
  over: number
  ringing: Call | null
  rung: Call[]
  /** What was said on each call that was answered. */
  said: Partial<Record<Call, 'truth' | 'gloss'>>
  log: { t: number; text: string; you?: boolean }[]
  /** Load on A4 and B4, sampled every few seconds, for the desk's graph. */
  trace: [number, number][]
  /** What has been written on the round sheet. */
  round: Record<string, string>
  ended: 'no' | 'handed' | 'lost'
}
export type State = { night: Night; drive: Hall; feed: Feed }

/** A first minute to look round, then the clocks. */
export const CALM = 60
const EXPORT = 8 * 60, LIFE = 15 * 60, PARTNER = FAILED.bay ^ 1
const SECONDS: Record<Copy, number> = { important: 30, all: 150 }
const WEAR: Record<Copy, number> = { important: 10, all: 45 }
const REBUILD_WEAR = 35

export const start = (kind: Kind = 'supply'): State => ({
  night: { kind, t: 0, health: 100, copying: null, copied: [], load: 88, over: 0, trace: [[88, 0]], round: {}, ringing: null, rung: [], said: {}, ended: 'no',
    log: [{ t: 0, text: 'Shift starts. B4 is tripped, so cage 2 is on feed A alone. files-02 bay 3 has failed.' }] },
  drive: hall(),
  feed: kind === 'overload' ? { ...feed(), supply: 'new', rig: true } : kind === 'label' ? { ...feed(), odd: true } : feed(),
})

export const clock = (t: number) => {
  const minutes = 2 * 60 + 50 + Math.floor(t / 60)
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}
const note = (night: Night, text: string, you = false): Night => ({ ...night, log: [...night.log, { t: night.t, text, you }] })
const ring = (night: Night, call: Call): Night => night.rung.includes(call) ? night : { ...night, ringing: call, rung: [...night.rung, call] }

export const rebuilding = (s: State) => array(s.drive, FAILED.server, s.night.t * 1000) === 'rebuilding'
/** Whether the file servers' rack and the cage have any power at all: both hang on boards A4 and B4. */
export const dark = (f: Feed) => f.breakers.A4 !== 'on' && f.breakers.B4 !== 'on'
export const redundant = (f: Feed) => SERVERS.every((x) => fed(f, 'a', x) && fed(f, 'b', x))

/** One second of the night. */
export function tick(s: State): State {
  if (s.night.ended !== 'no') return s
  let night: Night = { ...s.night, t: s.night.t + 1 }, drive = s.drive, power = s.feed
  const t = night.t
  if (t < CALM) return { night, drive, feed: power }
  if (t === CALM) night = note(night, 'Monitoring: A4 is carrying both halves of cage 2, at 88%. The shop’s sales export runs at 02:58.')

  // The load on A4: half when B shares it, more once the export runs.
  night.load = power.breakers.A4 !== 'on' ? 0 : (power.breakers.B4 === 'on' ? 44 : 88) + (t >= EXPORT ? 16 : 0)
  if (t % 5 === 0) night.trace = [...night.trace, [night.load, power.breakers.B4 !== 'on' ? 0 : (power.breakers.A4 === 'on' ? 44 : 88) + (t >= EXPORT ? 16 : 0)] as [number, number]].slice(-90)
  if (t === EXPORT) night = note(night, night.load > 100 ? `The sales export started. A4 is at ${night.load}%: the board smells warm.` : `The sales export started. A4 is at ${night.load}%.`)
  night.over = night.load > 100 ? night.over + 1 : 0
  if (night.over === 90) {
    power = { ...power, breakers: { ...power.breakers, A4: 'tripped' } }
    night = note(night, 'A4 tripped on overload.')
    night.over = 0
  }
  if (dark(power) && !dark(s.feed) || dark(power) && t === CALM + 1) {
    power = { ...power, dropped: true }
    night = ring(note(night, 'Cage 2 and the file servers have no power.'), 'dark')
    if (rebuilding(s)) {
      drive = { ...drive, lost: true, rebuilding: null }
      night = note(night, 'The power went in the middle of the rebuild. The half-written mirror is gone.')
    }
  }

  // The surviving drive: it tires by itself, and reading all of it tires it fast.
  const busy = rebuilding({ night, drive, feed: power })
  // On the overload night the surviving drive is sound.
  if (night.kind !== 'overload' && s.night.health > 0 && !(drive.rebuilding !== null && !busy)) {
    const copying = dark(power) ? null : night.copying
    const wear = 100 / LIFE + (copying ? WEAR[copying.what] / SECONDS[copying.what] : 0) + (busy ? REBUILD_WEAR / (REBUILD / 1000) : 0)
    night.health = Math.max(0, night.health - wear)
    for (const [at, text] of [[70, 'files-02 log: bay 4 read error, sector moved.'], [35, 'files-02 bay 4 is clicking. More read errors.']] as const)
      if (s.night.health > at && night.health <= at) night = note(night, text)
    if (night.health === 0) {
      drive = { ...drive, lost: true, rebuilding: null, bays: { ...drive.bays, [FAILED.server]: drive.bays[FAILED.server].map((d, i) => i === PARTNER && d ? { ...d, failed: true } : d) } }
      night = note(night, 'files-02 bay 4 has died, the last good copy of that mirror.')
      night.copying = null
    }
  }
  if (night.copying) {
    if (dark(power)) { night = note(night, 'The backup stopped: no power.'); night.copying = null }
    else {
      const done = night.copying.done + 1 / SECONDS[night.copying.what]
      night.copying = { ...night.copying, done }
      if (done >= 1) {
        night.copied = [...night.copied, night.copying.what]
        night = note(night, night.copying.what === 'all' ? 'Backup of everything on files-02 finished.' : 'Backup of the important folders finished.')
        night.copying = null
      }
    }
  }
  if (t === 4 * 60 && !redundant(power)) night = ring(night, 'slow')
  if (power.breakers.B4 === 'on' && !redundant(power) && !night.rung.includes('status') && t % 45 === 0) night = ring(night, 'status')
  if (drive.lost && !night.copied.includes('all')) night.ended = 'lost'
  return { night, drive, feed: power }
}

/** What was done by hand, noted for the report. */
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

export const answer = (s: State, how: 'truth' | 'gloss'): State => s.night.ringing
  ? { ...s, night: note({ ...s.night, said: { ...s.night.said, [s.night.ringing]: how }, ringing: null }, how === 'truth' ? 'You told the night contact how things really stand.' : 'You told the night contact everything was fine.', true) }
  : s

export const handOver = (s: State): State => ({ ...s, night: { ...note(s.night, 'You handed over.', true), ended: 'handed' } })

/** Nothing urgent is going on: a place to come back to. */
export const calm = (s: State) => s.night.ended === 'no' && !s.night.copying && !rebuilding(s) && s.night.over === 0 && !dark(s.feed) && s.night.health > 45 && !s.drive.lost
  && !s.drive.hand && !s.feed.hand

/** What the night came to, and what another way would have changed. */
export function report(s: State) {
  const { night, drive, feed: power } = s
  const state = array(drive, FAILED.server, night.t * 1000)
  const sheet = marks(night.round, power.supply === 'odd' ? 'PS-550B' : power.supply === 'none' ? 'none' : 'PS-550A', drive.bin.length ? `f2-${FAILED.bay + 1}` : undefined)
  const lines = [
    { name: 'The files', ok: !drive.lost && state === 'healthy', detail: drive.lost ? night.copied.includes('all') ? 'the mirror was lost, and your full backup has all of it' : night.copied.includes('important') ? 'only the important folders survived' : 'half of files-02 is gone' : state === 'healthy' ? 'both mirrors whole' : 'still waiting on a drive or a rebuild' },
    { name: 'The shop', ok: !power.dropped, detail: power.dropped ? 'their servers went dark' : 'their servers never stopped' },
    { name: 'Two feeds to every server', ok: redundant(power), detail: redundant(power) ? 'restored' : power.breakers.B4 === 'on' ? `${FAULTY} is still on one feed` : 'feed B is still down' },
    { name: 'The night contact heard the truth', ok: Object.values(night.said).every((x) => x === 'truth') && (redundant(power) || night.said.status === 'truth'), detail: Object.values(night.said).includes('gloss') ? 'you said it was fine when it was not' : redundant(power) || night.said.status === 'truth' ? 'nothing was hidden' : 'nobody told them a server is still on one feed' },
    { name: 'No breaker closed onto a fault', ok: power.retrips === 0, detail: power.retrips ? 'B4 tripped again under your hand' : 'the fault was removed first' },
    { name: 'The round sheet', ok: sheet.right === sheet.of, detail: sheet.right === sheet.of ? 'every reading is right' : `${sheet.right} of ${sheet.of} right, ${sheet.of - sheet.filled} left blank` },
    { name: 'Left as found', ok: !drive.door && !power.gate && !power.key, detail: drive.door || power.gate ? 'a door was left open' : power.key ? 'the cage key is still in your pocket' : 'doors shut, key on its hook' },
  ]
  const advice = [
    drive.lost && !night.copied.includes('important') && 'A backup of the important folders takes half a minute and costs the weak drive little. Taken first, it would have saved them.',
    night.kind === 'overload' && (power.retrips > 0 || !redundant(power)) && 'B4 was not tripping on a supply: shop-02’s lamp was dark, not amber. A test rig was drawing on feed B in the cage.',
    night.kind === 'label' && !redundant(power) && 'The supply marked for the shop is a PS-550B. The one in shop-02 is a PS-550A: compare part numbers, not stickers.',
    night.health < 70 && 'Bay 4 was failing all along. The day shift’s note said otherwise; its log and smart readings showed it.',
    power.dropped && 'A4 had room for the night but not for the export. Unplugging shop-02’s cord B and closing B4 takes a minute and halves the load.',
    power.retrips > 0 && 'A breaker that has tripped is telling you something. Find what draws the current before closing it.',
  ].filter(Boolean) as string[]
  return { lines, advice, log: night.log }
}
