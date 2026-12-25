/** What the hands-on parts of two jobs do to the shared models: no picture needed. */
import { expect, test } from '@playwright/test'
import { incidents } from '../src/secops/incidents'
import { atBay, atShelf, check, cutTie, hall, leadOf, openDoor, plugLead, pullRisk, slackNote, slide, slideRisk, step, toBin } from '../src/site/hall'
import { cable } from '../src/site/model'

const off = incidents.bay.tasks.find((t) => t.name === 'The box is off the network')!

test('pulling the box’s lead in the bay takes it off the network', () => {
  const site = incidents.bay.site()
  expect(off.check(site).ok).toBe(false)
  expect(off.check(cable(site, 'box', 0)).ok).toBe(true)
})

const onNetwork = (site: ReturnType<typeof hall>) => check(site, 0).find((c) => c.name === 'files-02 stayed on the network')!.ok

test('a server slid out with its lead tied short loses the plug, and the job says so', () => {
  const open = openDoor(hall(), true)
  expect(slideRisk(open, 'files-02')).toBeTruthy()
  expect(slackNote(open)).toContain('no slack')
  expect(slackNote(cutTie(open))).toContain('room')
  const out = slide(open, 'files-02')
  expect(leadOf(out)).toMatchObject({ in: false, drops: 1 })
  // It will not reach while the server is out and tied.
  expect(leadOf(plugLead(out)).in).toBe(false)
  expect(step(out, 0)).toContain('off the network')
  const mended = plugLead(cutTie(out))
  expect(leadOf(mended).in).toBe(true)
  expect(onNetwork(mended)).toBe(false)
})

test('cutting the tie first keeps the share up', () => {
  const out = slide(cutTie(openDoor(hall(), true)), 'files-02')
  expect(leadOf(out).in).toBe(true)
  expect(onNetwork(out)).toBe(true)
  // A shift saved before there was a lead counts as one with nothing wrong.
  const old = { ...hall(), lead: undefined }
  expect(onNetwork(old)).toBe(true)
})

// files-02 out on its rails with the failed drive gone from bay 3 and one off the shelf pushed in.
const fitted = (shelf: number) => {
  const open = slide(cutTie(openDoor(hall(), true)), 'files-02')
  return atBay(atShelf(toBin(atBay(open, 'files-02', 2, 0)), shelf), 'files-02', 2, 0)
}

test('a drive the mirror never took in comes out freely', () => {
  const small = fitted(0)
  expect(pullRisk(small, 'files-02', 2)).toBeUndefined()
  expect(atBay(small, 'files-02', 2, 0)).toMatchObject({ pulled: 0, lost: false })
})

test('pulling a working drive still counts', () => {
  const open = slide(cutTie(openDoor(hall(), true)), 'files-02')
  expect(pullRisk(open, 'files-02', 0)).toContain('working')
  expect(atBay(open, 'files-02', 0, 0)).toMatchObject({ pulled: 1 })
  expect(atBay(fitted(2), 'files-02', 2, 0)).toMatchObject({ pulled: 1 })
})
