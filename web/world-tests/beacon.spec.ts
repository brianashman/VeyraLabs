/** "The server that calls out" played over many seeds, with no drawing. */
import { expect, test } from '@playwright/test'
import { run as typed, type Console } from '../src/secops/sim'
import { aftermath, answer, book, ring, ending, finish, goals, handle, judge, report, say, shadow, start, stillWeak, surprise, talkLine, tick, used, way, ways, type Thing } from '../src/world/beacon'
import type { Way } from '../src/world/callsOutText'
import { leftBehind, remember } from '../src/world/legacy'
import { missedCalls, trustIn } from '../src/world/people'
import { outside, step, type World } from '../src/world/engine'
import type { Site } from '../src/site/model'

const seeds = Array.from({ length: 200 }, (_, i) => i * 13 + 5)
const act = (w: World, site: Site, what: string) => outside(w, book, site, what)
const type = (w: World, at: Console, line: string) => act(w, typed(at, line, w.site).site, `${at}: ${line}`)
const wait = (w: World, seconds: number) => { let next = w; for (let i = 0; i < seconds; i++) next = step(next, book); return next }
const until = (w: World, done: (w: World) => boolean, most = 2400) => { let next = w; for (let i = 0; i < most && !done(next); i++) next = step(next, book); return next }
const gear = (w: World, change: Partial<NonNullable<Site['gear']>>) => act(w, { ...w.site, gear: { ...w.site.gear!, ...change } }, 'hands')
const lead = (w: World, on: boolean) => act(w, { ...w.site, devices: { ...w.site.devices, rds: { ...w.site.devices.rds, isolated: !on, sessions: on ? w.site.devices.rds.sessions : [] } }, gear: { ...w.site.gear!, lead: on ? 'in' : 'out' } }, 'lead')
const missed = (w: World) => goals(w).filter((g) => !g.ok).map((g) => g.name)

/** Cut everything, keep evidence, clean up, rebuild from a backup that was looked through, and put it back. */
function careful(w: World) {
  let next = lead(w, false)
  next = type(next, 'rds', 'wevtutil epl Security E:\\sec.evtx')
  next = gear(next, { imager: 'server' })
  next = until(next, (x) => x.site.gear!.imager === 'copied', 90)
  next = gear(next, { imager: 'locker' })
  next = type(next, 'dc', `Set-ADAccountPassword ${used[way(w.seed)]} -Reset`)
  if (next.site.accounts[shadow]) next = type(next, 'dc', `Remove-ADUser ${shadow}`)
  next = type(next, 'fw', 'forward 3389 only 192.0.2.61')
  for (const drive of ['sunday', 'friday'] as const) {
    next = gear(next, { drives: { friday: 'shelf', sunday: 'shelf', [drive]: 'server' } })
    next = type(next, 'rds', 'Test-Backup')
    if (!next.site.gear!.infected.includes(drive)) break
  }
  next = type(next, 'rds', 'Restore-Backup')
  return lead(next, true)
}

test('cutting early and doing the work wins on every seed', () => {
  for (const seed of seeds) {
    let w = wait(start(seed), 600)
    w = careful(w)
    w = wait(w, 120)
    expect(missed(w), `seed ${seed}`).toEqual([])
    expect(report(w).outcome, `seed ${seed}`).toBe('safe')
  }
})

test('left alone, nothing moves for a quarter of an hour, then it takes about seven minutes to lose everything', () => {
  for (const seed of seeds) {
    const w = until(start(seed), (x) => x.record.some((e) => e.harm === 'failed'), 3000)
    const noticed = w.record.find((e) => e.rule === 'impatient')!
    const lost = w.record.find((e) => e.harm === 'failed')!
    expect(noticed.at, `seed ${seed}`).toBeGreaterThanOrEqual(950)
    expect(lost.at - noticed.at, `seed ${seed}`).toBeGreaterThanOrEqual(420)
    expect(lost.at - noticed.at, `seed ${seed}`).toBeLessThanOrEqual(660)
    expect(w.record.filter((e) => e.sign && e.at < w.record.find((x) => x.harm)!.at).length, `seed ${seed}`).toBeGreaterThanOrEqual(2)
  }
})

test('a half measure tips them off, and they dig in and come back', () => {
  for (const seed of seeds) {
    let w = wait(start(seed), 120)
    w = type(w, 'rds', 'Stop-Process -Name winhealth')
    w = wait(w, 300)
    expect(w.record.some((e) => e.rule === 'stirred'), `seed ${seed}`).toBe(true)
    expect(w.record.some((e) => e.rule === 'restart'), `seed ${seed}`).toBe(true)
    expect(w.record.some((e) => e.rule === 'dig'), `seed ${seed}`).toBe(true)
    expect(!!w.site.accounts[shadow], `seed ${seed}`).toBe(surprise(seed) === 'account')
    // Still recoverable.
    w = careful(w)
    w = type(w, 'rds', 'Unregister-ScheduledTask WinHealthUpdate')
    expect(missed(w).filter((m) => m !== 'Client files stayed in the building'), `seed ${seed}`).toEqual([])
  }
})

test('rebuilding from the backup that already has the program in it does not clean the server', () => {
  const seed = seeds.find((s) => surprise(s) === 'backup')!
  let w = lead(wait(start(seed), 60), false)
  w = gear(w, { drives: { friday: 'shelf', sunday: 'server' } })
  w = type(w, 'rds', 'Restore-Backup')
  expect(missed(w)).toContain('The program is gone and cannot come back')
  expect(missed(w)).toContain('The server is restored from a backup you checked')
})

const of = (how: Way) => seeds.find((x) => way(x) === how)!

test('the seeds use all three ways in, and only the used account signed in on Saturday', () => {
  for (const how of ways) {
    const w = start(of(how))
    const inside = w.site.events.filter((e) => e.kind === 'signin' && e.source?.startsWith('203.') || e.kind === 'signin' && e.source?.startsWith('198.'))
    expect(inside.map((e) => e.user), how).toEqual([used[how]])
  }
})

test('a statement needs the paper and the record, and only what was used is true', () => {
  const papersFor = ['paper_fwd_p1', 'paper_mail_p1', 'paper_con_p1']
  for (const [how, id] of [['forward', 'stmt_01'], ['mailed_password', 'stmt_06'], ['contractor_account', 'stmt_11']] as const) {
    const w = start(of(how))
    const signin = w.site.events.find((e) => e.kind === 'signin' && e.user === used[how] && !e.source!.startsWith('10.') && e.source !== '192.0.2.50')!
    expect(judge(w, [id], { pins: [signin], found: papersFor })[0].right, how).toBe(true)
    expect(judge(w, [id], { pins: [signin], found: [] })[0].right, how).toBe(false)
    expect(judge(w, [id], { pins: [], found: papersFor })[0].right, how).toBe(false)
    for (const other of ['stmt_01', 'stmt_06', 'stmt_11'].filter((x) => x !== id)) expect(judge(w, [other], { pins: [signin], found: papersFor })[0].right, how).toBe(false)
  }
})

test('blame is never backed, and there is an ending for winning, for blaming and for watching too long', () => {
  const seed = of('contractor_account')
  const won = careful(wait(start(seed), 100))
  const all = won.site.events
  const pins = all.filter((e) => e.kind === 'signin' || e.kind === 'dns')
  const proof = { pins, found: ['paper_con_p1', 'paper_con_p2', 'paper_any_07', 'paper_any_12'] }
  const good = judge(won, ['stmt_11', 'stmt_12', 'stmt_15'], proof)
  expect(good.map((x) => x.right)).toEqual([true, true, true])
  expect(ending(won, good).id).toBe('end_01')
  const unfair = judge(won, ['stmt_17', 'stmt_11', 'stmt_15'], proof)
  expect(unfair.find((x) => x.id === 'stmt_17')!.right).toBe(false)
  expect(ending(won, unfair).id).toBe('end_03')
  expect(ending(until(start(seed), (x) => x.record.some((e) => e.harm === 'failed'), 3000), []).id).toBe('end_10')
  expect(stillWeak(won).length).toBeGreaterThan(0)
})

test('every person has something to say in every phase and way, and calls ring for what happens', () => {
  for (const how of ways) for (const who of ['elena', 'ibrahim', 'marcus', 'morgan', 'devon']) expect(talkLine(start(of(how)), who).text.length).toBeGreaterThan(10)
  let w = lead(wait(start(of('forward')), 30), false)
  w = wait(w, 200)
  expect(w.record.some((e) => e.rule === 'call_01')).toBe(true)
  expect(w.record.some((e) => e.rule === 'call_02')).toBe(true)
})

test('the same seed tells the same story, and ending the shift settles it', () => {
  expect(finish(start(8)).record).toEqual(finish(start(8)).record)
  for (let w = start(8), i = 0; i < 3; i++) expect(tick(w).at).toBe(1)
})

/** The same clean-up done with the hands' own rules. */
function byHand(w: World, ...things: Thing[]) {
  let next = w
  for (const thing of things) {
    const done = handle(next.site, thing)
    expect(done.why, thing).toBeUndefined()
    next = act(next, done.site!, thing)
  }
  return next
}

test('the whole clean-up can be done by hand', () => {
  let w = wait(start(21), 60)
  w = byHand(w, 'lead', 'imager', 'bay')
  expect(handle(w.site, 'bay').why).toContain('Still copying')
  w = until(w, (x) => x.site.gear!.imager === 'copied', 90)
  w = byHand(w, 'bay', 'locker', 'friday', 'bay')
  w = type(type(w, 'rds', 'Test-Backup'), 'rds', 'Restore-Backup')
  w = byHand(w, 'bay', 'friday', 'lead')
  w = type(type(w, 'dc', `Disable-ADAccount ${used[way(21)]}`), 'fw', 'forward 3389 only 192.0.2.61')
  expect(missed(w)).toEqual([])
  expect(handle(w.site, 'bay').why).toBeDefined()
})

test('blaming Marcus loses Marcus, and standing by the evidence wins him', () => {
  let w = until(act(start(3), start(3).site, 'looked'), () => false, 0)
  w = { ...w, tally: { ...w.tally, looked: 1 } }
  w = until(w, (x) => x.record.some((e) => e.rule === 'b_blame'), 600)
  const before = trustIn(w, 'marcus')
  const blamed = wait(answer(w, 'b_blame', 1), 100), stood = wait(answer(w, 'b_blame', 2), 100)
  expect(trustIn(blamed, 'marcus')).toBeLessThan(before)
  expect(trustIn(stood, 'marcus')).toBeGreaterThan(before)
  expect(blamed.record.some((e) => e.rule === 'call_17' || e.rule === 'call_16')).toBe(true)
    const left = leftBehind('beacon', blamed, 'safe', ['port open'])
  expect(left.trust.marcus).toBeLessThan(before)
  expect(remember([left], leftBehind('beacon', stood, 'safe', []))).toHaveLength(1)
})

test('a promise to warn is kept by ringing first, and broken by not', () => {
  const made = answer(wait(start(9), 20), 'b_start', 0)
  const cut = (w: World) => { let next = lead(w, false); for (let i = 0; i < 40; i++) next = tick(next); return next }
  const kept = cut(ring(made, 'elena')), broke = cut(made)
  expect(trustIn(kept, 'elena')).toBeGreaterThan(trustIn(broke, 'elena'))
  expect(kept.record.some((e) => e.rule === 'b_kept')).toBe(true)
  expect(broke.record.some((e) => e.rule === 'b_broke')).toBe(true)
  expect(broke.tally.atDoor).toBe(1)
  expect(aftermath(broke).join(' ')).toContain('did not')
})

test('ringing Ibrahim only counts once it is safe', () => {
  let w = answer(start(9), 'b_ibrahim', 0)
  expect(ring(w, 'ibrahim').tally.pIbrahim).toBe(1)
  w = ring(careful(w), 'ibrahim')
  expect(w.tally.pIbrahim).toBe(2)
})

test('a call left ringing has its result', () => {
  let w = lead(wait(start(9), 20), false)
  for (let i = 0; i < 200; i++) w = tick(w)
  expect(w.record.some((e) => e.text.includes('coming over to see for myself'))).toBe(true)
})

test('let every call ring out: each stays readable and can be returned', () => {
  let w = lead(wait(start(9), 20), false)
  for (let i = 0; i < 600; i++) w = tick(w)
  const missed = missedCalls(w)
  expect(missed.length).toBeGreaterThan(0)
  for (const call of missed) {
    expect(w.record.some((e) => e.rule === call.id && e.text === call.text)).toBe(true)
    w = answer(w, call.id, 0)
  }
  expect(missedCalls(w)).toHaveLength(0)
})

const hands = (w: World, thing: Thing) => act(w, handle(w.site, thing).site!, thing)

test('a server with its cable out stays out of reach, whatever is typed', () => {
  for (const seed of seeds) {
    let w = wait(type(wait(start(seed), 120), 'rds', 'Stop-Process -Name winhealth'), 100)
    w = hands(w, 'lead')
    w = type(w, 'fw', `restore ${w.site.devices.rds.name}`)
    const before = w.record.length
    w = wait(w, 300)
    expect(w.record.slice(before).filter((e) => e.rule === 'signBack' || e.rule === 'copy'), `seed ${seed}`).toEqual([])
  }
})

test('plugging the cable back in does not undo a typed isolation', () => {
  let w = type(start(seeds[0]), 'fw', 'isolate STO-RDS01')
  w = hands(hands(w, 'lead'), 'lead')
  expect(w.site.devices.rds.isolated).toBe(true)
  w = type(w, 'fw', 'restore STO-RDS01')
  expect(w.site.devices.rds.isolated).toBe(false)
})

test('a new password shuts the account they made, as it does the one they used', () => {
  const seed = seeds.find((s) => surprise(s) === 'account')!
  let w = type(wait(start(seed), 120), 'rds', 'Stop-Process -Name winhealth')
  w = until(w, (x) => !!x.site.accounts[shadow], 300)
  for (const name of [used[way(seed)], shadow]) w = type(w, 'dc', `Set-ADAccountPassword ${name} -Reset`)
  // Their open session ends; the port stays open to anyone.
  w = hands(hands(w, 'lead'), 'lead')
  const before = w.record.length
  w = wait(w, 200)
  expect(w.record.slice(before).filter((e) => e.rule === 'signBack')).toEqual([])
  expect(report(w).advice.join(' ')).toContain(shadow)
})

test('only an offer to get back to somebody is remembered as a promise', () => {
  const said = (text: string) => !!say(start(seeds[0]), 'elena', { text, trust: 0 }).tally.promised
  expect(said('I\'ll check the logs before blaming anyone.')).toBe(false)
  expect(said('I\'ll lay out only what the logs prove.')).toBe(false)
  expect(said('I\'ll warn you before any change.')).toBe(true)
  expect(said('Yes, briefly. I\'ll tell you when it is back.')).toBe(true)
  expect(said('Give me five minutes to restore it.')).toBe(true)
})
