import { expect, test } from '@playwright/test'
import { run as typed, type Console } from '../src/secops/sim'
import { outside, run, step, type World } from '../src/world/engine'
import { book, goals, home, overnight, report, start, stranger } from '../src/world/remote'

const seeds = Array.from({ length: 300 }, (_, i) => i + 1)

/** Types a line at one of the room's consoles, as the player would. */
function type(world: World, at: Console, line: string): World {
  const result = typed(at, line, world.site)
  expect(result.out.join(' '), line).not.toContain('not recognised')
  return result.site === world.site ? world : outside(world, book, result.site, `${at}> ${line}`)
}

const until = (world: World, done: (w: World) => boolean, most = 600) => {
  let next = world
  for (let i = 0; i < most && !done(next); i++) next = step(next, book)
  return next
}
const happened = (w: World, harm: string) => w.record.some((e) => e.harm === harm)
const missed = (w: World) => goals(w).filter((g) => !g.ok).map((g) => g.name)

test('a careful player wins on every seed, and nothing bad ever happens', () => {
  for (const seed of seeds) {
    let world = run(start(seed), book, 20)
    world = type(world, 'dc', 'Set-ADDefaultDomainPasswordPolicy -LockoutThreshold 5')
    world = type(world, 'fw', `forward 3389 only ${home}`)
    world = overnight(run(world, book, 60))
    expect(missed(world), `seed ${seed}`).toEqual([])
    expect(report(world).outcome, `seed ${seed}`).toBe('safe')
    expect(world.record.some((e) => e.from === 'Ibrahim Lindqvist' && !e.harm)).toBe(true)
  }
})

test('the same seed tells the same story', () => {
  const play = (seed: number) => run(type(start(seed), 'fw', 'forward 3389 any'), book, 400).record
  expect(play(7)).toEqual(play(7))
  expect(new Set(seeds.slice(0, 20).map((s) => JSON.stringify(play(s)))).size).toBeGreaterThan(10)
})

test('opened to everyone and left alone: two warnings and time to act come first, then it fails', () => {
  for (const seed of seeds) {
    const world = run(type(start(seed), 'fw', 'forward 3389 any'), book, 600)
    const first = world.record.find((e) => e.harm)!
    const signs = world.record.filter((e) => e.sign && e.id < first.id)
    expect(signs.length, `seed ${seed}`).toBeGreaterThanOrEqual(2)
    expect(first.at - signs[0].at, `seed ${seed}`).toBeGreaterThanOrEqual(30)
    expect(happened(world, 'failed'), `seed ${seed}`).toBe(true)
    const told = report(world)
    expect(told.outcome).toBe('failed')
    expect(told.story[0].kind === 'you' || told.story.some((e) => e.kind === 'you'), `seed ${seed}: ${told.story.map((e) => e.text).join(' / ')}`).toBe(true)
    expect(told.advice.length).toBeGreaterThan(0)
  }
})

test('every entry can be traced back to something', () => {
  for (const seed of seeds.slice(0, 50)) {
    const world = run(type(start(seed), 'fw', 'forward 3389 any'), book, 600)
    for (const e of world.record) if (e.kind === 'them' || e.kind === 'people' && e.id > 1) expect(e.cause.every((c) => c >= 1 && c < e.id), `seed ${seed}: ${e.text}`).toBe(true)
  }
})

test('closed again at the first complaint: no break-in', () => {
  for (const seed of seeds) {
    let world = type(start(seed), 'fw', 'forward 3389 any')
    world = until(world, (w) => w.record.some((e) => e.from === 'Office manager'))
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
  world = run(type(world, 'fw', 'forward 3389 off'), book, 200)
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
    let world = type(start(seed), 'dc', 'Set-ADDefaultDomainPasswordPolicy -LockoutThreshold 5')
    world = overnight(type(world, 'fw', 'forward 3389 any'))
    expect(happened(world, 'incident'), `seed ${seed}`).toBe(false)
    expect(happened(world, 'setback'), `seed ${seed}`).toBe(true)
    expect(missed(world)).toContain('Nobody else can reach remote desktop')
  }
})
