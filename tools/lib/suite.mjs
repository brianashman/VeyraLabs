// The browser tests: which a change needs, a port of this copy's own, and one full run at a time on this computer.
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { heavy } from '../heavy.mjs'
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

// Files of nothing but objects, each in a function of its own, which ".\\vl asset" can show and check one at a time.
const assetFile = /^web\/src\/cases\/(props|smallprops|dataprops|equipment|fittings|datacenter\/hardware|warehouse\/yard)\.ts$/

/**
 * The objects a change is confined to, and the files that hold them; null when an asset file changed anywhere but
 * inside an exported object, which may reach others.
 */
export function assetsChanged(files, since) {
  const names = new Set(), held = files.filter(f => assetFile.test(f))
  for (const file of held) {
    const diff = execFileSync('git', ['-C', root, 'diff', '-U0', since ?? 'HEAD', '--', file], { encoding: 'utf8' })
    const hunks = [...diff.matchAll(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm)]
    if (!hunks.length) return null // a new file
    const lines = readFileSync(join(root, file), 'utf8').split(/\r?\n/)
    for (const [, from, count = '1'] of hunks) {
      if (count === '0') return null // something was taken out: no telling what used it
      for (let at = Number(from) - 1; at < Number(from) - 1 + Number(count); at++) {
        if (/^\s*($|\/\/|\/\*|\*)/.test(lines[at])) continue
        let top = at
        while (top > 0 && !/^(export |function |const |let |type |class |import )/.test(lines[top])) top--
        const name = lines[top].match(/^export (?:function (\w+)|const (\w+) = [^\n]*(?:=>|make\())/)
        if (!name) return null
        names.add(name[1] ?? name[2])
      }
    }
  }
  return { names: [...names], files: held }
}

/** A place where one of these objects stands, going by who imports it. */
export function placeWith(names) {
  const where = { 'secops/': 'security', 'cases/clinic': 'clinic', 'cases/warehouse/': 'warehouse', 'cases/datacenter/': 'hall' }
  for (const [folder, place] of Object.entries(where)) {
    const found = spawnSync('git', ['-C', root, 'grep', '-qwE', names.join('|'), '--', `web/src/${folder}*.ts`, `:!web/src/cases/datacenter/hardware.ts`, ':!web/src/cases/warehouse/yard.ts'])
    if (found.status === 0) return place
  }
}

const literal = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g

/**
 * The files whose only change is the wording of sentences (quoted text with a space in it, so not ids or keys), and
 * the specs that quote the old wording; a change of anything else in a file leaves the file out.
 */
export function wordsChanged(files, since) {
  const held = [], old = []
  for (const file of files.filter(f => /^web\/src\/.*\.tsx?$/.test(f))) {
    const lines = execFileSync('git', ['-C', root, 'diff', '-U0', since ?? 'HEAD', '--', file], { encoding: 'utf8' }).split(/\r?\n/)
    const side = mark => lines.filter(l => l.startsWith(mark) && !l.startsWith(mark.repeat(3))).map(l => l.slice(1))
    const before = side('-'), after = side('+'), bare = l => l.replace(literal, s => (s.includes(' ') ? '"…"' : s))
    if (!before.length || before.length !== after.length || before.some((l, i) => bare(l) !== bare(after[i]))) continue
    held.push(file)
    before.forEach((l, i) => {
      const now = after[i].match(literal) ?? []
      ;(l.match(literal) ?? []).forEach((s, j) => { if (s !== now[j]) old.push(s.slice(1, -1)) })
    })
  }
  const specs = [...new Set(old.flatMap(text => {
    const found = spawnSync('git', ['-C', root, 'grep', '-lF', '-e', text, '--', 'web/e2e/*.spec.ts'], { encoding: 'utf8' }).stdout
    return [...found.matchAll(/(\w+)\.spec\.ts/g)].map(m => m[1])
  }))]
  return { files: held, specs }
}

// What each file takes, in seconds, to share them out evenly. One not named here counts as 20.
const takes = { wcag: 60, people: 62, focus: 48, walk: 22, night: 2, app: 40, paths: 15, partner: 10, preload: 10, settings: 20 }

/**
 * Runs these spec files (all when null), side by side where there is memory for it: each share has its own app, port,
 * database and results, so every test meets what it would alone. The files of one share still run one test at a time.
 */
export async function runSpecs(specs, env) {
  const web = join(root, 'web')
  const names = specs ?? readdirSync(join(web, 'e2e')).flatMap(f => f.match(/^(\w+)\.spec\.ts$/)?.[1] ?? [])
  // One browser at a time: the computer is shared, with other projects too. VEYRALABS_WAYS=2 shares the files out.
  const ways = Math.min(names.length, Number(process.env.VEYRALABS_WAYS) || 1)
  const shares = Array.from({ length: ways }, () => ({ names: [], load: 0 }))
  for (const name of [...names].sort((a, b) => (takes[b] ?? 20) - (takes[a] ?? 20))) {
    const least = shares.reduce((a, b) => (b.load < a.load ? b : a))
    least.names.push(name)
    least.load += takes[name] ?? 20
  }
  const started = (program, extra) => new Promise(done => {
    let output = ''
    const child = spawn(program, { cwd: web, shell: true, env: { ...env, ...extra }, windowsHide: true })
    for (const pipe of [child.stdout, child.stderr]) pipe.on('data', d => (output += d))
    child.on('close', status => done({ status, output }))
  })
  if (ways > 1) {
    const built = await started('npx vite build --outDir .e2e/wwwroot --emptyOutDir --logLevel warn && dotnet build ../src/VeyraLabs.Api -nologo -v q', {})
    if (built.status !== 0) return built
  }
  const port = Number(uiEnv().VEYRALABS_UI_PORT)
  const results = await Promise.all(shares.map((share, i) => started(
    `npx playwright test ${share.names.sort().map(n => n + '.spec').join(' ')} --reporter=../tools/lib/e2e-reporter.mjs --trace off --output=.e2e/results-${i}`,
    { VEYRALABS_UI_PORT: String(port + i), E2E_LOG: join(work, `e2e-${i}.log`), ...(ways > 1 ? { E2E_BUILT: '1' } : {}) })))
  let ok = 0, failed = 0, skipped = 0
  const said = []
  for (const r of results) {
    const count = r.output.match(/browser: (\d+) ok, (\d+) failed, (\d+) skipped/)
    if (!count) { said.push(r.output.trim().split('\n').slice(-15).join('\n')); continue }
    ok += Number(count[1]); failed += Number(count[2]); skipped += Number(count[3])
    said.push(...r.output.split(/\r?\n/).filter(l => /^FAIL/.test(l)))
  }
  said.push(`browser: ${ok} ok, ${failed} failed, ${skipped} skipped.${failed ? ` Details: ${join(work, 'e2e-*.log')}` : ''}`)
  return { status: results.every(r => r.status === 0) ? 0 : 1, output: said.join('\n') }
}

const alive = pid => { try { process.kill(pid, 0); return true } catch (e) { return e.code === 'EPERM' } }

/** Waits for this run's turn: one at a time in a copy, since they share its port, and one heavy step on the computer. */
export async function turn() {
  mkdirSync(work, { recursive: true })
  // The computer's turn first, always: taking the two in the other order could leave two runs waiting on each other.
  await heavy('browser tests', { rerun: true })
  await take(join(work, 'ui.lock'), 'Another browser test run in this copy')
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
