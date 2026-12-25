// Shares the computer between copies. One heavy step (a build, a test run, a browser run, a measurement) at a time on
// the whole machine, below normal priority, with a quarter of the cores left alone. Stands on its own, so any copy,
// however old, can use it:   node <this file> <any command>
import { execFileSync, spawn } from 'node:child_process'
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const lock = join(os.tmpdir(), 'veyralabs-heavy.lock')
// Nothing here takes this long unless it is stuck, and a stuck one must not hold everyone up for ever.
const longest = 20 * 60_000

// The owner comes first: while they use the app, new heavy work waits.
const seen = join(os.tmpdir(), 'veyralabs-playing.txt')
const answered = join(os.tmpdir(), 'veyralabs-playing-answer.txt')
const recent = (path, minutes) => { try { return Date.now() - statSync(path).mtimeMs < minutes * 60_000 } catch { return false } }
const look = `Add-Type -TypeDefinition 'using System;using System.Runtime.InteropServices;using System.Text;public static class U{[DllImport("user32.dll")]static extern IntPtr GetForegroundWindow();[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetWindowText(IntPtr h,StringBuilder s,int n);struct L{public uint size;public uint time;}[DllImport("user32.dll")]static extern bool GetLastInputInfo(ref L l);public static string Front(){var s=new StringBuilder(400);GetWindowText(GetForegroundWindow(),s,400);return s.ToString();}public static int Idle(){var l=new L();l.size=8;GetLastInputInfo(ref l);return unchecked(Environment.TickCount-(int)l.time)/1000;}}'
'front|' + [U]::Front(); 'idle|' + [U]::Idle(); Get-CimInstance Win32_Process -Filter "Name='VeyraLabs.Api.exe'" | ForEach-Object { 'app|' + $_.ExecutablePath }`

/** Why the owner counts as using the app just now, or undefined. Two signs, both needing an app that is running: their
 *  window in front is Veyra Labs and they touched mouse or keyboard lately, or a copy they run has just saved something.
 *  Their copies keep their data in .play/brian. Test browsers are headless and never in front. */
export function playing() {
  if (process.platform !== 'win32') return
  // Many may be waiting at once; one look every few seconds serves them all.
  try { if (recent(answered, 0.2)) return readFileSync(answered, 'utf8') || undefined } catch { /* look */ }
  const why = lookNow()
  try { writeFileSync(answered, why ?? '') } catch { /* next one looks too */ }
  return why
}

function lookNow() {
  let lines
  try {
    lines = execFileSync('powershell', ['-NoProfile', '-EncodedCommand', Buffer.from(look, 'utf16le').toString('base64')],
      { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }).split(/\r?\n/).map((l) => l.split('|'))
  } catch { return }
  const all = (kind) => lines.filter((l) => l[0] === kind).map((l) => l.slice(1).join('|'))
  const apps = all('app')
  if (apps.length && /Veyra ?Labs/.test(all('front')[0] ?? '') && Number(all('idle')[0]) < 180) writeFileSync(seen, '')
  if (recent(seen, 5)) return 'the owner was in the app within the last 5 minutes'
  for (const app of apps) {
    const copy = app.split(/[\\/]src[\\/]/)[0], data = join(copy, '.play', 'brian')
    let files = []
    try { files = readdirSync(data) } catch { continue }
    if (files.some((name) => name.startsWith('veyralabs.db') && !name.endsWith('-shm') && recent(join(data, name), 5)))
      return `the owner's copy in ${copy} saved something within the last 5 minutes`
  }
}

// Work without a browser: builds, type checks, lint, unit and world tests. It may go on beside the owner, gently.
const quiet = /^(cd \S+ (&&|;) )?(dotnet (build|publish|restore|test)|npm (run (build|lint|test)|ci|install|test)|node --test|(npx )?(vite build|tsc|eslint|oxlint|playwright test (-c|--config)[ =]\S*world)|(\.[\\/])?vl(\.cmd)? (rules|sim|lint))\b/

/** Returns once the owner is not using the app. Quiet work does not wait; it gets the lowest priority and a quarter of
 *  the cores. VEYRALABS_URGENT=1 skips all this, for the one thread it has been handed to. */
export async function whilePlaying(what) {
  if (process.env.VEYRALABS_URGENT === '1') return
  for (let told = false; ;) {
    const why = playing()
    if (!why) return
    if (quiet.test(what)) {
      console.log(`Going on slowly: ${why}.`)
      lowest()
      return
    }
    if (!told) console.log(`Waiting for the turn at heavy work: ${why}.`)
    told = true
    await new Promise((done) => setTimeout(done, 15_000))
  }
}

function lowest() {
  // A compiler server started elsewhere would not be held back.
  process.env.UseSharedCompilation = 'false'
  try { os.setPriority(0, os.constants.priority.PRIORITY_LOW) } catch { /* as it was */ }
  const count = os.cpus().length
  if (process.platform === 'win32' && count >= 4 && count <= 62) keepTo((1n << BigInt(count)) - (1n << BigInt(count - Math.floor(count / 4))))
}

const keepTo = (mask) => { try { execFileSync('powershell', ['-NoProfile', '-Command', `(Get-Process -Id ${process.pid}).ProcessorAffinity = ${mask}`], { stdio: 'ignore', windowsHide: true }) } catch { /* as it was */ } }

const alive = (pid) => { try { process.kill(pid, 0); return true } catch (e) { return e.code === 'EPERM' } }

/** This process and everything it starts from now on: below normal, and off the first quarter of the cores. */
export function gentle() {
  try { os.setPriority(0, os.constants.priority.PRIORITY_BELOW_NORMAL) } catch { /* as it was */ }
  const count = os.cpus().length
  if (process.platform !== 'win32' || count < 4 || count > 62) return
  const mask = (1n << BigInt(count)) - (1n << BigInt(Math.ceil(count / 4)))
  keepTo(mask)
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
  await whilePlaying(what)
  const mine = JSON.stringify({ pid: process.pid, what, where: process.cwd() })
  for (let told = false; ;) {
    try {
      writeFileSync(lock, mine, { flag: 'wx' })
      break
    } catch (e) { if (e.code !== 'EEXIST') throw e }
    let holder, age = 0
    try { age = Date.now() - statSync(lock).mtimeMs; holder = JSON.parse(readFileSync(lock, 'utf8')) } catch { /* going, or half written */ }
    // A hold put on for the owner is no turn taken: quiet work takes the turn over it, so that it still goes one at a time.
    if (quiet.test(what) && holder?.what?.startsWith('held:')) {
      writeFileSync(lock, mine)
      await new Promise((done) => setTimeout(done, 300))
      try { if (readFileSync(lock, 'utf8') === mine) break } catch { /* taken back */ }
      continue
    }
    // Urgent work does not wait for a hold that was put on for the owner.
    if (process.env.VEYRALABS_URGENT === '1' && holder?.what?.startsWith('held:')) { process.env.VEYRALABS_HEAVY = '1'; return }
    if (holder ? !alive(holder.pid) || age > longest : age > 10_000) rmSync(lock, { force: true })
    else {
      if (!told) console.log(`Waiting for the turn at heavy work: ${holder ? `"${holder.what}" in ${holder.where}` : 'being taken'}.`)
      told = true
      await new Promise((done) => setTimeout(done, 2000))
    }
  }
  // The wait for the turn may have been long, and the owner may have sat down meanwhile.
  if (playing() && process.env.VEYRALABS_URGENT !== '1' && !quiet.test(what)) { done(); return heavy(what) }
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
