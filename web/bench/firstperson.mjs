// First person, everywhere: from the middle of every room and every doorway, a quick full turn. Reports the heaviest
// view and the slowest frames, capped at the screen's refresh rate (uncapped, the browser itself stalls now and then).
// With `npx vite --port 5231` running:
//   node bench/firstperson.mjs [soft]
import { chromium } from '@playwright/test'
const soft = process.argv.includes('soft')
const flags = [...(soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11'])]
const browser = await chromium.launch({ channel: 'msedge', args: flags })
const seeds = (process.env.SEEDS ?? '3').split(',')
for (const seed of seeds) for (const quality of soft ? ['low'] : ['high', 'medium', 'low']) for (const slow of soft ? [1] : [1, 6]) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype
    const count = (window.__count = { calls: 0, triangles: 0 })
    const wrap = (name, tris) => { const real = gl[name]; gl[name] = function (...a) { count.calls++; if (a[0] === 4) count.triangles += tris(a); return real.apply(this, a) } }
    wrap('drawElements', (a) => a[1] / 3); wrap('drawArrays', (a) => a[2] / 3)
    wrap('drawElementsInstanced', (a) => (a[1] / 3) * a[4]); wrap('drawArraysInstanced', (a) => (a[2] / 3) * a[3])
  })
  await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: slow })
  await page.goto(`http://localhost:5231/bench/night.html?q=${quality}&seed=${seed}`)
  await page.waitForSelector('#host[data-ready]', { timeout: 120000 })
  await page.evaluate(() => window.scene.view('office'))
  await page.waitForTimeout(soft ? 5000 : 2500)
  const result = await page.evaluate(async ([steps, few]) => {
    const names = ['office', 'servers', 'reception', 'closet', ...window.scene.wing.map((r) => r.id)]
    const spots = []
    // Where each place is arrived at, then every doorway.
    for (const name of few ? names.slice(0, 2) : names) {
      window.scene.view(name)
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
      spots.push([name, ...document.getElementById('host').dataset.at.split(',').map(Number)])
    }
    if (!few) for (const d of window.scene.doors) spots.push([`doorway ${d.a}-${d.b}`, (d.from[0] + d.to[0]) / 2, (d.from[1] + d.to[1]) / 2])
    const frame = () => new Promise((done) => requestAnimationFrame(done))
    const gaps = []
    let worst = { calls: 0 }, most = 0
    for (const [name, x, z] of spots) {
      window.scene.stand(x, z, 0)
      let last = await frame(), seen = { ...window.__count }
      for (let i = 1; i <= steps; i++) {
        window.scene.stand(x, z, (i / steps) * Math.PI * 2)
        const now = await frame()
        const calls = window.__count.calls - seen.calls, triangles = window.__count.triangles - seen.triangles
        seen = { ...window.__count }
        gaps.push([now - last, name])
        last = now
        if (i > 1 && calls > worst.calls) worst = { calls, at: name }
        if (i > 1 && triangles > most) most = triangles
      }
    }
    gaps.sort((a, b) => a[0] - b[0])
    const at = (p) => gaps[Math.floor((gaps.length - 1) * p)]
    const mean = gaps.reduce((n, g) => n + g[0], 0) / gaps.length
    return { spots: spots.length, fps: Math.round(1000 / mean), medianMs: +at(0.5)[0].toFixed(1), slowest1in100Ms: +at(0.99)[0].toFixed(1), worstMs: +at(1)[0].toFixed(1), worstAt: at(1)[1], calls: worst.calls, callsAt: worst.at, ktris: Math.round(most / 1000) }
  }, soft ? [12, true] : [60, false])
  console.log(`seed ${seed} ${soft ? 'no graphics card' : quality} cpu/${slow}`, JSON.stringify(result), errors.slice(0, 2).join(' | '))
  await page.close()
}
await browser.close()
