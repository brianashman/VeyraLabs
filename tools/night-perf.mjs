// Frame rates and load times of the night office. Start the app on the port below, then: node tools/night-perf.mjs [address]
import { createRequire } from 'node:module'
const require = createRequire(new URL('../web/package.json', import.meta.url))
const { chromium } = require('@playwright/test')
const base = process.argv[2] ?? 'http://localhost:5350'
for (let i = 0; i < 120; i++) { try { await fetch(base + '/api/exercises'); break } catch { await new Promise((r) => setTimeout(r, 500)) } }
const gpu = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']
const software = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
const uncapped = ['--disable-gpu-vsync', '--disable-frame-rate-limit']
async function run(label, args, { throttle = 1, quality, seconds = 8 }) {
  const browser = await chromium.launch({ channel: 'msedge', headless: true, args })
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  await context.addInitScript((q) => {
    localStorage.removeItem('veyralabs.night.level')
  }, quality)
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const cdp = await context.newCDPSession(page)
  await page.goto(base + '/night')
  await page.getByRole('button', { name: 'No, I will check myself' }).click({ timeout: 3000 }).catch(() => {})
  const show = page.getByRole('button', { name: 'Show the office' })
  await page.waitForTimeout(1500)
  if (await show.isVisible()) await show.click()
  await page.waitForSelector('[data-ready=true]', { timeout: 60000 })
  if (quality) await page.getByLabel('Quality').selectOption(quality)
  // Load time again with the processor slowed, the way a first visit would be.
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle })
  const started = Date.now()
  await page.reload()
  if (await show.isVisible({ timeout: 2000 }).catch(() => false)) await show.click()
  await page.waitForSelector('[data-ready=true]', { timeout: 120000 })
  const load = (Date.now() - started) / 1000
  await page.waitForTimeout(seconds * 1000)
  const fps = await page.evaluate(() => new Promise((done) => { let n = 0; const t = performance.now(); const tick = () => { n++; if (performance.now() - t < 3000) requestAnimationFrame(tick); else done(n / ((performance.now() - t) / 1000)) }; requestAnimationFrame(tick) }))
  const stats = await page.locator('[data-stats]').getAttribute('data-stats').catch(() => null)
  const struggle = await page.getByText('struggling to draw').isVisible()
  console.log(JSON.stringify({ label, throttle, load, fps: Math.round(fps * 10) / 10, struggle, stats: stats && JSON.parse(stats), errors: errors.slice(0, 2) }))
  await browser.close()
}
for (const quality of ['high', 'medium', 'low']) await run('4070 uncapped', [...gpu, ...uncapped], { quality })
await run('4070 auto', gpu, {})
await run('4070 cpu/4', gpu, { throttle: 4, quality: 'auto' })
await run('4070 cpu/6', gpu, { throttle: 6, quality: 'auto' })
await run('software', software, { seconds: 60 })
