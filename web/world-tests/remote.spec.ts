import { setForward } from '../src/site/model'
import { expect, test } from '@playwright/test'
import { asking, run as typed, type Console } from '../src/secops/sim'
import { FAIR, outside, run, step, type World } from '../src/world/engine'
import { answerCall, missedCalls, onTheLine, ringing, trustIn } from '../src/world/people'
import { book, goals, home, overnight, report, start, stranger, tick } from '../src/world/remote'

const seeds = Array.from({ length: 300 }, (_, i) => i + 1)

/** Types a line at one of the room's consoles, as the player would. */
function type(world: World, at: Console, line: string): World {
  const result = typed(at, line, world.site)
  expect(result.out.join(' '), line).not.toMatch(/not recogni[sz]ed/)
  return result.site === world.site ? world : outside(world, book, result.site, `${at}> ${line}`)
}

const until = (world: World, done: (w: World) => boolean, most = 900) => {
  let next = world
  for (let i = 0; i < most && !done(next); i++) next = step(next, book)
  return next
}
const happened = (w: World, harm: string) => w.record.some((e) => e.harm === harm)
const missed = (w: World) => goals(w).filter((g) => !g.ok).map((g) => g.name)

test('a careful player wins on every seed, and nothing bad ever happens', () => {
  for (const seed of seeds) {
    let world = run(start(seed), book, 20)
    world = type(world, 'dc', 'Set-ADDefaultDomainPasswordPolicy -Identity corp.example -LockoutThreshold 5')
    world = type(world, 'fw', `forward 3389 only ${home}`)
    world = overnight(run(world, book, 60))
    expect(missed(world), `seed ${seed}`).toEqual([])
    expect(report(world).outcome, `seed ${seed}`).toBe('safe')
    expect(world.record.some((e) => e.from === 'Ibrahim Lindqvist' && !e.harm)).toBe(true)
  }
})

test('the same seed tells the same story', () => {
  const play = (seed: number) => run(type(start(seed), 'fw', 'forward 3389 any'), book, 700).record
  expect(play(7)).toEqual(play(7))
  expect(new Set(seeds.slice(0, 20).map((s) => JSON.stringify(play(s)))).size).toBeGreaterThan(10)
})

test('opened to everyone and left alone: two warnings and time to act come first, then it fails', () => {
  for (const seed of seeds) {
    const world = run(type(start(seed), 'fw', 'forward 3389 any'), book, 900)
    const first = world.record.find((e) => e.harm)!
    const signs = world.record.filter((e) => e.sign && e.id < first.id)
    expect(signs.length, `seed ${seed}`).toBeGreaterThanOrEqual(2)
    // Four to seven minutes from the first sign to somebody being in, and six to ten to losing everything.
    expect(first.at - signs[0].at, `seed ${seed}`).toBeGreaterThanOrEqual(230)
    expect(first.at - signs[0].at, `seed ${seed}`).toBeLessThanOrEqual(420)
    expect(happened(world, 'failed'), `seed ${seed}`).toBe(true)
    const lost = world.record.find((e) => e.harm === 'failed')!
    expect(lost.at - signs[0].at, `seed ${seed}`).toBeGreaterThanOrEqual(360)
    expect(lost.at - signs[0].at, `seed ${seed}`).toBeLessThanOrEqual(660)
    const told = report(world)
    expect(told.outcome).toBe('failed')
    expect(told.story[0].kind === 'you' || told.story.some((e) => e.kind === 'you'), `seed ${seed}: ${told.story.map((e) => e.text).join(' / ')}`).toBe(true)
    expect(told.advice.length).toBeGreaterThan(0)
  }
})

test('every entry can be traced back to something', () => {
  for (const seed of seeds.slice(0, 50)) {
    const world = run(type(start(seed), 'fw', 'forward 3389 any'), book, 900)
    for (const e of world.record) if (e.kind === 'them' || e.kind === 'people' && e.id > 1) expect(e.cause.every((c) => c >= 1 && c < e.id), `seed ${seed}: ${e.text}`).toBe(true)
  }
})

test('closed again at the first complaint: no break-in', () => {
  for (const seed of seeds) {
    let world = type(start(seed), 'fw', 'forward 3389 any')
    world = until(world, (w) => w.record.some((e) => e.rule === 'slow'))
    world = type(world, 'fw', `forward 3389 only ${home}`)
    world = type(world, 'dc', 'Set-ADAccountPassword it.admin -Reset')
    world = overnight(world)
    expect(missed(world), `seed ${seed}`).toEqual([])
    expect(happened(world, 'incident'), `seed ${seed}`).toBe(false)
  }
})

test('a break-in can be contained if it is caught before the copying ends', () => {
  for (const seed of seeds) {
    let world = type(start(seed), 'fw', 'forward 3389 any')
    world = until(world, (w) => happened(w, 'incident'))
    const who = stranger(world)
    world = type(world, 'fw', `forward 3389 only ${home}`)
    world = type(world, 'fw', `kill ${who}`)
    world = type(world, 'dc', 'Set-ADAccountPassword it.admin -Reset')
    world = overnight(world)
    expect(happened(world, 'failed'), `seed ${seed}`).toBe(false)
    expect(missed(world), `seed ${seed}`).toEqual([])
    expect(report(world).outcome).toBe('incident')
  }
})

test('closing the port does not end a session already open', () => {
  let world = type(start(3), 'fw', 'forward 3389 any')
  world = until(world, (w) => happened(w, 'incident'))
  world = run(type(world, 'fw', 'forward 3389 off'), book, 600)
  expect(happened(world, 'failed')).toBe(true)
})

test('blocking one address while the port is open to everyone does not stop it', () => {
  let world = type(start(5), 'fw', 'forward 3389 any')
  world = until(world, (w) => w.record.some((e) => e.text.includes('wrong passwords')))
  const first = stranger(world)
  world = type(world, 'fw', `block ${first}`)
  world = run(world, book, 60)
  expect(stranger(world)).not.toBe(first)
})

test('left closed: the colleague calls, nobody breaks in, and the job is not done', () => {
  for (const seed of seeds) {
    const world = overnight(start(seed))
    expect(happened(world, 'incident')).toBe(false)
    expect(report(world).outcome).toBe('setback')
    expect(missed(world)).toContain('Ibrahim can work from home')
  }
})

test('locked out by the guessing is a setback, not a break-in', () => {
  for (const seed of seeds) {
    let world = type(start(seed), 'dc', 'Set-ADDefaultDomainPasswordPolicy -Identity corp.example -LockoutThreshold 5')
    world = overnight(type(world, 'fw', 'forward 3389 any'))
    expect(happened(world, 'incident'), `seed ${seed}`).toBe(false)
    expect(happened(world, 'setback'), `seed ${seed}`).toBe(true)
    expect(missed(world)).toContain('Nobody else can reach remote desktop')
  }
})

test('a comeback: cut the server off, keep the log, change the password, put it back', () => {
  for (const seed of seeds) {
    let world = type(start(seed), 'fw', 'forward 3389 any')
    world = until(world, (w) => happened(w, 'incident'))
    world = type(world, 'rds', 'wevtutil epl Security E:\\evidence\\sec.evtx')
    world = type(world, 'fw', 'isolate STO-RDS01')
    world = type(world, 'dc', 'Set-ADAccountPassword it.admin -Reset')
    world = type(world, 'fw', `forward 3389 only ${home}`)
    world = run(world, book, 20)
    world = type(world, 'fw', 'restore STO-RDS01')
    world = overnight(world)
    expect(missed(world), `seed ${seed}`).toEqual([])
    expect(report(world).contained, `seed ${seed}`).toBe(true)
  }
})

test('a disabled account does not end the session already open', () => {
  let world = type(start(4), 'fw', 'forward 3389 any')
  world = until(world, (w) => happened(w, 'incident'))
  world = run(type(world, 'dc', 'Disable-ADAccount it.admin'), book, 600)
  expect(happened(world, 'failed')).toBe(true)
})

/** The port opened to everyone, and left until something needs the player: the phone rings. */
const untilRung = (seed: number) => {
  let w = tick(start(seed))
  w = outside(w, book, setForward(w.site, 3389, 'any'), 'opened to everyone')
  for (let i = 0; i < 900 && !onTheLine(w).length; i++) w = tick(w)
  return w
}

test('people ring, can be answered, and notice when they are not', () => {
  let world = untilRung(9)
  const [first] = onTheLine(world)
  expect(first).toBeDefined()
  const who = first.call.who, before = trustIn(world, who)
  expect(trustIn(answerCall(world, first.call.id, first.call.replies[0]), who)).toBeGreaterThanOrEqual(before)
  for (let i = 0; i < 80; i++) world = tick(world)
  expect(trustIn(world, who)).toBeLessThan(before)
})

test('messages never ring, and a call rings only for a decision', () => {
  for (let seed = 1; seed <= 20; seed++) {
    let w = start(seed)
    for (let i = 0; i < 600; i++) w = tick(w)
    // The port stayed closed: whatever was said was not worth ringing for.
    expect(onTheLine(w), `seed ${seed}`).toEqual([])
    expect(missedCalls(w)).toEqual([])
  }
})

test('let every call ring out: each stays readable and can be returned', () => {
  for (let seed = 1; seed <= 20; seed++) {
    let w = untilRung(seed)
    for (let i = 0; i < 70; i++) w = tick(w)
    const missed = missedCalls(w)
    expect(missed.length, `seed ${seed}`).toBeGreaterThan(0)
    for (const call of missed) {
      expect(w.record.some((e) => e.rule === call.id && e.text === call.text)).toBe(true)
      w = answerCall(w, call.id, call.replies[0])
    }
    expect(missedCalls(w)).toHaveLength(0)
  }
})

// Forty seeds in four tests, so that they run side by side: in one they were longer than all the others together.
for (const from of [1, 11, 21, 31]) {
  test(`the phone never stacks up: one call rings, one waits, and no caller is in the queue twice, seeds ${from} to ${from + 9}`, () => {
    for (let seed = from; seed < from + 10; seed++) {
      let w = start(seed)
      for (let i = 0; i < 400; i++) {
        w = tick(w)
        const callers = ringing(w).filter((c) => c.call.id !== 'b_start').map((c) => c.call.who)
        expect(new Set(callers).size, `seed ${seed}`).toBe(callers.length)
        expect(Object.keys(w.tally).filter((k) => k.startsWith('rang:') && !w.tally[`answered:${k.slice(5)}`]).length).toBeLessThanOrEqual(1)
      }
    }
  })
}

test('on a screen the intruder goes on, the ending waits, and a moment is left after it closes', () => {
  for (let seed = 1; seed <= 10; seed++) {
    let w = outside(start(seed), book, setForward(start(seed).site, 3389, 'any'), 'opened to everyone')
    for (let i = 0; i < 1500; i++) w = tick(w, true)
    expect([happened(w, 'failed'), w.tally.copied, w.tally.held], `seed ${seed}`).toEqual([false, 80, 1])
    for (let i = 1; i < FAIR; i++) w = tick(w)
    expect(happened(w, 'failed'), `seed ${seed}`).toBe(false)
    expect(happened(tick(w), 'failed'), `seed ${seed}`).toBe(true)
  }
})

test('the password policy asks for the domain when it is left out', () => {
  const site = start(seeds[0]).site
  const first = typed('dc', 'Set-ADDefaultDomainPasswordPolicy -LockoutThreshold 5', site)
  expect(first.site.lockout).toBeUndefined()
  const log = ['PS DC> Set-ADDefaultDomainPasswordPolicy -LockoutThreshold 5', ...first.out]
  const asked = asking('dc', log)
  expect(asked).toBe('Set-ADDefaultDomainPasswordPolicy -LockoutThreshold 5')
  expect(typed('dc', 'corp.example', site, asked).site.lockout).toBe(5)
  expect(typed('dc', '', site, asked).out.join()).toContain('Identity')
  expect(typed('dc', 'Set-ADDefaultDomainPasswordPolicy wrong.example -LockoutThreshold 5', site).out.join()).toContain('Cannot find an object')
})
