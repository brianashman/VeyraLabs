// The budget at eye height: every room of several visits. With `npx vite --port 5231` running:
//   node bench/walk.mjs [folder for pictures of the first visit]
import { chromium } from '@playwright/test'
const out = process.argv[2]
const budget = { calls: 300, triangles: 700_000, lights: 5, textures: 90 }
const browser = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11'] })
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
page.on('pageerror', (e) => console.log('page error', e.message))
const most = {}, where = {}
for (let seed = 1; seed <= Number(process.env.VISITS ?? 6); seed++) {
  await page.goto(`http://localhost:5231/bench/night.html?q=high&seed=${seed}`)
  await page.waitForSelector('#host[data-stats]', { timeout: 60000 })
  const names = await page.evaluate(() => ['office', 'servers', 'reception', 'closet', ...window.scene.wing.map((r) => r.id)])
  for (const name of names) {
    await page.evaluate((n) => window.scene.view(n), name)
    await page.waitForTimeout(2200)
    const stats = JSON.parse(await page.getAttribute('#host', 'data-stats'))
    for (const key in budget) if (stats[key] > (most[key] ?? -1)) { most[key] = stats[key]; where[key] = `seed ${seed}, ${name}` }
    if (out && seed === 1) await page.screenshot({ path: `${out}/walk-${name}.png` })
  }
}
await browser.close()
for (const [key, limit] of Object.entries(budget)) console.log(`${key.padEnd(10)} ${String(most[key]).padStart(7)} of ${limit}   (${where[key]})`)
if (Object.entries(budget).some(([key, limit]) => most[key] > limit)) process.exit(1)
