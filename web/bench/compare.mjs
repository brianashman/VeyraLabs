// node bench/compare.mjs <folder>   A picture, the frame rate and the draw calls of each level.
import { chromium } from '@playwright/test'
const out = process.argv[2]
for (const q of ['high', 'medium', 'low']) for (const view of ['overview', 'server']) {
  const browser = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--disable-gpu-vsync', '--disable-frame-rate-limit'] })
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  page.on('console', (m) => m.type() === 'error' && !m.text().includes('404') && console.log('console', m.text().slice(0, 1500)))
  await page.goto(`http://localhost:5231/bench/night.html?q=${q}&view=${view}&seed=${process.env.SEED ?? 4}`)
  await page.waitForSelector('#host[data-ready]', { timeout: 60000 })
  await page.waitForTimeout(7000)
  const fps = await page.evaluate(() => new Promise((done) => { let n = 0; const t = performance.now(); const tick = () => { n++; if (performance.now() - t < 3000) requestAnimationFrame(tick); else done(Math.round(n / ((performance.now() - t) / 1000))) }; requestAnimationFrame(tick) }))
  console.log(q, view, fps, 'fps', await page.getAttribute('#host', 'data-stats'))
  if (view === 'overview' || q === "high") await page.screenshot({ path: `${out}/${q}-${view}.png` })
  await browser.close()
}
