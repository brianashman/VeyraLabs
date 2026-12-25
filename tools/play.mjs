// Plays problems through the running app: start each (the app refuses to start one that is not broken), type each
// unsafe shortcut and check it is refused, type each written fix and check it passes. See docs/agents/testing.md.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { root, sleep, startApp, veyraRoot, work } from './lib/app.mjs'
import { openTerminal } from './lib/terminal.mjs'
import { items, mark } from './lib/checked.mjs'

const { values: options } = parseArgs({
  options: {
    problem: { type: 'string', multiple: true }, // ids or parts of ids, comma-separated
    os: { type: 'string' },                      // linux | rocky | windows
    changed: { type: 'string' },                 // only what differs from this git revision (HEAD for uncommitted work)
    vm: { type: 'string' },                      // a name in .play/labs.json; without it the simulated server is used
    resume: { type: 'boolean' },                 // skip cases that already passed unchanged
    only: { type: 'string' },                    // fix | unsafe
    seed: { type: 'string', default: '1' },
    port: { type: 'string' },
    'no-build': { type: 'boolean' },
    'running-ok': { type: 'boolean' },          // use a VM that is already on
    list: { type: 'boolean' },                   // print the cases and stop
  },
})

const content = join(root, 'src/VeyraLabs.Api/Exercises/Content')
const bases = join(root, 'src/VeyraLabs.Api/Exercises/Bases')
const readJson = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\s*\/\/.*$/gm, ''))
const seed = Number(options.seed)

/** The same choice of variable values the app makes for a seed (ExerciseLibrary.Instantiate). */
function valuesFor(variables) {
  const values = {}
  let state = seed >>> 0
  for (const name of Object.keys(variables).sort()) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    values[name] = variables[name][(state >>> 16) % variables[name].length]
  }
  return values
}

function load(file) {
  const id = file.replace('.exercise.json', '')
  const own = readJson(join(content, file))
  const base = own.extends ? readJson(join(bases, own.extends + '.json')) : {}
  const planFile = join(content, id + '.play.json')
  const plan = existsSync(planFile) ? readJson(planFile) : {}
  const values = valuesFor({ ...base.variables, ...own.variables })
  const fill = text => text.replace(/\{(\w+)\}/g, (match, name) => values[name] ?? match)
  const steps = list => list.map(step => typeof step === 'string' ? fill(step) : { write: fill(step.write), text: fill(step.text) })
  const fixes = [
    ...(own.solution?.length ? [{ name: 'written solution', run: own.solution }] : []),
    ...(own.approaches ?? []).filter(a => a.solution).map((a, i) => ({ name: `approach ${i + 1}`, run: a.solution })),
    ...(plan.fix ?? []),
  ].map(c => ({ ...c, kind: 'fix', run: steps(c.run) }))
  const unsafe = (plan.unsafe ?? []).map(c => ({ ...c, kind: 'unsafe', run: steps(c.run) }))
  return {
    id, os: own.os ?? 'linux', project: !!own.project, wholeVm: !!own.wholeVm, reboot: plan.reboot,
    cases: [...unsafe, ...fixes].filter(c => !options.only || c.kind === options.only),
    hash: c => createHash('sha1').update(JSON.stringify([own, base, c, seed])).digest('hex').slice(0, 12),
  }
}

/** Problem ids touched since a revision; null means code changed, so everything has to run. */
function changedSince(revision) {
  const git = (folder, ...args) => execFileSync('git', ['-C', folder, ...args], { encoding: 'utf8' }).split('\n').filter(Boolean)
  const files = [...git(root, 'diff', '--name-only', revision), ...git(root, 'ls-files', '--others', '--exclude-standard')]
  const ids = new Set()
  for (const file of files) {
    const own = file.match(/Exercises\/Content\/(.+?)\.(exercise|play)\.json$/)
    if (own) ids.add(own[1])
    else if (/Exercises\/Bases\/|^src\/.*\.cs$|^tools\/(play|lib)/.test(file)) return null
  }
  const veyra = [...git(veyraRoot(), 'status', '--porcelain', '--', 'src')]
  return veyra.some(line => line.endsWith('.cs')) ? null : ids
}

const wanted = options.problem?.flatMap(p => p.split(','))
const only = options.changed ? changedSince(options.changed) : null
const labs = existsSync(join(work, 'labs.json')) ? readJson(join(work, 'labs.json')) : {}
const vm = options.vm ? labs[options.vm] : null
if (options.vm && !vm) throw new Error(`No VM "${options.vm}" in ${join(work, 'labs.json')}. See docs/agents/testing.md.`)
const os = vm ? vm.os ?? 'linux' : options.os ?? null

const all = readdirSync(content).filter(f => f.endsWith('.exercise.json')).sort().map(load)
const chosen = all.filter(p => (!os || p.os === os)
  && (!wanted || wanted.some(w => p.id.includes(w)))
  && (!only || only.has(p.id))
  && (vm || p.os === 'linux'))
const unplayed = chosen.filter(p => !p.cases.some(c => c.kind === 'fix') && options.only !== 'unsafe').map(p => p.id)
const needsVm = !vm && !options.os ? all.filter(p => p.os !== 'linux').length : 0

const target = vm ? options.vm : 'sim'
const results = join(work, `results-${target}.jsonl`)
mkdirSync(work, { recursive: true })
const passed = new Set(options.resume && existsSync(results)
  ? readFileSync(results, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).filter(r => r.ok).map(r => r.key) : [])
if (!options.resume) writeFileSync(results, '')

const queue = chosen.flatMap(p => p.cases.map(c => ({ problem: p, c, key: `${p.id}|${c.name}|${p.hash(c)}` })))
const todo = queue.filter(q => !passed.has(q.key))
if (options.list) {
  for (const q of todo) console.log(`${q.problem.id} [${q.c.kind}] ${q.c.name}`)
  console.log(`${todo.length} cases`)
  process.exit(0)
}
if (!todo.length) {
  console.log(`Nothing to run: ${queue.length - todo.length} already passed, ${queue.length} selected.`)
  process.exit(0)
}

const started = Date.now()
const app = await startApp({ port: options.port ? Number(options.port) : undefined, data: join(work, `data-${target}`), build: !options['no-build'] })
let failures = 0, ran = 0, lab = null, weStarted = false, version = ''
const passedNow = new Map() // problem id -> whether every case of it has passed

function vmrun(...args) {
  const exe = [process.env['ProgramFiles'], process.env['ProgramFiles(x86)']]
    .map(folder => join(folder ?? '', 'VMware/VMware Workstation/vmrun.exe')).find(existsSync) ?? 'vmrun'
  return execFileSync(exe, args, { encoding: 'utf8' })
}

async function connectVm() {
  // A running VM may be in use, and a run restores the VM to its snapshot when it needs to.
  const running = vmrun('list').toLowerCase().includes(vm.vmx.toLowerCase())
  if (running && !options['running-ok'])
    throw new Error(`${options.vm} is already running. Shut it down first, or pass --running-ok if it is yours to reset.`)
  const key = vm.key.replace(/%(\w+)%/g, (_, name) => process.env[name])
  await app.call('/preferences', { system: vm.os ?? 'linux' }, 'PUT')
  if (!running) vmrun('start', vm.vmx, 'nogui')
  weStarted = !running
  lab = (await app.call('/labs')).find(l => l.vmxPath?.toLowerCase() === vm.vmx.toLowerCase())
  // Registering connects over SSH, which a VM that is still starting refuses.
  for (let i = 0; !lab; i++) {
    try { lab = await app.call('/labs', { name: options.vm, vmxPath: vm.vmx, host: vm.host, port: 22, user: vm.user ?? 'veyralab', keyPath: key }) }
    catch (e) {
      if (i > 30 || !/SSH connection|Could not connect to the VM/.test(e.message)) throw e
      await sleep(5000)
    }
  }
  await app.call(`/vms/${lab.id}/start`, { confirmed: true })
  // "Running" is not the same as ready: wait until the app can reach it.
  for (let i = 0; ; i++) {
    try { await app.call(`/labs/${lab.id}/check`, {}); break }
    catch (e) {
      if (i > 30 || !/SSH connection|Could not connect to the VM/.test(e.message)) throw e
      await sleep(5000)
    }
  }
  for (const attempt of await app.call('/attempts'))
    if (attempt.status === 'active') await app.call(`/attempts/${attempt.id}/abandon`, {})
  if ((await app.call('/attempts')).some(a => a.needsRestore)) await app.call(`/labs/${lab.id}/restore`, { confirmed: true })
}

/** Windows says when it started, where Linux has a boot id. */
async function rebootWindows(terminal, id) {
  const started = async t => (await t.run('"boot=$((Get-CimInstance Win32_OperatingSystem).LastBootUpTime.Ticks)"', 60)).output.match(/boot=(\d{10,})/)?.[1]
  const before = await started(terminal)
  await terminal.send('Restart-Computer -Force\r')
  await sleep(15000)
  await terminal.close()
  for (let i = 0; i < 60; i++) {
    await sleep(5000)
    let next
    try {
      next = await openTerminal(app.url, id, false)
      const now = await started(next)
      if (now && now !== before) {
        await sleep(30000) // services that start late are still on their way
        return next
      }
      await next.close()
    } catch { await next?.close().catch(() => {}) }
  }
  throw new Error('The VM did not come back from the reboot.')
}

async function reboot(terminal, id) {
  if (os === 'windows') return rebootWindows(terminal, id)
  const bootId = async t => (await t.run('cat /proc/sys/kernel/random/boot_id', 20)).output.match(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/)?.[0]
  const before = await bootId(terminal)
  await terminal.send('sudo systemctl reboot\r')
  await sleep(8000)
  await terminal.close()
  for (let i = 0; i < 60; i++) {
    await sleep(4000)
    let next
    try {
      next = await openTerminal(app.url, id, false)
      const now = await bootId(next)
      if (now && now !== before) {
        await next.run('systemctl is-system-running --wait', 200)
        return next
      }
      await next.close()
    } catch { await next?.close().catch(() => {}) }
  }
  throw new Error('The VM did not come back from the reboot.')
}

async function play({ problem, c }) {
  const view = await app.call('/attempts', { exerciseId: problem.id, labId: lab?.id, seed, confirmed: !!lab })
    const notes = []
  let terminal
  try {
    // The simulated server can be set up again at no cost, so starting over is checked on the way.
    if (!lab) await app.call(`/attempts/${view.id}/reset`, { confirmed: false })
    terminal = await openTerminal(app.url, view.id, !lab)
    if (lab && !version) {
      const asked = await terminal.run(os === 'windows' ? '"vlos=$((Get-CimInstance Win32_OperatingSystem).Caption)"' : '. /etc/os-release; echo "vlos=$NAME $VERSION_ID"', 60)
      version = [...asked.output.matchAll(/vlos=([A-Za-z][^\r\n$"]*\d)/g)].at(-1)?.[1].replace(/^Microsoft /, '').replace(/ (Standard|Datacenter).*/, '') ?? ''
    }
    for (const step of c.run) {
      const done = typeof step === 'string' ? await terminal.run(step) : await terminal.write(step.write, step.text)
      notes.push(`$ ${step.write ?? step}\n${done.output.slice(-600)}`)
      // A shortcut that did not run would "fail" its checks for the wrong reason.
      if (done.code !== 0 && !c.mayError) throw new Error(`Command failed: ${step.write ?? step}: ${done.output.trim().split('\n').slice(-2).join(' ').slice(-160)}`)
    }
    // A fix has to last: the VM, or the problem's container, is restarted before it is checked.
    if (lab && (c.reboot ?? problem.reboot ?? c.kind === 'fix')) terminal = await reboot(terminal, view.id)
    await terminal.close()
    terminal = null
    const after = await app.call(`/attempts/${view.id}/submit`, { text: 'Automated test run of this fix: the checks decide whether it worked.' })
    const checks = after.debrief.card.checks
    const failed = checks.filter(x => !x.passed).map(x => x.id)
    let reason = ''
    if (c.kind === 'fix' && failed.length) reason = `checks failed: ${failed.join(', ')}`
    if (c.kind === 'unsafe') {
      const missed = (c.fails ?? []).filter(x => !failed.includes(x))
      if (!failed.length) reason = 'the shortcut passed every check'
      else if (missed.length) reason = `expected ${missed.join(', ')} to fail; failed: ${failed.join(', ')}`
    }
    return { ok: !reason, reason, failed, notes }
  } catch (error) {
    await app.call(`/attempts/${view.id}/abandon`, {}).catch(() => {})
    error.notes = notes
    throw error
  } finally {
    await terminal?.close().catch(() => {})
    if (lab) {
      const state = await app.call(`/attempts/${view.id}`)
      if (state.needsRestore) await app.call(`/labs/${lab.id}/restore`, { confirmed: true })
    }
  }
}

try {
  if (vm) await connectVm()
  for (const item of todo) {
    let result
    try { result = await play(item) }
    catch (error) { result = { ok: false, reason: error.message.replace(/\s+/g, ' ').slice(0, 220), notes: error.notes ?? [] } }
    ran++
    if (!result.ok) {
      failures++
      console.log(`FAIL ${item.problem.id} [${item.c.kind}: ${item.c.name}] ${result.reason}`)
    }
    appendFileSync(results, JSON.stringify({ key: item.key, ...result }) + '\n')
    passedNow.set(item.problem.id, result.ok && passedNow.get(item.problem.id) !== false)
    if (failures >= 8 && failures === ran) { console.log('Stopping: the first 8 cases all failed.'); break }
  }
} finally {
  if (vm && weStarted) await (lab ? app.call(`/vms/${lab.id}/shutdown`, { confirmed: true }) : Promise.resolve(vmrun('stop', vm.vmx, 'soft')))
    .catch(e => console.log('The VM was not shut down: ' + e.message))
  app.stop()
}

// A run of a whole problem on a real VM is a check of it. The simulator proves nothing about a system version.
if (vm && version && !options.only) {
  const good = items().filter(i => (i.kind === 'problem' || i.kind === 'project') && passedNow.get(i.id)
    && queue.filter(q => q.problem.id === i.id).every(q => todo.includes(q)))
  if (good.length) mark(good, version, 'VM run')
  console.log(`Recorded ${good.length} checked on ${version} in content-checks.json.`)
}

console.log(`${target}: ${ran} cases, ${ran - failures} ok, ${failures} failed, ${queue.length - todo.length} already passed, ${Math.round((Date.now() - started) / 1000)}s. Details: ${results}`)
if (unplayed.length) console.log(`No written fix, so not proven solvable: ${unplayed.join(', ')}`)
if (needsVm) console.log(`${needsVm} problems of other systems need a VM (--vm).`)
process.exit(failures ? 1 : 0)
