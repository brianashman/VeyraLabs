/** The phone in the hall and the warehouse, left alone: it never stacks up. */
import { expect, test } from '@playwright/test'
import * as night from '../src/site/night'
import * as morning from '../src/site/morning'
import { CALLS } from '../src/site/night-texts'

const once = (names: string[]) => expect(new Set(names).size).toBe(names.length)

test('warehouse: one call rings, one waits, and each caller has at most one missed call', () => {
  for (const variation of ['original', 'double', 'uplink'] as const) {
    let m = morning.start(variation), missed = 0
    const net = morning.site(variation)
    for (let i = 0; i < 3000 && !m.ended; i++) {
      m = morning.tick(m, net)
      expect(m.waiting.length, variation).toBeLessThanOrEqual(1)
      once((m.missed ?? []).map((id) => morning.call(id).person))
      missed = Math.max(missed, m.missed?.length ?? 0)
    }
    expect(missed, variation).toBeGreaterThan(0)
  }
})

test('hall: one call rings, one waits, and each caller has at most one missed call', () => {
  for (const kind of ['supply', 'overload', 'label'] as const) {
    let s = night.start(kind), missed = 0
    for (let i = 0; i < 3000 && s.night.ended === 'no'; i++) {
      s = night.tick(s)
      expect(s.night.waiting.length, kind).toBeLessThanOrEqual(1)
      once((s.night.missed ?? []).map((id) => CALLS[id].from))
      missed = Math.max(missed, s.night.missed?.length ?? 0)
    }
    expect(missed, kind).toBeGreaterThan(0)
  }
})

test('hall: a shop call that only rang does not count as telling the shop', () => {
  let s = night.start('supply')
  for (let i = 0; i < 400; i++) s = night.tick(s)
  const told = () => night.report(s).next.find((x) => x.text === night.CLAIMS.find((c) => c.id === 'shop-told')!.text)!.ok
  s = night.claim(s, 'shop-told')
  expect(s.night.rung.length).toBeGreaterThan(0)
  expect(told()).toBe(false)
  s = night.update(s)
  if (s.night.ringing) s = night.answer(s, 0)
  expect(told()).toBe(true)
})

test('hall: the overload night has no bad lead to tag', () => {
  const names = (kind: 'supply' | 'overload') => night.report(night.start(kind)).lines.map((l) => l.name)
  expect(names('supply')).toContain('The bad lead')
  expect(names('overload')).not.toContain('The bad lead')
})

test('the line about the truth says what failed it', () => {
  const s = night.start('supply')
  const down = { ...s, feed: { ...s.feed, breakers: { ...s.feed.breakers, B4: 'off' as const } } }
  const truth = (state: typeof s) => night.report(state).lines.find((l) => l.name === 'The truth')!
  expect(truth(down)).toMatchObject({ ok: false, detail: 'the shop was never told that a feed is still missing' })
  expect(truth({ ...down, night: { ...down.night, told: true } })).toMatchObject({ ok: true, detail: 'nothing was hidden' })
})
