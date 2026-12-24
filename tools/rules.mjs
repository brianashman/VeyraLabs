// ".\vl rules": the rules of a place played step by step, with no browser and no server. Each step is a line of
// JavaScript over the exports of the modules named first.
import { createContext, runInContext } from 'node:vm'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { root } from './lib/app.mjs'

const help = `Play a place's rules with no browser, in about a second.

  .\\vl rules world/beacon "w = start(5)" "w = wait(600)" "w.tally" "goals(w)" "report(w).outcome"

The first word names a module under web/src (several with commas; later ones win). Every export is a name. State stays
between steps, and whatever a step adds to w's record is printed. For a world (a module with "book"): wait(seconds),
until(w => ..., most), act(site, "what was done"). "names" lists the exports.`

const [which, ...steps] = process.argv.slice(2)
if (!which || which === '--help') { console.log(help); process.exit(0) }

const web = join(root, 'web')
const { createServer } = await import(pathToFileURL(createRequire(join(web, 'package.json')).resolve('vite')).href.replace(/index\.cjs$/, 'dist/node/index.js'))
const vite = await createServer({ root: web, configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } })
const scope = { console }
try {
  for (const name of which.split(',')) Object.assign(scope, await vite.ssrLoadModule(`/src/${name}${/\.tsx?$/.test(name) ? '' : '.ts'}`))
  const exported = Object.keys(scope).filter((n) => n !== 'console')
  if (scope.book) {
    const engine = await vite.ssrLoadModule('/src/world/engine.ts')
    scope.wait = (seconds, from = scope.w) => { for (let i = 0; i < seconds; i++) from = engine.step(from, scope.book); return from }
    scope.until = (done, most = 2400, from = scope.w) => { for (let i = 0; i < most && !done(from); i++) from = engine.step(from, scope.book); return from }
    scope.act = (site, what, from = scope.w) => engine.outside(from, scope.book, site, what)
  }
  createContext(scope)
  let told = 0
  const show = (value) => {
    const text = typeof value === 'function' ? '(a function)' : JSON.stringify(value, (_, v) => v instanceof Map ? Object.fromEntries(v) : v instanceof Set ? [...v] : v)
    if (text !== undefined) console.log(text.length > 1500 ? `${text.slice(0, 1500)} … (${text.length} characters)` : text)
  }
  for (const step of steps) {
    console.log(`> ${step}`)
    const assigns = /^\s*(?:const |let |var )?[\w.]+\s*=[^=]/.test(step)
    const value = step === 'names' ? exported.join(', ') : runInContext(step.replace(/^\s*(const|let) /, 'var '), scope)
    if (!assigns) show(value)
    const record = scope.w?.record
    if (record) {
      if (record.length < told) told = 0
      for (const e of record.slice(told)) console.log(`  ${String(e.at).padStart(4)}s ${e.harm ? `[${e.harm}] ` : ''}${e.from ? `${e.from}: ` : ''}${e.text}`)
      told = record.length
    }
  }
} catch (e) {
  console.log(`FAIL ${e.message}`)
  process.exitCode = 1
} finally {
  await vite.close()
}
