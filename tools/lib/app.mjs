// Builds and starts a private copy of Veyra Labs for a test run, and talks to it. It never uses the owner's port
// (5180) or data folder.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, openSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const work = join(root, '.play')
export const sleep = ms => new Promise(done => setTimeout(done, ms))

/** The Veyra checkout to build against: VeyraRoot, else the folder beside this one. */
export function veyraRoot() {
  // A copy named VeyraLabs-x has its Veyra in Veyra-x (see "vl copy"). The csproj does the same.
  const found = [process.env.VeyraRoot, join(root, '..', basename(root).replace('VeyraLabs', 'Veyra')), join(root, '../Veyra')].find(p => p && existsSync(p))
  if (!found) throw new Error('No Veyra checkout found. Set VeyraRoot.')
  return resolve(found)
}

/** The test port of this copy, kept in .play/env.json. A copy that has none takes the next one no copy beside it has,
 *  so two copies never share ports however they were made. */
export function testPort() {
  const own = join(work, 'env.json')
  if (existsSync(own)) return JSON.parse(readFileSync(own, 'utf8')).port
  const taken = readdirSync(join(root, '..')).map(f => join(root, '..', f, '.play/env.json')).filter(existsSync)
    .map(f => JSON.parse(readFileSync(f, 'utf8')).port)
  const port = Math.max(5311, ...taken) + 1
  mkdirSync(work, { recursive: true })
  writeFileSync(own, JSON.stringify({ port }))
  return port
}

/** Ports for a tool that keeps servers running. Far from the test ports, which are one apart from copy to copy. */
export const toolPort = first => 20000 + (testPort() - 5000) * 10 + first

export async function startApp({ port = testPort(), data = join(work, 'data'), build = true } = {}) {
  if (port === 5180) throw new Error('Port 5180 belongs to the owner.')
  const url = `http://localhost:${port}`
  if (await fetch(url + '/api/systems').then(() => true, () => false))
    throw new Error(`Something already listens on port ${port}. Stop it or pass --port.`)
  mkdirSync(data, { recursive: true })
  const env = { ...process.env, VeyraRoot: veyraRoot(), VEYRALABS_DATA: data }
  const project = join(root, 'src/VeyraLabs.Api')
  // Its own output folder, so a running test never holds the files that another build or test needs to replace.
  const folder = data + '-app' // one per data folder, so a VM run and a simulator run can go at once
  if (build) {
    const built = spawnSync('dotnet', ['build', project, '-nologo', '-v', 'q', '-o', folder], { env, encoding: 'utf8', windowsHide: true })
    if (built.status !== 0)
      throw new Error('The build failed:\n' + built.stdout.split('\n').filter(l => /error/i.test(l)).slice(0, 8).join('\n'))
  }
  const log = join(data, 'app.log')
  const out = openSync(log, 'w')
  const app = spawn('dotnet', [join(folder, 'VeyraLabs.Api.dll'), `--urls=${url}`], { env, cwd: project, stdio: ['ignore', out, out], windowsHide: true })
  const stop = () => { if (app.exitCode === null) app.kill() }
  process.on('exit', stop)
  process.on('SIGINT', () => process.exit(130))
  for (let i = 0; ; i++) {
    if (await fetch(url + '/api/systems').then(r => r.ok, () => false)) break
    if (i > 120 || app.exitCode !== null) {
      stop()
      throw new Error(`The app did not start. See ${log}\n` + readFileSync(log, 'utf8').slice(-800))
    }
    await sleep(500)
  }
  async function call(path, body, method) {
    const response = await fetch(url + '/api' + path, body === undefined && !method ? {}
      : { method: method ?? 'POST', headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
    const text = await response.text()
    if (!response.ok) throw new Error(`${path} ${response.status} ${text.slice(0, 400)}`)
    return text ? JSON.parse(text) : null
  }
  return { url, call, stop, log }
}
