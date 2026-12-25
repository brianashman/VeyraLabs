// Checks placement and physics in the walkable places, headless. With the app running:
//   node tools/stage-check.mjs [address] [--shots folder]
// For each place: no placement problems, nothing floating or misplaced, nothing moves while the place is left alone,
// and waking every body moves nothing.
import { createRequire } from 'node:module'
const require = createRequire(new URL('../web/package.json', import.meta.url))
const { chromium } = require('@playwright/test')
const args = process.argv.slice(2)
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : undefined
const base = args.find((a) => a.startsWith('http')) ?? 'http://localhost:5173'
const only = process.env.ONLY
const places = [
  // The night office has no physics stage, so only what is drawn is checked.
  { path: '/night', name: 'night', hook: '__night', views: [], drawnOnly: true },
  { path: '/secops?job=beacon', name: 'security', views: [[-1.3, 0.2, 0, -0.45], [1.3, 0.2, 0, -0.45], [-4.6, -2.0, 1.75, -0.5], [0.1, 3.4, 0, -0.55], [4.9, 3.0, -0.15, -0.5], [3.0, 3.4, Math.PI, -0.4], [5.0, 5.6, -2.6, -0.3], [-2.4, 5.9, Math.PI, -0.55]] },
  { path: '/secops?job=bay', name: 'security-bay', views: [] },
  { path: '/secops?job=access', name: 'security-access', views: [] },
  { path: '/case/win-share-cannot-save', name: 'clinic', views: [] },
  { path: '/case/win-account-blocked', name: 'clinic-account', views: [] },
  { path: '/case/new-starter', name: 'clinic-starter', views: [] },
  { path: '/datacenter', name: 'hall', hook: '__datacenter', views: [] },
  // The padlock hanging on the open cage gate.
  { path: '/basement', name: 'basement', hook: '__datacenter', views: [], },
  // The lip of the reception counter, and the forklift's pedals.
  { path: '/case/warehouse', name: 'warehouse', hook: '__warehouse', views: [], meant: ['at 6.1, 0.9, -2.17', 'at 3.19, 0.5, 7.44', 'at 3.03, 0.5, 7.35'] },
]
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] })
let failed = 0
for (const place of places) {
  if (only && !place.name.startsWith(only)) continue
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|negotiation/.test(m.text())) errors.push(m.text()) })
  await page.goto(base + place.path)
  if (place.drawnOnly) {
    await page.waitForFunction((h) => window[h]?.audit, place.hook, { timeout: 180000 })
    await page.waitForTimeout(3000)
    const audit = (await page.evaluate((h) => window[h].audit(), place.hook)).map((f) => `${f.what}${f.depth ? ` by ${(f.depth * 100).toFixed(1)} cm` : ''} at ${f.at.join(', ')}`)
    failed += audit.length + errors.length
    console.log(`${place.name}: ${audit.length + errors.length ? 'FAULTS' : 'clean'}`)
    for (const line of [...audit.slice(0, 60), ...errors]) console.log(`  ${line}`)
    await page.close()
    continue
  }
  const host = 'main > div'
  const found = ([h, hook]) => (hook ? window[hook] : document.querySelector(h))?.stage
  await page.waitForFunction(([h, hook]) => (hook ? window[hook] : document.querySelector(h))?.stage || [...document.querySelectorAll('button')].some((b) => b.textContent === 'Go in'), [host, place.hook], { timeout: 60000 })
  const enter = page.getByRole('button', { name: 'Go in' })
  if (await enter.count()) await enter.click()
  await page.waitForFunction(found, [host, place.hook], { timeout: 60000 })
  const report = await page.evaluate(async ([h, hook]) => {
    const el = hook ? window[hook] : document.querySelector(h), stage = el.stage
    await stage.ready
    const opened = stage.poses()
    const problems = stage.layout.problems.map((p) => `${p.id} ${p.detail}`)
    const moved = stage.layout.placed && [...stage.layout.placed.values()].filter((p) => p.shifted > 0.03).map((p) => `${p.id} ${Math.round(p.shifted * 100)} cm`)
    const floating = el.loose().map((l) => `at ${l.at.join(', ')} size ${l.size.join(' x ')} ${l.why ?? 'floating'}`)
    const audit = (el.audit?.() ?? []).map((f) => `${f.what}${f.depth ? ` by ${(f.depth * 100).toFixed(1)} cm` : ''} at ${f.at.join(', ')}`)
    const unseen = el.unseen().map((u) => `${u.name} at ${u.at.map((n) => n.toFixed(2)).join(', ')}: ${u.why}`)
    // Looked at as it opens, before anybody has walked about carrying things; then left alone.
    await new Promise((r) => setTimeout(r, 10000))
    const before = stage.poses()
    stage.wake()
    await new Promise((r) => setTimeout(r, 3500))
    const after = stage.poses()
    const jumped = Object.keys(before).map((id) => [id, Math.hypot(...after[id].pos.map((n, i) => n - before[id].pos[i]))]).filter(([, d]) => d > 0.008).map(([id, d]) => `${id} ${(d * 100).toFixed(1)} cm`)
    const byItself = Object.keys(opened).map((id) => [id, Math.hypot(...before[id].pos.map((n, i) => n - opened[id].pos[i]))]).filter(([, d]) => d > 0.008).map(([id, d]) => `${id} ${(d * 100).toFixed(1)} cm`)
    const crossed = stage.crossed().map(([a, b, d]) => `${a} in ${b} by ${(d * 100).toFixed(1)} cm`)
    return { bodies: Object.keys(before).length, problems, moved, audit, unseen, floating, byItself, jumped, crossed, stillAwake: stage.busy() }
  }, [host, place.hook])
  report.floating = report.floating.filter((f) => !place.meant?.some((m) => f.startsWith(m)))
  const bad = report.problems.length + report.unseen.length + report.audit.length + report.floating.length + report.byItself.length + report.jumped.length + report.crossed.length + errors.length + (report.stillAwake ? 1 : 0)
  failed += bad
  console.log(`${place.name}: ${report.bodies} bodies, ${bad ? 'FAULTS' : 'clean'}`)
  for (const [key, list] of Object.entries({ ...report, errors })) if (Array.isArray(list) && list.length) console.log(` ${key}:\n  ${list.slice(0, 40).join('\n  ')}`)
  if (report.stillAwake) console.log(' still awake after 3.5 s')
  if (shots) {
    for (const [i, view] of place.views.entries()) {
      await page.evaluate(([h, v]) => { const el = document.querySelector(h); el.stage.reset(); el.stand(...v) }, [host, view])
      await page.waitForTimeout(700)
      await page.screenshot({ path: `${shots}/${place.name}-${i}.png` })
    }
  }
  await page.close()
}
await browser.close()
process.exitCode = failed ? 1 : 0
