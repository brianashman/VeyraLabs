/** The warehouse's network rules that no picture is needed for: the spare lead's loop and what stops it. */
import { expect, test } from '@playwright/test'
import { interfaceTable, run, type Mode } from '../src/cases/warehouse/cli'
import { looped, reaches, storm, type Site } from '../src/site/model'
import * as morning from '../src/site/morning'
import { visitorsApart, warehouse } from '../src/site/warehouse'

const type = (site: Site, ...lines: string[]) => lines.reduce((now, line) => {
  const next = run(now.site, now.mode, line)
  return { site: next.site, mode: next.mode }
}, { site, mode: { at: 'exec' } as Mode }).site

test('a spare lead between two ports of one network floods it until something breaks the loop', () => {
  const site: Site = { ...type(warehouse(), 'conf t', 'int range g0/5-6', 'switchport access vlan 10', 'no shut', 'end'), spare: [5, 6] }
  expect(storm(site)).toBe(10)
  expect(reaches(site, 'printer', 'server')).toBe(false)
  expect(interfaceTable(site)[5]).toContain('connected')
  // Any of these is a right answer: take an end out, shut one side, or turn spanning tree back on.
  for (const fixed of [{ ...site, spare: [5] }, type(site, 'conf t', 'int g0/6', 'shutdown'), type(site, 'conf t', 'spanning-tree vlan 1-4094')]) {
    expect(storm(fixed)).toBeUndefined()
    expect(reaches(fixed, 'printer', 'server')).toBe(true)
  }
})

test('a lead between two different networks makes no storm', () => {
  const site: Site = { ...type(warehouse(), 'conf t', 'int g0/5', 'switchport access vlan 10', 'no shut', 'int g0/8', 'switchport access vlan 20', 'no shut', 'end'), spare: [5, 8] }
  expect(looped(site)).toBeUndefined()
  expect(reaches(site, 'printer', 'server')).toBe(true)
})

test('the visitor check names what a guest can still get to', () => {
  const net = warehouse()
  net.switch!.running.ports[3].vlan = 20
  const found = visitorsApart.check(net)
  expect(found.ok).toBe(false)
  expect(found.seen).toBe('a phone on the guest Wi-Fi can find the label printer')
})

test('the best ending speaks of pulled cables only when some were', () => {
  const gone = { ...morning.start('original'), loaded: morning.PARCELS, gone: { at: 0, loaded: morning.PARCELS, ok: true } }
  const told = (moves: number) => morning.report({ ...gone, moves }, warehouse()).ending
  expect(told(0)).toMatchObject({ title: 'Textbook Morning' })
  expect(told(0).text).not.toContain('pulled')
  expect(told(1).text).toContain('before you pulled it')
})
