// How even the frames are at a wide screen, turning a full circle in every room and doorway.
// With `npx vite --port 5231` running: node bench/pacing.mjs [quality] [width height]
import { chromium } from '@playwright/test'
const [quality = 'auto', width = 3440, height = 1330] = process.argv.slice(2)
for (const uncapped of [false, true]) {
  const browser = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', ...(uncapped ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])] })
  const page = await browser.newPage({ viewport: { width: +width, height: +height } })
  await page.goto(`http://localhost:5231/bench/night.html?q=${quality}&seed=3`)
  await page.waitForSelector('#host[data-ready]', { timeout: 60000 })
  await page.evaluate(() => window.scene.view('office'))
  await page.waitForTimeout(4000)
  const out = await page.evaluate(async () => {
    const frame = () => new Promise((done) => requestAnimationFrame(done))
    const spots = window.scene.doors.map((d) => [(d.from[0] + d.to[0]) / 2, (d.from[1] + d.to[1]) / 2])
    for (const name of ['office', 'servers', 'reception', 'closet', ...window.scene.wing.map((r) => r.id)]) {
      window.scene.view(name)
      await frame()
      spots.push(document.getElementById('host').dataset.at.split(',').map(Number))
    }
    const gaps = []
    for (const [x, z] of spots) {
      window.scene.stand(x, z, 0)
      let last = await frame()
      for (let i = 1; i <= 90; i++) {
        window.scene.stand(x, z, (i / 90) * Math.PI * 2)
        const now = await frame()
        if (i > 1) gaps.push(now - last)
        last = now
      }
    }
    gaps.sort((a, b) => a - b)
    const at = (p) => +gaps[Math.floor((gaps.length - 1) * p)].toFixed(1)
    return { frames: gaps.length, mean: +(gaps.reduce((a, b) => a + b, 0) / gaps.length).toFixed(2), p50: at(0.5), p95: at(0.95), p99: at(0.99), worst: at(1), missed: +((100 * gaps.filter((g) => g > 7.5).length) / gaps.length).toFixed(1), level: JSON.parse(document.getElementById('host').dataset.stats).level }
  })
  console.log(quality, uncapped ? 'uncapped' : 'at the screen rate', JSON.stringify(out))
  await browser.close()
}
