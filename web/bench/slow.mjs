// node bench/slow.mjs   Frame rate with the processor slowed, and in software, as stand-ins for a weak laptop.
import { chromium } from '@playwright/test'
async function run(label, args, quality, throttle, wait) {
  const browser = await chromium.launch({ channel: 'msedge', args })
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle })
  const started = Date.now()
  await page.goto(`http://localhost:5231/bench/night.html?q=${quality}&seed=${process.env.SEED ?? 4}`)
  await page.waitForSelector('#host[data-ready]', { timeout: 90000 })
  const load = (Date.now() - started) / 1000
  await page.waitForTimeout(wait)
  const fps = await page.evaluate(() => new Promise((done) => { let n = 0; const t = performance.now(); const tick = () => { n++; if (performance.now() - t < 5000) requestAnimationFrame(tick); else done(+(n / ((performance.now() - t) / 1000)).toFixed(1)) }; requestAnimationFrame(tick) }))
  console.log(label, JSON.stringify({ load, fps, stats: await page.getAttribute('#host', 'data-stats') }))
  await browser.close()
}
const gpu = ['--use-angle=d3d11']
for (const q of ['high', 'medium', 'auto']) await run(`cpu/6 ${q}`, gpu, q, 6, 8000)
await run('software auto', ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'], 'auto', 1, 30000)
