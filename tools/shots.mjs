// Pictures of the 3D places from named spots, without walking there. See ".\vl shots --help".
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { root, sleep, startApp, testPort, work } from './lib/app.mjs'

const help = `Pictures of the 3D places, headless.

  .\\vl shots <what...>          hall/cold (one view), hall (all of a place), all, or a list file (.json)
     --out <folder>             where the pictures go (.play/shots/latest)
     --before <folder>          also write a sheet with these beside the new ones
     --sheet <file.png>         write a labelled sheet of the pictures
     --time                     also say how long one frame takes to draw at that size
     --quality high|medium|low  --size 1280x800  --job "One good copy"  --seed 7  --skip <seconds of the shift>
  .\\vl shots --serve            keep the app, the browser and the loaded place open; later calls use them

A list file is a JSON array of { view } or { place, at: [x, z], look: [x, y, z] | turn, up | heading }, each with
any of: name, quality, size, job, seed, skip. Views and places are in tools/views.json.`

// Read each time, so a run that is kept open sees a view added since.
const read = () => JSON.parse(readFileSync(join(root, 'tools/views.json'), 'utf8'))
let named = read()
const port = testPort() + 20
const door = `http://127.0.0.1:${port + 2}`

/** The arguments as a list of pictures to take. */
function wanted(args) {
  const flags = {}, rest = []
  for (let i = 0; i < args.length; i++) args[i] === '--time' ? flags.time = true : args[i].startsWith('--') ? flags[args[i].slice(2)] = args[++i] : rest.push(args[i])
  const shots = rest.flatMap((what) => {
    if (what.endsWith('.json')) return JSON.parse(readFileSync(what, 'utf8'))
    if (what === 'all') return Object.entries(named).flatMap(([place, p]) => Object.keys(p.views).map((v) => ({ view: `${place}/${v}` })))
    if (what.includes('/')) return [{ view: what }]
    if (!named[what]) throw new Error(`No place "${what}". There are: ${Object.keys(named).join(', ')}.`)
    return Object.keys(named[what].views).map((v) => ({ view: `${what}/${v}` }))
  }).map((shot) => {
    const [place, view] = shot.view ? shot.view.split('/') : [shot.place]
    const spot = shot.view ? named[place]?.views[view] : {}
    if (!named[place] || !spot) throw new Error(`No view "${shot.view ?? shot.place}".`)
    const own = Object.fromEntries(['quality', 'size', 'job', 'seed', 'skip'].filter((k) => flags[k] !== undefined).map((k) => [k, flags[k]]))
    return { quality: 'high', size: '1280x800', ...spot, ...shot, ...own, place, name: shot.name ?? (view ? `${place}-${view}` : `${place}-${shot.at.join('_')}`) }
  })
  if (!shots.length) throw new Error(help)
  return { shots, out: resolve(flags.out ?? join(work, 'shots/latest')), before: flags.before && resolve(flags.before), time: flags.time, sheet: flags.sheet && resolve(flags.sheet) }
}

/** When the newest source file changed, so a place loaded before an edit is loaded again. */
const changed = (folder = join(root, 'web/src')) => readdirSync(folder, { withFileTypes: true })
  .reduce((newest, f) => Math.max(newest, f.isDirectory() ? changed(join(folder, f.name)) : statSync(join(folder, f.name)).mtimeMs), 0)

async function studio() {
  const app = await startApp({ port, data: join(work, 'shots/data') })
  const web = join(root, 'web'), url = `http://localhost:${port + 1}`
  const vite = spawn('node', [join(web, 'node_modules/vite/bin/vite.js'), '--port', String(port + 1), '--strictPort'], { cwd: web, env: { ...process.env, VEYRALABS_BACKEND: app.url }, stdio: 'ignore' })
  process.on('exit', () => vite.kill())
  for (let i = 0; !await fetch(url).then((r) => r.ok, () => false); i++) {
    if (i > 120 || vite.exitCode !== null) throw new Error('The web server did not start.')
    await sleep(250)
  }
  const { chromium } = createRequire(join(web, 'package.json'))('@playwright/test')
  const args = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']
  const browser = await chromium.launch({ channel: 'msedge', args }).catch(() => chromium.launch({ args }))
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)))
  // Looking round must never take the real mouse.
  await page.addInitScript(() => { Element.prototype.requestPointerLock = () => Promise.resolve() })
  let loaded = ''

  const frames = (n) => page.evaluate((n) => new Promise((done) => { const next = () => (--n ? requestAnimationFrame(next) : done()); requestAnimationFrame(next) }), n)
  const press = (name, timeout = 600) => page.getByRole('button', { name }).first().click({ timeout }).catch(() => {})
  // Each kind of place has its own way of being stood in.
  const stand = (shot) => page.evaluate((s) => {
    if (s.kind === 'night') return window.__night.stand(s.at[0], s.at[1], s.heading)
    if (s.kind === 'case') return [...document.querySelectorAll('*')].find((e) => e.stand).stand(s.at[0], s.at[1], s.turn, s.up ?? -0.1)
    return (window.__datacenter ?? window.__warehouse).stand(s.at[0], s.at[1], s.look)
  }, shot)

  async function load(shot) {
    const place = named[shot.place]
    const key = JSON.stringify([shot.place, place, shot.job, shot.seed, shot.skip, shot.run, changed()])
    if (key === loaded) return
    loaded = ''
    await page.goto(url + place.path + (shot.seed ? `?seed=${shot.seed}` : ''))
    await page.waitForFunction((kind) => kind === 'night' ? window.__night : kind === 'case' ? [...document.querySelectorAll('*')].some((e) => e.stand) : window.__datacenter ?? window.__warehouse, place.kind, { timeout: 180000 })
    await press('No, I will check myself', 800)
    if (shot.job) await press(new RegExp(shot.job), 8000)
    for (const name of place.enter ?? []) await press(name, 6000)
    if (shot.job) for (const name of ['Back to the floor', 'Close', 'Hang up']) await press(name)
    if (shot.skip) await page.evaluate((n) => window.__skip?.(n), Number(shot.skip))
    await frames(60)
    loaded = key
  }

  return {
    async take({ shots, out, before, sheet, time }) {
      const started = Date.now()
      named = read()
      mkdirSync(out, { recursive: true })
      errors.length = 0
      const files = [], times = []
      for (const shot of shots) {
        const [width, height] = shot.size.split('x').map(Number)
        await page.setViewportSize({ width, height })
        await load({ ...shot, kind: named[shot.place].kind })
        await page.evaluate(async (q) => { (await import('/src/places/feel.ts')).feel.nightQuality = q }, shot.quality)
        await stand({ ...shot, kind: named[shot.place].kind })
        // Close racks are built a few at a time as the walker comes near.
        // A state the room would take a while to get into, set from the view's own line.
        if (shot.run) await page.evaluate(shot.run)
        await frames(30)
        const file = join(out, `${shot.name}.png`)
        await page.screenshot({ path: file })
        files.push({ name: shot.name, file })
        if (time && named[shot.place].kind !== 'night') times.push(`${shot.name} ${await page.evaluate(() => { const r = (window.__datacenter ?? window.__warehouse ?? [...document.querySelectorAll('*')].find((e) => e.stand)).bench(30); return (r.ms ?? r).toFixed(1) })} ms`)
      }
      if (sheet || before) await label(browser, files, before, sheet ?? join(out, 'sheet.png'))
      return `${files.length} picture(s) in ${out}${sheet || before ? `, sheet ${sheet ?? join(out, 'sheet.png')}` : ''}, ${((Date.now() - started) / 1000).toFixed(1)} s${times.length ? `\nOne frame: ${times.join(', ')}` : ''}${errors.length ? `\nErrors on the page:\n${[...new Set(errors)].slice(0, 5).join('\n')}` : ''}`
    },
    close: async () => { await browser.close(); vite.kill(); app.stop() },
  }
}

/** One picture of many, each with its name; with a folder of earlier ones, before on the left and now on the right. */
async function label(browser, files, before, out) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  const cell = (title, file) => `<figure><figcaption>${title}</figcaption>${existsSync(file) ? `<img src="data:image/png;base64,${readFileSync(file).toString('base64')}">` : ''}</figure>`
  const cells = files.flatMap((f) => before ? [cell(`${f.name}, before`, join(before, `${f.name}.png`)), cell(`${f.name}, now`, f.file)] : [cell(f.name, f.file)])
  await page.setContent(`<style>body{margin:0;background:#111;color:#fff;font:600 22px sans-serif}main{display:grid;grid-template-columns:1fr 1fr;gap:6px}figure{margin:0}figcaption{padding:4px 8px}img{width:100%;display:block}</style><main>${cells.join('')}</main>`)
  await page.screenshot({ path: out, fullPage: true })
  await page.close()
}

const args = process.argv.slice(2)
if (!args.length || args.includes('--help')) console.log(help)
else if (args[0] === '--serve') {
  const held = await studio()
  let turn = Promise.resolve()
  createServer((request, response) => {
    let body = ''
    request.on('data', (part) => (body += part))
    request.on('end', () => {
      turn = turn.then(async () => {
        // Answered only once everything is closed, so a new one can be started at once.
        if (body === '"stop"') { await held.close(); await sleep(1000); return response.end('Stopped.', () => process.exit(0)) }
        response.end(await held.take(JSON.parse(body)))
      }).catch((e) => { response.statusCode = 500; response.end(e.message) })
    })
  }).listen(port + 2, '127.0.0.1', () => console.log('Ready. Stop with: .\\vl shots --stop'))
} else if (args[0] === '--stop') {
  console.log(await fetch(door, { method: 'POST', body: '"stop"' }).then((r) => r.text(), () => 'Nothing to stop.'))
} else {
  try {
    const list = wanted(args)
    const up = await fetch(door, { method: 'POST', body: JSON.stringify(list) }).catch(() => undefined)
    if (up) console.log(await up.text())
    else {
      const once = await studio()
      console.log(await once.take(list))
      await once.close()
    }
  } catch (e) {
    console.error(e.message)
    process.exit(1)
  }
}
