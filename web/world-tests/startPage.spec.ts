import { expect, test } from '@playwright/test'
import settings from '../src/lib/settings.json' with { type: 'json' }
import { startPages } from '../src/lib/startPages'

test('every start page that can be chosen opens somewhere', () => {
  const choices = settings.find((s) => s.id === 'startPage')!.options!.map((o) => String(o.value))
  expect(Object.keys(startPages).sort()).toEqual(choices.sort())
})
