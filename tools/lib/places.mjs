// Getting into a 3D place and standing somewhere in it. Places and named spots are in tools/views.json.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { root } from './app.mjs'

const read = () => JSON.parse(readFileSync(join(root, 'tools/views.json'), 'utf8'))
export let places = read()
/** Read again, so a tool that is kept open sees a view added since. */
export const readPlaces = () => (places = read())

export const frames = (page, n) => page.evaluate((n) => new Promise((done) => { const next = () => (--n ? requestAnimationFrame(next) : done()); requestAnimationFrame(next) }), n)

/** Opens a place and gets past its opening screens, ready to be walked in. */
export async function enter(page, url, name, { job, seed, skip } = {}) {
  const place = places[name]
  if (!place) throw new Error(`No place "${name}". There are: ${Object.keys(places).join(', ')}.`)
  const press = (name, timeout = 600) => page.getByRole('button', { name }).first().click({ timeout }).catch(() => {})
  await page.goto(url + place.path + (seed ? `?seed=${seed}` : ''))
  await page.waitForFunction((kind) => kind === 'night' ? window.__night : kind === 'case' ? [...document.querySelectorAll('*')].some((e) => e.stand) : window.__datacenter ?? window.__warehouse, place.kind, { timeout: 180000 })
  await press('No, I will check myself', 800)
  if (job) await press(new RegExp(job), 8000)
  for (const name of place.enter ?? []) await press(name, 6000)
  if (job) for (const name of ['Back to the floor', 'Close', 'Hang up']) await press(name)
  if (skip) await page.evaluate((n) => window.__skip?.(n), Number(skip))
  await frames(page, 60)
}

/** Stands the walker in a place already entered. Each kind of place has its own way. */
export async function stand(page, name, spot) {
  await page.evaluate((s) => {
    if (s.kind === 'night') return window.__night.stand(s.at[0], s.at[1], s.heading)
    if (s.kind === 'case') return [...document.querySelectorAll('*')].find((e) => e.stand).stand(s.at[0], s.at[1], s.turn, s.up ?? -0.1)
    return (window.__datacenter ?? window.__warehouse).stand(s.at[0], s.at[1], s.look)
  }, { ...spot, kind: places[name].kind })
  // Close racks are built a few at a time as the walker comes near.
  await frames(page, 30)
}
