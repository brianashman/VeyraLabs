import { expect, test } from '@playwright/test'
import { prefsSync, type Send } from '../src/lib/prefsSync'

test('a change that failed to save does not undo a newer one made elsewhere', async () => {
  let app: Record<string, unknown> = { theme: 'paper', fieldOfView: 75 }
  let down = false
  const send = (async (method: string, body?: unknown) => {
    if (down) throw new Error('The app is restarting.')
    if (method === 'PATCH') app = { ...app, ...(body as object) }
    return { ...app }
  }) as Send
  const items = new Map<string, string>()
  const sync = prefsSync(() => ({
    getItem: (k) => items.get(k) ?? null, setItem: (k, v) => void items.set(k, v), removeItem: (k) => void items.delete(k),
  }), send)
  const here = { theme: 'midnight', fieldOfView: 75 }

  down = true
  sync.save({ theme: 'midnight' })
  await sync.saved()
  down = false
  app.fieldOfView = 90 // the AI helper, an import or another browser
  await sync.pull(here)
  await sync.saved()

  expect(app).toEqual({ theme: 'midnight', fieldOfView: 90 })
  expect(await sync.pull(here)).toEqual(app)
})
