// node bench/measure.mjs [url] [--soft]   Frame time and draw calls, in a hidden browser.
import { chromium } from '@playwright/test'
const url = process.argv[2] ?? 'http://localhost:5231/bench/night.html'
const soft = process.argv.includes('--soft')
const browser = await chromium.launch({ channel: 'msedge', args: [...(soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11']), '--enable-webgl-draft-extensions', '--enable-webgl-developer-extensions', '--disable-gpu-vsync', '--disable-frame-rate-limit'] })
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
page.on('pageerror', (e) => console.log('page error', e.message))
page.on('console', (m) => m.type() === 'error' && console.log('console', m.text().slice(0, 600)))
// Counts draw calls and triangles from outside, so it works on any version of the scene.
await page.addInitScript(() => {
  const gl = WebGL2RenderingContext.prototype
  const count = (window.__count = { calls: 0, triangles: 0, frames: 0 })
  const wrap = (name, tris) => { const real = gl[name]; gl[name] = function (...a) { count.calls++; if (a[0] === 4) count.triangles += tris(a); return real.apply(this, a) } }
  wrap('drawElements', (a) => a[1] / 3); wrap('drawArrays', (a) => a[2] / 3)
  wrap('drawElementsInstanced', (a) => (a[1] / 3) * a[4]); wrap('drawArraysInstanced', (a) => (a[2] / 3) * a[3])
  const tick = () => { count.frames++; requestAnimationFrame(tick) }
  requestAnimationFrame(tick)
})
const started = Date.now()
await page.goto(url)
await page.waitForSelector('#host[data-ready]', { timeout: 600000 })
console.log('ready ms', Date.now() - started)
const sample = async (label) => {
  await page.waitForTimeout(soft ? 2000 : 3000)
  const r = await page.evaluate(async (ms) => {
    const c = window.__count, a = { ...c }, t = performance.now()
    await new Promise((done) => setTimeout(done, ms))
    const frames = c.frames - a.frames
    return { fps: +(frames / ((performance.now() - t) / 1000)).toFixed(1), calls: Math.round((c.calls - a.calls) / frames), ktris: Math.round((c.triangles - a.triangles) / frames / 1000), heapMB: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6), renderer: JSON.parse(document.getElementById('host').dataset.stats ?? '{}') }
  }, soft ? 15000 : 4000)
  console.log(label, JSON.stringify(r))
}
await sample('start')
await sample('after governor')
await browser.close()
