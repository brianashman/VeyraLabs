// The office's budget, checked over many visits. With `npx vite --port 5231` running: node bench/budget.mjs
// Counts only, so it gives the same answer on any computer.
import { chromium } from '@playwright/test'
const budget = { calls: 300, triangles: 700_000, lights: 5, textures: 90 }
const browser = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const most = {}, worst = {}
const visits = Number(process.env.VISITS ?? 40)
for (let seed = 1; seed <= visits; seed++) {
  await page.goto(`${process.argv[2] ?? 'http://localhost:5231'}/bench/night.html?q=high&seed=${seed}`)
  await page.waitForSelector('#host[data-stats]', { timeout: 60000 })
  const stats = JSON.parse(await page.getAttribute('#host', 'data-stats'))
  for (const key in budget) if (stats[key] > (most[key] ?? -1)) { most[key] = stats[key]; worst[key] = seed }
}
await browser.close()
let over = false
for (const [key, limit] of Object.entries(budget)) {
  console.log(`${key.padEnd(10)} ${String(most[key]).padStart(7)} of ${limit}   (seed ${worst[key]})`)
  over ||= most[key] > limit
}
if (over) {
  console.error('Over budget: see "Keep it fast" in docs/agents/office.md.')
  process.exit(1)
}
