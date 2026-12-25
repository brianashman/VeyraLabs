// Shares the computer between copies. One heavy step (a build, a test run, a browser run, a measurement) at a time on
// the whole machine, below normal priority, with a quarter of the cores left alone. Stands on its own, so any copy,
// however old, can use it:   node <this file> <any command>
import { execFileSync, spawn } from 'node:child_process'
import { readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const lock = join(os.tmpdir(), 'veyralabs-heavy.lock')
// Nothing here takes this long unless it is stuck, and a stuck one must not hold everyone up for ever.
const longest = 20 * 60_000

const alive = (pid) => { try { process.kill(pid, 0); return true } catch (e) { return e.code === 'EPERM' } }

/** This process and everything it starts from now on: below normal, and off the first quarter of the cores. */
export function gentle() {
  try { os.setPriority(0, os.constants.priority.PRIORITY_BELOW_NORMAL) } catch { /* as it was */ }
  const count = os.cpus().length
  if (process.platform !== 'win32' || count < 4 || count > 62) return
  const mask = (1n << BigInt(count)) - (1n << BigInt(Math.ceil(count / 4)))
  try { execFileSync('powershell', ['-NoProfile', '-Command', `(Get-Process -Id ${process.pid}).ProcessorAffinity = ${mask}`], { stdio: 'ignore', windowsHide: true }) } catch { /* as it was */ }
}

/** Apps and drive browsers stay open and take no turn, so say which are open already, and in which folder. */
export function warnOpen() {
  if (process.platform !== 'win32') return
  try {
    const found = execFileSync('powershell', ['-NoProfile', '-Command',
      "Get-CimInstance Win32_Process -Filter \"Name='VeyraLabs.Api.exe' or Name='node.exe'\" | ForEach-Object { if ($_.Name -ne 'node.exe') { 'app|' + $_.ExecutablePath } elseif ($_.CommandLine -match 'drive\\.mjs\"? +--serve') { 'drive session|' + $_.CommandLine } }"],
      { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] })
    const open = new Set(found.split(/\r?\n/).filter(Boolean).map((line) => {
      const [kind, path] = line.split('|')
      return `${kind} in ${path.match(/[A-Za-z]:[\\/][^"]*?(?=[\\/](?:tools|src|bin|\.e2e|\.play)[\\/])/)?.[0] ?? path}`
    }))
    if (open.size) console.log(`Already open on this computer: ${[...open].join('; ')}. Each holds memory; close what you no longer need.`)
  } catch { /* only a warning */ }
}

/** Waits for the computer's one turn at heavy work, held until this process ends. Also makes it gentle. */
export async function heavy(what) {
  gentle()
  // Started by a step that holds the turn already.
  if (process.env.VEYRALABS_HEAVY) return
  for (let told = false; ;) {
    try {
      writeFileSync(lock, JSON.stringify({ pid: process.pid, what, where: process.cwd() }), { flag: 'wx' })
      break
    } catch (e) { if (e.code !== 'EEXIST') throw e }
    let holder, age = 0
    try { age = Date.now() - statSync(lock).mtimeMs; holder = JSON.parse(readFileSync(lock, 'utf8')) } catch { /* going, or half written */ }
    if (holder ? !alive(holder.pid) || age > longest : age > 10_000) rmSync(lock, { force: true })
    else {
      if (!told) console.log(`Waiting for the turn at heavy work: ${holder ? `"${holder.what}" in ${holder.where}` : 'being taken'}.`)
      told = true
      await new Promise((done) => setTimeout(done, 2000))
    }
  }
  process.env.VEYRALABS_HEAVY = '1'
  process.on('exit', () => { try { if (JSON.parse(readFileSync(lock, 'utf8')).pid === process.pid) rmSync(lock) } catch { /* already gone */ } })
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => process.exit(130))
}

/** Lets the turn go before this process ends, for one that stays running. */
export function done() {
  try { if (JSON.parse(readFileSync(lock, 'utf8')).pid === process.pid) rmSync(lock) } catch { /* already gone */ }
  delete process.env.VEYRALABS_HEAVY
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2)
  if (!args.length) console.log('node heavy.mjs <command> [arguments]   run it when it is this command\'s turn')
  else {
    warnOpen()
    await heavy(args.join(' ').slice(0, 80))
    const line = args.length === 1 ? args[0] : args.map((a) => (/[\s|&<>^"]/.test(a) ? `"${a.replaceAll('"', '\\"')}"` : a)).join(' ')
    spawn(line, { shell: true, stdio: 'inherit', windowsHide: true }).on('close', (status) => process.exit(status ?? 1))
  }
}
