// A private app, a Vite dev server (so edits show at once) and a headless browser, started once and kept.
// Used by "vl shots" and "vl drive".
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { root, sleep, startApp, veyraRoot } from './app.mjs'

/** When the newest file under a folder changed. */
export const changed = (folder, skip = /^(bin|obj|node_modules)$/) => readdirSync(folder, { withFileTypes: true })
  .reduce((newest, f) => skip.test(f.name) ? newest
    : Math.max(newest, f.isDirectory() ? changed(join(folder, f.name), skip) : statSync(join(folder, f.name)).mtimeMs), 0)
export const serverChanged = () => Math.max(changed(join(root, 'src')), changed(join(veyraRoot(), 'src')))

/** The app is built and started on `port`, the pages are served on the port after it. */
export async function studio({ port, data }) {
  let app = await startApp({ port, data }), built = serverChanged()
  const web = join(root, 'web'), url = `http://localhost:${port + 1}`
  const vite = spawn('node', [join(web, 'node_modules/vite/bin/vite.js'), '--port', String(port + 1), '--strictPort', '--bypass-lock'],
    { cwd: web, env: { ...process.env, VEYRALABS_BACKEND: app.url }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
  // Vite refuses a second dev server for one folder unless told, and shots and drive may both be open.
  let said = ''
  for (const out of [vite.stdout, vite.stderr]) out.on('data', (part) => (said = (said + part).slice(-600)))
  process.on('exit', () => vite.kill())
  for (let i = 0; !await fetch(url).then((r) => r.ok, () => false); i++) {
    if (i > 120 || vite.exitCode !== null) throw new Error('The web server did not start. ' + said)
    await sleep(250)
  }
  const { chromium } = createRequire(join(web, 'package.json'))('@playwright/test')
  const args = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']
  const browser = await chromium.launch({ channel: 'msedge', args }).catch(() => chromium.launch({ args }))
  return {
    url, browser,
    /** A page that never takes the real mouse: capturing it is only pretended, and the app sees it as held. */
    async page(errors, full = false) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
      // A windowless browser still captures the real mouse of whoever is at this computer, so the pages get a stand-in.
      await context.addInitScript(() => {
        let holder = null
        const change = (next) => { if (next === holder) return; holder = next; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))) }
        Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get: () => holder })
        Document.prototype.exitPointerLock = () => change(null)
        Element.prototype.requestPointerLock = function () { change(this); return Promise.resolve() }
      })
      // Drawn as little as possible unless a picture is being taken (web/src/places/thrifty.ts).
      await context.addInitScript((spare) => { if (localStorage.getItem('veyralabs.thrifty') === null) localStorage.setItem('veyralabs.thrifty', spare) }, full ? '0' : '1')
      const page = await context.newPage()
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)))
      await page.addInitScript(() => {
        let holder = null
        const change = (next) => { if (next !== holder) { holder = next; setTimeout(() => document.dispatchEvent(new Event('pointerlockchange'))) } }
        Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get: () => holder })
        Document.prototype.exitPointerLock = () => change(null)
        Element.prototype.requestPointerLock = function () { change(this); return Promise.resolve() }
      })
      return page
    },
    /** Builds and starts the app again if server code or content changed since it was built. */
    async fresh() {
      if (serverChanged() === built) return false
      app.stop()
      await sleep(500)
      built = serverChanged()
      app = await startApp({ port, data })
      return true
    },
    close: async () => { await browser.close(); vite.kill(); app.stop() },
  }
}
