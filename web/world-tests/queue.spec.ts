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
