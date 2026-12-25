import { expect, test } from '@playwright/test'
import * as night from '../src/site/night'
import * as morning from '../src/site/morning'

// An hour on a screen, at any point of a job, costs nothing: no deadline moves and nothing that races one does.
test('the morning stands still on a screen', () => {
  const net = morning.site('original')
  let m = morning.start()
  const before = m
  for (let i = 0; i < 900; i++) m = morning.tick(m, net, morning.RATE, true)
  expect([m.t, m.labelled, m.loaded, m.gone, m.ended]).toEqual([before.t, before.labelled, before.loaded, null, false])
  // Nobody speaks of a time that has not come.
  expect(m.rang).toEqual([])
  while (!m.ended) m = morning.tick(m, net)
  expect(m.gone).not.toBeNull()
})

test('the night stands still on a screen, from any moment', () => {
  for (const kind of night.KINDS) {
    let s = night.backup(night.start(kind), 'all')
    for (let i = 0; i < 40; i++) {
      let held = s
      for (let n = 0; n < 900; n++) held = night.tick(held, true)
      const stood = (x: night.State) => [x.night.t, x.night.health, x.night.over, x.night.copying, x.night.copied, x.night.ended, x.feed.breakers, x.drive]
      expect(stood(held), `${kind} after ${s.night.t} s`).toEqual(stood(s))
      for (let n = 0; n < 20; n++) s = night.tick(s)
    }
  }
})

test('calls ring on a screen, and not out while you are on the phone', () => {
  let s = night.start()
  for (let n = 0; n < 200; n++) s = night.tick(s, true, true)
  expect(s.night.ringing).not.toBeNull()
  expect(s.night.missed ?? []).toEqual([])
})

test('no warehouse call comes before its own time on the clock, however long a screen was up', () => {
  const net = morning.site('original')
  let m = morning.start()
  const early = () => m.rang.filter((id) => { const [h, min] = morning.call(id).when.split(':').map(Number); return m.t < morning.at(h, min) })
  for (let i = 0; i < 150; i++) m = morning.tick(m, net, morning.RATE, true)
  expect(early()).toEqual([])
  while (!m.rang.includes('call_017') && !m.ended) m = morning.tick(m, net)
  expect(m.rang).toContain('call_017')
  expect(early()).toEqual([])
})

test('a warehouse call does not ring out while the phone is being read', () => {
  const net = morning.site('original')
  let m = morning.start()
  while (!m.ringing) m = morning.tick(m, net)
  const ringing = m.ringing
  for (let i = 0; i < 300; i++) m = morning.tick(m, net, morning.RATE, true, true)
  expect([m.ringing, m.missed ?? []]).toEqual([ringing, []])
})
