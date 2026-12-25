import { expect, test } from '@playwright/test'
import { note, newLog, worthSaving } from '../src/cases/told'
import { bringBack } from '../src/lib/kept'

const items = new Map<string, string>()
globalThis.localStorage = { getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => void items.set(k, v) } as Storage

const report = (id: string, day: number) => ({ id, when: `2026-12-${day}T10:00:00Z`, job: id, title: id })

test('an import joins the reports, lets a finished job beat a started one, and counts what it left', () => {
  items.set('veyralabs.reports', JSON.stringify([report('here', 20)]))
  items.set('veyralabs.progress.starter', 'started')
  items.set('veyralabs.case.starter', '[]')
  items.set('veyralabs.case.account', '["note"]')

  const did = bringBack({
    'veyralabs.reports': JSON.stringify([report('one', 21), report('two', 19)]),
    'veyralabs.progress.starter': 'done',
    'veyralabs.case.starter': '["phone"]',
    'veyralabs.case.account': '["ticket"]',
  })

  expect((JSON.parse(items.get('veyralabs.reports')!) as { id: string }[]).map((r) => r.id)).toEqual(['one', 'here', 'two'])
  expect(items.get('veyralabs.progress.starter')).toBe('done')
  expect(items.get('veyralabs.case.starter')).toBe('["phone"]')
  expect(items.get('veyralabs.case.account')).toBe('["note"]')
  expect(did).toEqual({ added: 4, kept: 1, full: 0 })

  // A list that is full keeps its own and says how many did not fit.
  const more = Array.from({ length: 25 }, (_, i) => report(`r${i}`, 10))
  expect(bringBack({ 'veyralabs.reports': JSON.stringify(more) })).toEqual({ added: 17, kept: 0, full: 8 })
  expect(items.get('veyralabs.reports')).toContain('"here"')
})

test('a job that was only opened keeps no log, so an import brings its whole record', () => {
  items.clear()
  // A message arriving by itself is noted, and is still not the player doing anything.
  const opened = note(newLog('share', undefined), 'Ana: it still will not save')
  expect(worthSaving(opened, false, 0, false)).toBe(false)
  expect(worthSaving(opened, false, 1, false)).toBe(true)
  expect(worthSaving(opened, true, 0, false)).toBe(true)

  expect(bringBack({ 'veyralabs.case.share.site': '{"done":true}', 'veyralabs.case.share.log': JSON.stringify(opened) })).toEqual({ added: 2, kept: 0, full: 0 })
})
