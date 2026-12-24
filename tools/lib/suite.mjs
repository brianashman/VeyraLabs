// The browser tests: which a change needs, a port of this copy's own, and one full run at a time on this computer.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { root, sleep, toolPort, veyraRoot, work } from './app.mjs'

/** The port the browser tests use, unless VEYRALABS_UI_PORT says otherwise. */
export const uiEnv = () => ({ VEYRALABS_UI_PORT: process.env.VEYRALABS_UI_PORT ?? String(toolPort(6)) })

const pages = ['app', 'paths', 'partner', 'preload', 'settings', 'wcag']
const places = ['people', 'focus', 'night', 'walk']

/** The spec files that can notice these changes: a list, empty for none, or null for all of them. */
export function specsFor(files) {
  const found = new Set()
  for (const file of files) {
    const own = file.match(/^web\/e2e\/(\w+)\.spec\.ts$/)
    if (own) found.add(own[1])
    else if (/^web\/src\/night\//.test(file)) ['night', 'walk'].forEach(s => found.add(s))
    else if (/^web\/src\/(cases|places|secops|site|stage|world|screens)\/|^web\/src\/pages\/(DataCenter|Warehouse|Case|SecOps|Places)\w*\.tsx$/.test(file)) places.concat('wcag').forEach(s => found.add(s))
    else if (/^web\/src\/pages\/\w+\.tsx$/.test(file)) pages.forEach(s => found.add(s))
    // Anything else in the pages' code (shared parts, styles, the build) can reach every screen.
    else if (/^web\/(src|public)\/|^web\/(index\.html|vite\.config\.ts|package(-lock)?\.json|playwright\.config\.ts)$/.test(file)) return null
    else if (/^(src\/.*\.(cs|csproj)|Veyra:src\/)/.test(file)) ['app', 'paths', 'partner', 'settings'].forEach(s => found.add(s))
  }
  return [...found].filter(s => existsSync(join(root, `web/e2e/${s}.spec.ts`)))
}

const alive = pid => { try { process.kill(pid, 0); return true } catch (e) { return e.code === 'EPERM' } }

/** Waits for this run's turn. One run at a time in a copy, since they share its port; and for the whole suite, one at
 *  a time on the computer, which has memory for no more. */
export async function turn(whole) {
  mkdirSync(work, { recursive: true })
  await take(join(work, 'ui.lock'), 'Another browser test run in this copy')
  if (whole) await take(join(tmpdir(), 'veyralabs-full-suite.lock'), 'Another copy running the whole browser suite')
}

async function take(lock, what) {
  let told = false
  for (;;) {
    try {
      writeFileSync(lock, JSON.stringify({ pid: process.pid, root }), { flag: 'wx' })
      process.on('exit', () => rmSync(lock, { force: true }))
      process.on('SIGINT', () => process.exit(130))
      return
    } catch (e) { if (e.code !== 'EEXIST') throw e }
    let holder
    try { holder = JSON.parse(readFileSync(lock, 'utf8')) } catch { /* being written */ }
    if (holder && !alive(holder.pid)) rmSync(lock, { force: true })
    else {
      if (!told) console.log(`Waiting: ${what.toLowerCase()} (${holder?.root ?? 'starting'}).`)
      told = true
      await sleep(3000)
    }
  }
}

/** The commit of both repositories, or null with uncommitted work. */
function committed() {
  const git = (folder, ...a) => execFileSync('git', ['-C', folder, ...a], { encoding: 'utf8' }).trim()
  const dirty = folder => git(folder, 'status', '--porcelain').split('\n').some(l => l && !l.endsWith('packages.lock.json'))
  return [root, veyraRoot()].some(dirty) ? null : [root, veyraRoot()].map(f => git(f, 'rev-parse', '--short', 'HEAD')).join(' + ')
}

const record = join(work, 'ui-passed.txt')
export const passedAlready = () => { const now = committed(); return now && existsSync(record) && readFileSync(record, 'utf8') === now ? now : null }
export function remember() {
  const now = committed()
  if (now) { mkdirSync(work, { recursive: true }); writeFileSync(record, now) }
}
