// What a user feels, measured on a published build: start, pages, places, frames, memory, API and terminal.
// Publish a measurement build (VITE_HOOKS=1 npm run build, then dotnet publish into .play/publish), then:
//   node tools/perf.mjs start,api,pages,load,frames,terminal,soak [--places hall,clinic] [--minutes 10] [--out name]
// Everything runs headless with no window, on its own port and data folder. Results go to .play/perf/<name>.json.
import { spawn, execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { root, sleep, testPort, work } from './lib/app.mjs'
import { places, stand } from './lib/places.mjs'

const require = createRequire(join(root, 'web/package.json'))
const { chromium } = require('@playwright/test')

const args = process.argv.slice(2)
const option = (name, or) => { const at = args.indexOf('--' + name); return at < 0 ? or : args.splice(at, 2)[1] }
const names = option('places', 'hall,basement,warehouse,clinic,security,office').split(',')
const minutes = Number(option('minutes', 10))
const outName = option('out', 'run')
const profile = option('profile')
const exe = option('exe', join(work, 'publish/VeyraLabs.Api.exe'))
const parts = (args[0] ?? 'start,api,pages,load,frames,terminal').split(',')

const port = testPort(), url = `http://localhost:${port}`
const data = join(work, 'perf-data'), outFolder = join(work, 'perf')
mkdirSync(outFolder, { recursive: true })
const file = join(outFolder, outName + '.json')
const result = { when: new Date().toISOString(), load: [] }
const save = () => writeFileSync(file, JSON.stringify(result, null, 1))
const say = (...a) => console.log(...a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))))

const round = (n) => Math.round(n * 10) / 10
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]

/** Other work on the graphics card makes frame times mean less, so it is written down beside them. */
function gpu() {
  try {
    const [busy, memory] = execFileSync('nvidia-smi', ['--query-gpu=utilization.gpu,memory.used', '--format=csv,noheader,nounits'], { encoding: 'utf8', windowsHide: true }).split(',').map(Number)
    return { busy, memory }
  } catch { return undefined }
}
const ps = (script) => execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8', windowsHide: true }).trim()
const memoryOf = (pid) => Number(ps(`(Get-Process -Id ${pid}).WorkingSet64`)) / 1048576

/** Where the time went: the functions that ran longest themselves, and with all they called. */
function hot(name, p) {
  const nodes = new Map(p.nodes.map((n) => [n.id, n])), own = new Map(), self = new Map(), all = new Map()
  p.samples.forEach((id, i) => own.set(id, (own.get(id) ?? 0) + (p.timeDeltas[i] ?? 0) / 1000))
  const walk = (id, above) => {
    const n = nodes.get(id), key = `${n.callFrame.functionName || '(anonymous)'} ${n.callFrame.url.split('/').pop().split('-')[0]}:${n.callFrame.lineNumber + 1}`
    let total = own.get(id) ?? 0
    self.set(key, (self.get(key) ?? 0) + total)
    const under = above.has(key) ? above : new Set([...above, key])
    for (const child of n.children ?? []) total += walk(child, under)
    if (!above.has(key)) all.set(key, (all.get(key) ?? 0) + total)
    return total
  }
  walk(p.nodes[0].id, new Set())
  const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${String(Math.round(v)).padStart(7)} ms  ${k}`).join('\n')
  writeFileSync(join(outFolder, `profile-${name}.txt`), `${name}\nown time:\n${top(self, 30)}\nwith callees:\n${top(all, 70)}\n`)
}

let app
async function start(fresh) {
  if (await fetch(url + '/api/systems').then(() => true, () => false)) throw new Error(`Something already listens on ${port}.`)
  if (fresh) rmSync(data, { recursive: true, force: true })
  mkdirSync(data, { recursive: true })
  const from = performance.now()
  app = spawn(exe, [`--urls=${url}`, '--OpenBrowser=false'], { cwd: join(exe, '..'), env: { ...process.env, VEYRALABS_DATA: data }, stdio: 'ignore', windowsHide: true })
  for (let i = 0; ; i++) {
    if (await fetch(url + '/').then((r) => r.ok, () => false)) break
    if (i > 3000 || app.exitCode !== null) throw new Error('The app did not start.')
    await sleep(5)
  }
  const page = performance.now() - from
  await (await fetch(url + '/api/dashboard')).text()
  return { firstPage: round(page), dashboard: round(performance.now() - from), memoryMB: round(memoryOf(app.pid)) }
}
async function stop() {
  if (!app) return
  const done = new Promise((r) => (app.exitCode === null ? app.once('exit', r) : r()))
  app.kill()
  await done
  app = undefined
}
process.on('exit', () => app?.kill())

const gpuArgs = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']
/** uncapped: frames as fast as they can be drawn, so that a change in cost shows above the screen's own rate. */
const browserFor = (uncapped) => chromium.launch({ channel: 'msedge', args: [...gpuArgs, ...(uncapped ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])] })

async function pageIn(browser, size = { width: 1920, height: 1080 }) {
  const context = await browser.newContext({ viewport: size })
  const page = await context.newPage()
  page.errors = []
  page.on('pageerror', (e) => page.errors.push(e.message.slice(0, 200)))
  await page.addInitScript(() => {
    // Never the real mouse.
    let holder = null
    const change = (next) => { if (next !== holder) { holder = next; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))) } }
    Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get: () => holder })
    Document.prototype.exitPointerLock = () => change(null)
    Element.prototype.requestPointerLock = function () { change(this); return Promise.resolve() }
    // Every frame's length and every stretch that blocked the page.
    const seen = (window.__seen = { gaps: [], long: [] })
    let last = performance.now()
    const tick = (now) => { seen.gaps.push(now - last); if (seen.gaps.length > 20000) seen.gaps.splice(0, 10000); last = now; requestAnimationFrame(tick) }
    requestAnimationFrame(tick)
    new PerformanceObserver((list) => { for (const e of list.getEntries()) seen.long.push(e.duration) }).observe({ type: 'longtask', buffered: true })
  })
  return page
}
const forget = (page) => page.evaluate(() => { window.__seen.gaps = []; window.__seen.long = [] })
const stutter = (page) => page.evaluate(() => {
  const { gaps, long } = window.__seen
  return { worstFrame: Math.round(Math.max(0, ...gaps)), over50: gaps.filter((g) => g > 50).length, blocked: Math.round(long.reduce((a, b) => a + b - 50, 0)) }
})

/** Waits until the last dozen frames were all quick. */
const settled = (page) => page.waitForFunction(() => window.__seen.gaps.length > 12 && window.__seen.gaps.slice(-12).every((g) => g < 40), null, { timeout: 120000, polling: 100 })
const built = (kind) => kind === 'night' ? !!window.__night : kind === 'case' ? [...document.querySelectorAll('canvas, canvas ~ *, div')].some((e) => e.stand) : !!(window.__datacenter ?? window.__warehouse)

const press = (page, name, timeout) => page.getByRole('button', { name }).first().click({ timeout }).then(() => true, () => false)

/** Opens a place from a plain address and gets to where it can be walked. */
async function open(page, name) {
  const place = places[name]
  const from = performance.now()
  await page.goto(url + place.path)
  // The office may first ask whether to show itself.
  if (place.kind === 'night') await press(page, 'Show the office', 4000)
  await page.waitForFunction(built, place.kind, { timeout: 180000, polling: 50 })
  const sceneMs = performance.now() - from
  // Where the room says when its first picture is out, that is waited for too.
  if (place.kind !== 'night') await page.waitForSelector('[data-drawn=true]', { timeout: 60000 }).catch(() => {})
  await settled(page)
  const smoothMs = performance.now() - from
  const opening = await stutter(page)
  await press(page, 'No, I will check myself', 500)
  await forget(page)
  for (const button of place.enter ?? []) await press(page, button, 6000)
  await sleep(3000)
  return { sceneMs: Math.round(sceneMs), smoothMs: Math.round(smoothMs), opening, entering: await stutter(page) }
}

async function frames(page, seconds) {
  await forget(page)
  await sleep(seconds * 1000)
  const gaps = await page.evaluate(() => window.__seen.gaps.slice())
  const sorted = [...gaps].sort((a, b) => b - a), worst = sorted.slice(0, Math.max(1, Math.ceil(sorted.length / 100)))
  const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length
  return { ms: Math.round(mean(gaps) * 100) / 100, fps: Math.round(1000 / mean(gaps)), low1: Math.round(1000 / mean(worst)) }
}

const setQuality = async (quality) => {
  const was = await (await fetch(url + '/api/preferences')).json()
  await fetch(url + '/api/preferences', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...was, nightQuality: quality, nightSound: false, nightMusic: false }) })
}

if (!existsSync(exe)) throw new Error('Publish first: ' + exe)

if (parts.includes('start')) {
  result.start = { first: await start(true) }
  await stop()
  const later = []
  for (let i = 0; i < 5; i++) { later.push(await start(false)); await stop() }
  result.start.later = Object.fromEntries(Object.keys(later[0]).map((k) => [k, median(later.map((l) => l[k]))]))
  say('start', result.start)
  save()
}

await start(false)

if (parts.includes('api')) {
  result.api = {}
  for (const path of ['dashboard', 'systems', 'exercises', 'projects', 'attempts', 'problems', 'lessons', 'questions', 'preferences', 'settings', 'building', 'storage', 'system', 'data', 'soc']) {
    const times = []
    let bytes = 0, status = 0
    for (let i = 0; i < 20; i++) {
      const from = performance.now()
      const r = await fetch(`${url}/api/${path}`)
      bytes = (await r.arrayBuffer()).byteLength
      status = r.status
      times.push(performance.now() - from)
    }
    if (status === 200) result.api[path] = { first: round(times[0]), median: round(median(times)), kB: round(bytes / 1024) }
  }
  say('api', result.api)
  save()
}

if (parts.includes('pages')) {
  const browser = await browserFor(false)
  const page = await pageIn(browser)
  const from = performance.now()
  await page.goto(url + '/')
  await page.locator('main h1, main h2').first().waitFor()
  const first = performance.now() - from
  const paint = await page.evaluate(() => ({
    fcp: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0),
    transferredKB: Math.round(performance.getEntriesByType('resource').reduce((a, e) => a + e.transferSize, 0) / 1024),
    files: performance.getEntriesByType('resource').length,
  }))
  result.pages = { first: Math.round(first), ...paint, changes: {} }
  for (const path of ['/problems', '/learn', '/projects', '/skills', '/history', '/settings', '/settings/all', '/soc', '/places', '/create', '/rooms', '/']) {
    await sleep(600)
    await forget(page)
    const ms = await page.evaluate((path) => new Promise((done) => {
      const from = performance.now(), was = document.querySelector('main')?.innerText
      history.pushState({}, '', path)
      dispatchEvent(new PopStateEvent('popstate'))
      let quiet = from, changed = false
      const watch = new MutationObserver(() => { quiet = performance.now(); changed = true })
      watch.observe(document.body, { childList: true, subtree: true, characterData: true })
      const check = () => {
        const now = performance.now()
        // Done at the last change that was followed by a quarter of a second of none.
        if ((changed && now - quiet > 250) || now - from > 10000) { watch.disconnect(); done(Math.round(quiet - from)) } else requestAnimationFrame(check)
      }
      requestAnimationFrame(check)
    }), path)
    result.pages.changes[path] = { ms, worstFrame: (await stutter(page)).worstFrame }
  }
  await browser.close()
  say('pages', result.pages)
  save()
}

if (parts.includes('load')) {
  await setQuality('high')
  result.places = {}
  for (const name of names) {
    const browser = await browserFor(false)
    const page = await pageIn(browser)
    const before = gpu()
    // --profile 1 writes where the first opening spent the processor.
    const cdp = profile && await page.context().newCDPSession(page)
    if (cdp) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 }); await cdp.send('Profiler.start') }
    const cold = await open(page, name)
    if (cdp) hot(name, (await cdp.send('Profiler.stop')).profile)
    const warm = await open(page, name)
    result.places[name] = { cold, warm, gpuBefore: before, errors: page.errors.slice(0, 2) }
    say(name, result.places[name])
    await browser.close()
    save()
  }
}

if (parts.includes('frames')) {
  result.frames = []
  const browser = await browserFor(true)
  for (const quality of ['low', 'medium', 'high']) {
    await setQuality(quality)
    for (const name of names) {
      // Each place is opened once and the window resized, since opening is the slow part.
      const page = await pageIn(browser)
      try {
        await open(page, name)
        for (const [width, height] of [[1920, 1080], [2560, 1440]]) {
          await page.setViewportSize({ width, height })
          await sleep(700)
          for (const [view, spot] of Object.entries(places[name].views)) {
            await stand(page, name, spot)
            if (spot.run) await page.evaluate(spot.run)
            await sleep(400)
            // The graphics chip's own time for a frame, which other programs disturb less than the frame rate.
            const card = await page.evaluate(() => { const r = (window.__datacenter ?? window.__warehouse ?? [...document.querySelectorAll('*')].find((e) => e.stand))?.bench?.(20); return r && +(r.ms ?? r).toFixed(2) })
            const row = { place: name, view, quality, height, ...(await frames(page, 2)), card, gpu: gpu() }
            result.frames.push(row)
            say(row)
          }
        }
      } catch (e) { say(name, quality, e.message.split('\n')[0]) }
      await page.context().close()
      save()
    }
  }
  await browser.close()
}

if (parts.includes('terminal')) {
  const browser = await browserFor(false)
  const page = await pageIn(browser)
  await page.goto(url + '/problems?start=backup-not-running')
  const from = performance.now()
  await page.getByRole('button', { name: 'Start exercise' }).click()
  await page.getByText('Connected', { exact: true }).waitFor({ timeout: 30000 })
  const connected = performance.now() - from
  await sleep(1500)
  const input = page.locator('.xterm-helper-textarea'), times = []
  for (let i = 0; i < 15; i++) {
    await input.pressSequentially(`echo q${i}z`)
    await sleep(100)
    const sent = page.evaluate((mark) => new Promise((done) => {
      let from = 0
      const rows = () => document.querySelector('.xterm-rows')?.textContent ?? ''
      addEventListener('keydown', () => { from = performance.now() }, { capture: true, once: true })
      const watch = () => { if (from && rows().split(mark).length > 2) done(performance.now() - from); else requestAnimationFrame(watch) }
      watch()
    }), `q${i}z`)
    await sleep(50)
    await input.press('Enter')
    times.push(await sent)
    await input.pressSequentially('clear\n')
    await sleep(200)
  }
  result.terminal = { connectedMs: Math.round(connected), answerMs: round(median(times)), worstMs: round(Math.max(...times)) }
  await browser.close()
  say('terminal', result.terminal)
  save()
}

if (parts.includes('soak')) {
  await setQuality('high')
  const browser = await browserFor(false)
  const page = await pageIn(browser)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  result.soak = []
  const until = Date.now() + minutes * 60000
  // One document all the way through, moving as a user would, so anything not let go of adds up.
  await page.goto(url + '/')
  const go = (path) => page.evaluate((path) => { history.pushState({}, '', path); dispatchEvent(new PopStateEvent('popstate')) }, path)
  for (let lap = 1; Date.now() < until; lap++) {
    for (const name of names) {
      await go(places[name].path)
      if (places[name].kind === 'night') await press(page, 'Show the office', 2000)
      await sleep(8000)
      await go('/')
      await sleep(1000)
    }
    await cdp.send('HeapProfiler.collectGarbage')
    const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]))
    const browserMB = round(Number(ps("(Get-CimInstance Win32_Process -Filter \"Name='msedge.exe'\" | Where-Object CommandLine -match 'headless' | Measure-Object WorkingSetSize -Sum).Sum")) / 1048576)
    const row = { lap, heapMB: round(m.JSHeapUsedSize / 1048576), nodes: m.Nodes, listeners: m.JSEventListeners, headlessBrowsersMB: browserMB, appMB: round(memoryOf(app.pid)), gpu: gpu() }
    result.soak.push(row)
    say(row)
    save()
  }
  await browser.close()
}

await stop()
say('written', file)
process.exit(0)
