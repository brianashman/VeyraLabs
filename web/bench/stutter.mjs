// Walks and turns through several rooms and reports how even the frames are. With `npx vite --port 5231` running:
//   node bench/stutter.mjs [processor slowdown]
import { chromium } from '@playwright/test'
const slow = Number(process.argv[2] ?? 1)
const browser = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11'] })
for (const quality of ['high', 'medium']) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: slow })
  await page.goto(`http://localhost:5231/bench/night.html?q=${quality}&seed=${process.env.SEED ?? 3}`)
  await page.waitForSelector('#host[data-stats]', { timeout: 90000 })
  await page.evaluate(() => window.scene.view('office'))
  await page.waitForTimeout(3000)
  await page.evaluate(() => {
    const gaps = (window.__gaps = [])
    let last = 0
    const tick = (t) => { if (last) gaps.push(t - last); last = t; requestAnimationFrame(tick) }
    requestAnimationFrame(tick)
    document.getElementById('host').focus()
  })
  for (const [key, ms] of [['ArrowLeft', 2500], ['w', 1500], ['ArrowRight', 2500], ['w', 1500], ['d', 1000], ['ArrowLeft', 2500], ['s', 1500], ['a', 1000]]) {
    await page.keyboard.down(key)
    await page.waitForTimeout(ms)
    await page.keyboard.up(key)
  }
  // Into rooms not looked at yet.
  for (const room of ['servers', 'closet', 'reception']) {
    await page.evaluate((r) => window.scene.view(r), room)
    await page.waitForTimeout(1200)
  }
  const gaps = await page.evaluate(() => window.__gaps.slice().sort((a, b) => a - b))
  const at = (p) => +gaps[Math.floor((gaps.length - 1) * p)].toFixed(1)
  console.log(quality, JSON.stringify({ slow, frames: gaps.length, median: at(0.5), p95: at(0.95), p99: at(0.99), worst: at(1), over50ms: gaps.filter((g) => g > 50).length }))
  await page.close()
}
await browser.close()
