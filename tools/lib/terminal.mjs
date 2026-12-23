// Types into an attempt's terminal through the same hub the browser uses, so containers and the simulated server
// behave exactly as they do for a learner.
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { root, sleep } from './app.mjs'

const require = createRequire(join(root, 'web/package.json'))
const signalR = () => {
  try { return require('@microsoft/signalr') }
  catch { throw new Error('Run "npm --prefix web ci" once: the terminal needs @microsoft/signalr.') }
}
// Colours and cursor moves, and the window titles and shell marks newer systems print.
const plain = text => text.replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)|\x1b\[[0-9;?]*[A-Za-z]/g, '')
/** Words in the output that mean a command never did what the plan meant it to. */
const broken = /command not found|not supported|[Uu]sage:|[Ii]nvalid option|unrecognized option|syntax error|unterminated|cannot (access|remove|stat)/

export async function openTerminal(url, attemptId, simulated) {
  const { HubConnectionBuilder, LogLevel } = signalR()
  const hub = new HubConnectionBuilder().withUrl(url + '/hubs/terminal').configureLogging(LogLevel.None).build()
  let buffer = '', closed = false, count = 0
  hub.on('output', text => { buffer += text })
  hub.on('closed', () => { closed = true })
  await hub.start()

  async function until(test, seconds) {
    for (const end = Date.now() + seconds * 1000; Date.now() < end; ) {
      const found = test(plain(buffer))
      if (found) return found
      if (closed) throw new Error('The terminal closed.')
      await sleep(simulated ? 5 : 100)
    }
    throw new Error('No answer from the terminal: ' + plain(buffer).slice(-300))
  }
  const prompt = text => text.includes('\n') && text.endsWith('$ ')

  await hub.invoke('Open', attemptId, 200, 50)
  if (simulated) await until(text => text.endsWith('$ '), 10)

  async function run(command, seconds = 240) {
    buffer = ''
    if (simulated) {
      await hub.invoke('Input', command + '\r')
      await until(prompt, 10)
      const output = plain(buffer)
      return { output, code: broken.test(output) ? 1 : 0 }
    }
    const n = ++count
    // One typed line: sudo on newer systems swallows anything typed ahead. The marker is split so that only the
    // printed line matches.
    await hub.invoke('Input', `${command.replace(/;\s*$/, '')}; echo __vl""done_${n}_$?\r`)
    const found = await until(text => text.match(new RegExp(`__vldone_${n}_(\\d+|True|False)`)), seconds)
    return { output: plain(buffer), code: found[1] === '0' || found[1] === 'True' ? 0 : 1 }
  }

  /** Writes a whole file as root. */
  async function write(path, text) {
    if (!simulated) {
      const encoded = Buffer.from(text).toString('base64')
      return run(`echo ${encoded} | base64 -d | sudo tee ${path} >/dev/null`)
    }
    buffer = ''
    await hub.invoke('Input', `sudo nano ${path}\r`)
    await hub.invoke('Input', text.replace(/\n$/, '').replaceAll('\n', '\r') + '\x0f\x18')
    await until(value => value.endsWith('$ '), 10)
    const output = plain(buffer)
    return { output, code: /Error writing|nano: /.test(output) ? 1 : 0 }
  }

  // A container's shell takes over from the VM's a moment after opening; typing before that is lost.
  if (!simulated) {
    for (let length = -1; length !== buffer.length || !plain(buffer).endsWith('$ '); ) {
      length = buffer.length
      await sleep(1500)
      if (closed) throw new Error('The terminal closed.')
    }
  }
  if (!simulated) await run('export PAGER=cat SYSTEMD_PAGER=cat; stty cols 200')
  return { run, write, send: data => hub.invoke('Input', data), close: () => hub.stop() }
}
