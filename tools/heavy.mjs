// Shares the computer between copies. Heavy steps (builds, test runs, browser runs, measurements) take turns, first
// come first served with the merge branch ahead: two at once while the computer is calm, else one. They run below normal priority, with a quarter of the cores left alone. Stands on its own, so any copy,
// however old, can use it:   node <this file> <any command>
import { execFile, execFileSync, spawn } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

// Older copies of this file know only the first turn, and take it whenever it is free.
const locks = ['veyralabs-heavy.lock', 'veyralabs-heavy-2.lock'].map((name) => join(os.tmpdir(), name))
const queue = join(os.tmpdir(), 'veyralabs-queue')
// The turn this process holds, and when it first asked, which it keeps if it has to start over.
let held, since
// Nothing here takes this long unless it is stuck, and a stuck one must not hold everyone up for ever.
const longest = 20 * 60_000

// The owner comes first: while they use the app, new heavy work waits.
const seen = join(os.tmpdir(), 'veyralabs-inapp.txt')
const answered = join(os.tmpdir(), 'veyralabs-inapp-answer.txt')
const recent = (path, minutes) => { try { return Date.now() - statSync(path).mtimeMs < minutes * 60_000 } catch { return false } }
const look = `Add-Type -TypeDefinition 'using System;using System.Runtime.InteropServices;using System.Text;public static class U{[DllImport("user32.dll")]static extern IntPtr GetForegroundWindow();[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetWindowText(IntPtr h,StringBuilder s,int n);[DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);public static int Owner(){uint p;GetWindowThreadProcessId(GetForegroundWindow(),out p);return (int)p;}struct L{public uint size;public uint time;}[DllImport("user32.dll")]static extern bool GetLastInputInfo(ref L l);public static string Front(){var s=new StringBuilder(400);GetWindowText(GetForegroundWindow(),s,400);return s.ToString();}public static int Idle(){var l=new L();l.size=8;GetLastInputInfo(ref l);return unchecked(Environment.TickCount-(int)l.time)/1000;}}'
'vm|' + (Get-Process vmware-vmx -ErrorAction SilentlyContinue | Measure-Object WorkingSet64 -Sum).Sum; 'front|' + [U]::Front(); 'owner|' + (Get-Process -Id ([U]::Owner())).ProcessName; 'idle|' + [U]::Idle(); Get-CimInstance Win32_Process -Filter "Name='VeyraLabs.Api.exe'" | ForEach-Object { 'app|' + $_.ExecutablePath }`

// A browser or the app's own window showing one of its pages. Not the Claude app, whose project has the same name.
export const inTheApp = (program, title) => /^(msedge|chrome|firefox|brave|opera|vivaldi|VeyraLabs.*)$/i.test(program ?? '') &&
  /(^|· )Veyra ?Labs($| - | — | and \d+ more)/.test(title ?? '') && !/Claude/.test(title)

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

// The project's own lab machines, which its tests start: they are not the owner at work.
const labVms = /[\\/](Windows Server 2025|Rocky Linux 10|veyra-web-diag-lab|Ubuntu Server 64-bit)[\\/][^\\/]+\.vmx$/i
function onlyLabVms() {
  const vmrun = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles].map((folder) => join(folder ?? '', 'VMware', 'VMware Workstation', 'vmrun.exe')).find((path) => existsSync(path))
  if (!vmrun) return false
  try {
    const running = execFileSync(vmrun, ['list'], { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }).split(/\r?\n/).filter((line) => line.endsWith('.vmx'))
    return running.length > 0 && running.every((path) => labVms.test(path))
  } catch { return false }
}

function lookNow() {
  let lines
  try {
    lines = execFileSync('powershell', ['-NoProfile', '-EncodedCommand', Buffer.from(look, 'utf16le').toString('base64')],
      { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }).split(/\r?\n/).map((l) => l.split('|'))
  } catch { return }
  const all = (kind) => lines.filter((l) => l[0] === kind).map((l) => l.slice(1).join('|'))
  // A running virtual machine of several gigabytes is the owner testing: drawing beside it would make it look slow.
  if (Number(all('vm')[0]) > (test.vmMB ?? 2000) * 1e6 && !onlyLabVms()) return 'the owner is testing in a virtual machine'
  const apps = all('app')
  if (apps.length && inTheApp(all('owner')[0], all('front')[0]) && Number(all('idle')[0]) < 180) writeFileSync(seen, '')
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
const quiet = /^(cd \S+ (&&|;) )?(dotnet (build|publish|restore|test)|npm (--prefix \S+ )?(run (build|lint|test)|ci|install|test)|node --test|(npx )?(--prefix \S+ )?(vite build|tsc|eslint|oxlint|playwright test (-c|--config)[ =]\S*world)|(\.[\\/])?vl(\.cmd)? (rules|sim|lint))\b/

/** Returns once the owner is not using the app. Quiet work does not wait; it gets the lowest priority and a quarter of
 *  the cores. VEYRALABS_URGENT=1 skips all this, for the one thread it has been handed to. */
export async function whilePlaying(what) {
  if (process.env.VEYRALABS_URGENT === '1') return
  for (let told = false; ;) {
    const why = playing()
    if (!why) return
    if (!draws(what)) {
      console.log(`Going on slowly: ${why}.`)
      lowest()
      return
    }
    if (!told) console.log(`Waiting for the turn at heavy work: ${why}.`)
    told = true
    await new Promise((done) => setTimeout(done, 15_000))
  }
}

let slowed = false
function lowest() {
  slowed = true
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

// The guard. While a step runs under this file, it watches the whole computer. A spike that lasts keeps new steps out,
// then holds this step to fewer cores, then stops it and puts it back in the queue. A step far over its usual time is
// stopped. It only ever touches processes this step started. Everything it does goes in one log.
export const guardLog = join(os.tmpdir(), 'veyralabs-guard.log')
const hot = join(os.tmpdir(), 'veyralabs-hot.txt')
const test = JSON.parse(process.env.VEYRALABS_GUARD_TEST ?? '{}')
const cpuMost = test.cpu ?? 85, freeLeast = test.freeMB ?? 3000, stepSeconds = test.seconds ?? 30, every = test.every ?? 5

const note = (text) => {
  console.log(`Guard: ${text}`)
  try { appendFileSync(guardLog, `${new Date().toISOString()} [${process.pid} ${process.cwd()}] ${text}\n`) } catch { /* said above */ }
}

// Minutes after which a step of this kind is taken to hang. Several kinds in one command: the longest.
const usual = [[/vl(\.cmd|\.mjs)? (check|ui)|browser tests|playwright test/, 25], [/dotnet (build|publish|restore)|npm (ci|install)|npm run build/, 12],
  [/dotnet test/, 10], [/vl(\.cmd|\.mjs)? (shots|asset|sim)|drive\.mjs|stage-check/, 10], [/\b(tsc|oxlint|eslint|lint)\b|node --test|config\S*world/, 6]]
const limit = (what) => test.limit ?? (Math.max(0, ...usual.filter(([kind]) => kind.test(what)).map(([, minutes]) => minutes)) || 20)

const sample = () => new Promise((done) => {
  const script = `$o = Get-CimInstance Win32_OperatingSystem; 'free|' + [int]($o.FreePhysicalMemory / 1024); 'cpu|' + (Get-CimInstance Win32_Processor | Measure-Object LoadPercentage -Average).Average
try { 'gpu|' + (nvidia-smi --query-gpu=memory.used,memory.total --format=csv,noheader,nounits) } catch {}
Get-CimInstance Win32_Process | ForEach-Object { 'p|' + $_.ProcessId + '|' + $_.ParentProcessId + '|' + $_.CreationDate.Ticks + '|' + $_.Name + '|' + $(if ($_.Name -eq 'VeyraLabs.Api.exe') { $_.ExecutablePath } else { $_.CommandLine -replace '[\\r\\n|]', ' ' }) }`
  const run = execFile('powershell', ['-NoProfile', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { windowsHide: true, maxBuffer: 1 << 24, timeout: 60_000 }, (error, out) => {
    if (error) return done()
    const lines = out.split(/\r?\n/).map((l) => l.split('|')), one = (key) => lines.find((l) => l[0] === key)?.[1]
    done({ cpu: Number(one('cpu')), free: Number(one('free')), gpu: one('gpu'), sampler: run.pid,
      processes: lines.filter((l) => l[0] === 'p').map((l) => ({ id: +l[1], parent: +l[2], born: BigInt(l[3] || 0), name: l[4], line: l.slice(5).join('|') })) })
  })
})

/** What this step started: children of this process and theirs, and any seen earlier whose parent has since gone. A
 *  drive session is meant to stay open and closes itself, so it and what it started are left alone. */
function ours(now, known) {
  const byId = new Map(now.processes.map((p) => [p.id, p])), found = new Map()
  const keeps = (p) => p.id === now.sampler || /drive\.mjs"? +--serve/.test(p.line)
  const add = (p) => {
    if (found.has(p.id) || keeps(p)) return
    found.set(p.id, p)
    for (const child of now.processes) if (child.parent === p.id && child.born >= p.born) add(child)
  }
  const me = byId.get(process.pid)
  for (const child of now.processes) if (me && child.parent === me.id && child.born >= me.born) add(child)
  for (const [id, born] of known) if (byId.get(id)?.born === born) add(byId.get(id))
  for (const p of found.values()) known.set(p.id, p.born)
  return [...found.keys()]
}

const squeeze = (ids) => {
  const count = os.cpus().length
  if (!ids.length || count < 4 || count > 62) return
  const mask = (1n << BigInt(count)) - (1n << BigInt(count - Math.floor(count / 4)))
  execFile('powershell', ['-NoProfile', '-Command', `Get-Process -Id ${ids.join(',')} -ErrorAction SilentlyContinue | ForEach-Object { try { $_.ProcessorAffinity = ${mask}; $_.PriorityClass = 'Idle' } catch {} }`], { windowsHide: true }, () => {})
}

/** Apps, drive sessions and test runs in the work folders that did not come through the queue: listed now and then, and
 *  a drive session with no command for ten minutes is asked to close. Nothing here is killed. */
function strays(now, mine) {
  const stamp = join(os.tmpdir(), 'veyralabs-strays.txt')
  if (recent(stamp, test.strays ?? 10)) return
  writeFileSync(stamp, '')
  for (const p of now.processes) {
    const kind = p.name === 'VeyraLabs.Api.exe' ? 'app' : /drive\.mjs"? +--serve/.test(p.line) ? 'drive session' : p.name === 'testhost.exe' || /playwright[\\/].*cli\.js"? +test/.test(p.line) ? 'test run' : undefined
    const folder = p.line.match(/[A-Za-z]:[\\/](?:[^\\/"]+[\\/])*?VeyraLabs[^\\/"]*/)?.[0]
    if (!kind || !folder || mine.includes(p.id) || existsSync(join(folder, '.play', 'brian'))) continue
    const age = Math.round((Date.now() - Number(p.born / 10_000n - 62_135_596_800_000n) - new Date().getTimezoneOffset() * 60_000) / 60_000)
    if (age < (test.strayAge ?? 20)) continue
    const last = join(folder, '.play', 'drive', 'last')
    const idle = kind === 'drive session' && existsSync(last) && !recent(last, 10)
    note(`open outside the queue: ${kind} in ${folder}, ${age} min old, process ${p.id}${idle ? '; no command for 10 minutes, asking it to close' : ''}`)
    if (idle) execFile(process.execPath, [join(folder, 'tools', 'drive.mjs'), 'stop'], { cwd: folder, windowsHide: true, timeout: 30_000 }, () => {})
  }
}

/** Watches the running step. Calls stop(cause, again) when it has stopped it. Returns a function that ends the watch. */
function watch(what, stop) {
  if (process.platform !== 'win32') return () => {}
  const started = Date.now(), known = new Map()
  let cpuSince, lowSince, level = 0, since = 0, busy = false, over = false
  const look = async () => {
    if (busy || over) return
    busy = true
    const now = await sample()
    busy = false
    if (!now || over) return
    const at = Date.now(), mine = ours(now, known)
    try { if (JSON.parse(readFileSync(held, 'utf8')).pid === process.pid) utimesSync(held, new Date(), new Date()) } catch { /* not held */ }
    cpuSince = now.cpu > cpuMost ? cpuSince ?? at : undefined
    // Work the owner waits for is only stopped when memory has all but run out.
    lowSince = now.free < (process.env.VEYRALABS_FIRST === '1' ? 1000 : freeLeast) ? lowSince ?? at : undefined
    const cause = lowSince && at - lowSince >= Math.min(stepSeconds, 10) * 1000 ? `only ${now.free} MB of memory free`
      : cpuSince && at - cpuSince >= stepSeconds * 1000 ? `processor at ${now.cpu}% for over ${stepSeconds} s` : undefined
    const state = `cpu ${now.cpu}%, ${now.free} MB free${now.gpu ? `, graphics memory ${now.gpu.replace(', ', ' of ')} MB` : ''}`
    const minutes = limit(what) * (slowed || level > 1 ? 2 : 1)
    const end = (why, again) => {
      over = true
      note(`STOPPED "${what}" (${why}; ${state}; processes ${mine.join(' ')})${again ? '. It goes back in the queue.' : ''}`)
      for (const id of mine) try { process.kill(id) } catch { /* gone */ }
      stop(why, again)
    }
    if (at - started > minutes * 60_000) return end(`still running after ${minutes} minutes, which looks like it hangs`, false)
    strays(now, mine)
    if (!cause) { if (!cpuSince && !lowSince) level = 0; return }
    writeFileSync(hot, cause)
    if (level === 0) { level = 1; since = at; note(`${cause} (${state}) while "${what}" runs. No new step starts.`) }
    else if (level === 1 && at - since >= stepSeconds * 1000) { level = 2; since = at; note(`still ${cause}. Holding "${what}" to a quarter of the cores (processes ${mine.join(' ')}).`); squeeze(mine) }
    else if (level === 2) { squeeze(mine); if (at - since >= stepSeconds * 2000) end(cause, true) }
  }
  const timer = setInterval(look, every * 1000)
  return () => { over = true; clearInterval(timer) }
}

/** Runs a command while it is its turn, watched by the guard. */
async function run(line, what) {
  for (let stops = 0; ; ) {
    await heavy(what)
    let stopped
    const child = spawn(line, { shell: true, stdio: 'inherit', windowsHide: true, env: { ...process.env, VEYRALABS_WRAPPED: '1' } })
    const unwatch = watch(what, (why, again) => (stopped = { again }))
    const status = await new Promise((ended) => child.on('close', ended))
    unwatch()
    if (!stopped) process.exit(status ?? 1)
    if (!stopped.again || ++stops > 2) {
      note(`not running "${what}" again${stops > 2 ? ' after three stops' : ''}. Tell the coordinator; the log is ${guardLog}`)
      process.exit(124)
    }
    done()
  }
}

// One line for every turn taken: when, where, what, and whether the owner was using the app at its start and end.
export const runLog = join(os.tmpdir(), 'veyralabs-runs.log')
let turn
const local = (ms) => new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 19).replace('T', ' ')
const logRun = (run, end) => {
  try { appendFileSync(runLog, `${local(run.start)}\t${end}\t${run.where}\t${run.what}\towner playing: ${run.playing ? 'yes' : 'no'} at start, ${run.after ?? '?'} at end\n`) } catch { /* a log, no more */ }
}
function record() {
  if (!turn) return
  logRun({ ...turn, after: playing() ? 'yes' : 'no' }, local(Date.now()))
  turn = undefined
}

const read = (path) => { try { return JSON.parse(readFileSync(path, 'utf8')) } catch { return undefined } }
const copyOf = (where) => (where?.match(/^.*?VeyraLabs[^\\/]*/i)?.[0] ?? where ?? '').toLowerCase()
// Frame times mean nothing beside other work.
// What the release waits for goes first: the performance copy, then the merge branch.
const rank = (where) => (/VeyraLabs-perf([\\/]|$)/i.test(where) ? 2 : /VeyraLabs-places6([\\/]|$)/i.test(where) ? 1 : 0)
// Everything the performance copy draws is a timing.
const alone = (what, where) => process.env.VEYRALABS_ALONE === '1' || /perf\.mjs|night-perf|soak|measure|frame|bench/i.test(what ?? '') || (rank(where ?? '') === 2 && draws(what ?? ''))

/** The turns taken now. One left by a process that died, or held past any sense, is cleared. */
function taken() {
  return locks.flatMap((path) => {
    let age
    try { age = Date.now() - statSync(path).mtimeMs } catch { return [] }
    const holder = read(path)
    if (holder ? alive(holder.pid) && age <= longest : age <= 10_000) return [{ path, ...holder, start: holder?.start ?? Date.now() - age }]
    // One that was killed could not write its own line.
    if (holder?.start) logRun({ ...holder, playing: false }, 'ended unrecorded')
    rmSync(path, { force: true })
    return []
  })
}

/** Everyone waiting, in the order they are served. */
function waiting() {
  let names = []
  try { names = readdirSync(queue) } catch { return [] }
  return names.flatMap((name) => {
    const one = read(join(queue, name))
    if (one && alive(one.pid)) return [one]
    if (one) rmSync(join(queue, name), { force: true })
    return []
  }).sort((a, b) => b.first - a.first || a.since - b.since || a.pid - b.pid)
}

/** When the oldest run still waiting with an older copy of this file began. It leaves no ticket, so it is found as a
 *  process of this kind that has started nothing yet. The first turn is kept for it, so it does not lose its place. */
function olderSince() {
  if (test.older === false || process.platform !== 'win32') return Infinity
  const stamp = join(os.tmpdir(), 'veyralabs-older.txt')
  if (!recent(stamp, 0.15)) {
    let found = ''
    try {
      found = execFileSync('powershell', ['-NoProfile', '-Command',
        "$all = Get-CimInstance Win32_Process; $busy = @{}; $all | Where-Object { $_.Name -notin 'conhost.exe', 'powershell.exe' } | ForEach-Object { $busy[[int]$_.ParentProcessId] = 1 }; $all | Where-Object { $_.Name -eq 'node.exe' -and $_.CommandLine -match 'tools[\\\\/](heavy\\.mjs\"? |vl\\.mjs\"? +(ui|check))' -and -not $busy[[int]$_.ProcessId] } | ForEach-Object { '{0} {1}' -f $_.ProcessId, ([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds() }"],
        { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] })
    } catch { /* none found */ }
    writeFileSync(stamp, found)
  }
  const ticketed = new Set([...waiting().map((w) => w.pid), ...taken().map((h) => h.pid)])
  const starts = readFileSync(stamp, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => l.split(' ').map(Number))
  return Math.min(Infinity, ...starts.filter(([pid, at]) => !ticketed.has(pid) && alive(pid) && Date.now() - at < 90 * 60_000).map(([, at]) => at))
}

const times = () => os.cpus().reduce(([idle, all], c) => [idle + c.times.idle, all + Object.values(c.times).reduce((a, b) => a + b, 0)], [0, 0])
/** Whether a second step fits beside the running one. */
async function calm() {
  if (os.freemem() / 1e6 < (test.calmFreeMB ?? 6000)) return false
  const [idle, all] = times()
  await new Promise((done) => setTimeout(done, 1000))
  const [idle2, all2] = times()
  return 100 * (1 - (idle2 - idle) / (all2 - all || 1)) < (test.calmCpu ?? 50)
}

// Whether a command puts a browser or a 3D picture on the graphics card. Only one of those runs at a time.
const draws = (what) => !quiet.test(what) || /stage-check|shots|drive\.mjs|perf\.mjs|vl(\.cmd|\.mjs)? +(ui|check)/.test(what)

/** What makes the computer too busy to start anything while nothing of this queue runs, or undefined. That load is
 *  then someone else's: another project that does not use the queue, or the owner. */
async function busy() {
  if (os.freemem() / 1e6 < (test.busyFreeMB ?? 4000)) return 'less than 4 GB of memory is free'
  const [idle, all] = times()
  await new Promise((done) => setTimeout(done, 1000))
  const [idle2, all2] = times()
  if (100 * (1 - (idle2 - idle) / (all2 - all || 1)) > (test.busyCpu ?? 70)) return 'other programs are using most of the processor'
}

/** Whether the graphics card is busy, or was within the last minute: its load comes and goes between frames of work. */
function cardBusy(ticket) {
  try {
    const [used, total, load] = execFileSync('nvidia-smi', ['--query-gpu=memory.used,memory.total,utilization.gpu', '--format=csv,noheader,nounits'], { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }).split(',').map(Number)
    if (load > (test.busyGpu ?? 50) || used > total * 0.8) ticket.cardAt = Date.now()
  } catch { /* no such card to ask */ }
  return Date.now() - (ticket.cardAt ?? 0) < (test.cardRest ?? 60) * 1000 ? 'other programs are using the graphics card' : undefined
}

/** Why this one may not start yet, or undefined once it has taken a turn. */
async function tryTake(ticket, urgent) {
  const why = (!urgent && recent(hot, 0.5) && readFileSync(hot, 'utf8')) || (!urgent && os.freemem() / 1e6 < freeLeast && 'memory is nearly full')
  // A spike or a full memory is waited out for a quarter of an hour at most, so that work is never stuck for good.
  if (why && Date.now() - ticket.since < (test.patience ?? 900) * 1000) return why
  const playingNow = urgent ? undefined : playing()
  const blocked = playingNow && draws(ticket.what) ? playingNow : undefined
  if (blocked !== ticket.blocked) {
    ticket.blocked = blocked
    writeFileSync(ticket.path, JSON.stringify(ticket))
  }
  if (blocked) return blocked
  const running = taken(), mine = copyOf(ticket.where)
  // Those ahead who cannot start now, for the owner or for their own copy being busy, do not hold the rest up.
  const ahead = waiting().filter((w) => !(playingNow && w.blocked) && !running.some((h) => copyOf(h.where) === copyOf(w.where)))
  const place = ahead.findIndex((w) => w.pid === process.pid)
  if (place > 0) return `${place} ahead in the queue`
  const same = running.find((h) => copyOf(h.where) === mine)
  if (same) return `"${same.what}" runs in this copy`
  // Waited out for half an hour at most, so that work is never stuck for good behind a program that stays busy.
  if (!running.length && !urgent && Date.now() - ticket.since < (test.busyPatience ?? 1800) * 1000) {
    const why = await busy()
    if (why) return why
  }
  // No limit on this one: the owner's other work is on the card, and ours waits however long that takes. Nothing of
  // ours can be the cause, since only one run that draws goes at a time.
  if (!urgent && draws(ticket.what) && !running.some((h) => draws(h.what))) {
    const why = cardBusy(ticket)
    if (why) return why
  }
  if (running.length) {
    const other = running[0]
    if (running.length > 1 || playingNow || (draws(ticket.what) && draws(other.what)) || alone(ticket.what, ticket.where) || alone(other.what, other.where) || (ticket.first < 3 && (Date.now() - other.start < (test.settle ?? 20) * 1000 || !(await calm()))))
      return `"${other.what}" in ${other.where}`
  }
  const free = locks.filter((path) => !running.some((h) => h.path === path))
  // The first turn is the only one an older copy can take: leave it to one that has waited longer.
  if (running.length) ticket.idleSince = undefined
  else ticket.idleSince ??= Date.now()
  if (free[0] === locks[0] && !ticket.first && olderSince() < ticket.since) {
    // It looks at least every fifteen seconds: a turn left lying for longer is not one it can use just now.
    if (running.length && !alone(ticket.what, ticket.where) && (await calm())) free.shift()
    else if (running.length || Date.now() - ticket.idleSince < (test.leftLying ?? 20) * 1000) return 'an older run that has waited longer'
  }
  if (!free.length) return 'an older run that has waited longer'
  try { writeFileSync(free[0], JSON.stringify({ pid: process.pid, what: ticket.what, where: ticket.where, start: Date.now() }), { flag: 'wx' }) } catch (e) {
    if (e.code !== 'EEXIST') throw e
    return 'another took it just now'
  }
  held = free[0]
  // One that runs alone takes the other turn too, so that runs still waiting with an older copy of this file stay out.
  if (alone(ticket.what, ticket.where)) {
    for (const path of free.slice(1)) try { writeFileSync(path, JSON.stringify({ pid: process.pid, what: ticket.what, where: ticket.where, start: Date.now() }), { flag: 'wx' }) } catch { /* taken meanwhile */ }
  }
}

/** Waits for a turn at heavy work, held until this process ends. Also makes it gentle. */
export async function heavy(what, { rerun = false } = {}) {
  gentle()
  // Started by a step that holds the turn already.
  if (process.env.VEYRALABS_HEAVY) return
  // Start over under the runner below, so that the guard can watch this program, stop it and run it again.
  if (rerun && !process.env.VEYRALABS_WRAPPED) {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), process.execPath, ...process.argv.slice(1)], { stdio: 'inherit', windowsHide: true, env: { ...process.env, VEYRALABS_WHAT: what } })
    process.exit(await new Promise((ended) => child.on('close', (status) => ended(status ?? 1))))
  }
  // --first is for work the owner is sitting waiting for: ahead of everyone, and no waiting for a busy computer.
  const asked = process.env.VEYRALABS_FIRST === '1', urgent = asked || process.env.VEYRALABS_URGENT === '1'
  since ??= Date.now()
  mkdirSync(queue, { recursive: true })
  // A review fix's type check and unit tests are short and the release waits for them: between two recordings.
  const first = asked ? 3 : /VeyraLabs-fix\d/i.test(process.cwd()) && !draws(what) ? 2.5 : rank(process.cwd())
  const ticket = { pid: process.pid, what, where: process.cwd(), since, first, path: join(queue, `${process.pid}.json`) }
  writeFileSync(ticket.path, JSON.stringify(ticket))
  const leave = () => rmSync(ticket.path, { force: true })
  process.on('exit', leave)
  for (let told = false; ;) {
    const why = await tryTake(ticket, urgent)
    if (!why) break
    if (!told) console.log(`Waiting for the turn at heavy work: ${why}.`)
    told = true
    await new Promise((done) => setTimeout(done, test.poll ?? 3000))
  }
  leave()
  process.off('exit', leave)
  const playingNow = playing()
  if (playingNow && !urgent) {
    console.log(`Going on slowly: ${playingNow}.`)
    lowest()
  }
  process.env.VEYRALABS_HEAVY = '1'
  turn = { what, where: ticket.where, start: Date.now(), playing: !!playingNow }
  process.once('exit', done)
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, () => process.exit(130))
}

/** Lets the turn go: at exit, or before for a process that stays running. */
export function done() {
  record()
  if (held) for (const path of locks) if (read(path)?.pid === process.pid) rmSync(path, { force: true })
  held = undefined
  delete process.env.VEYRALABS_HEAVY
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2)
  if (args[0] === '--first') {
    args.shift()
    process.env.VEYRALABS_FIRST = '1'
  }
  if (!args.length) console.log('node heavy.mjs [--first] <command> [arguments]   run it when it is this command\'s turn; --first: the owner is waiting for it')
  else {
    warnOpen()
    const line = args.length === 1 ? args[0] : args.map((a) => (/[\s|&<>^"]/.test(a) ? `"${a.replaceAll('"', '\\"')}"` : a)).join(' ')
    const what = process.env.VEYRALABS_WHAT ?? args.join(' ').slice(0, 300)
    delete process.env.VEYRALABS_WHAT
    await run(line, what)
  }
}
