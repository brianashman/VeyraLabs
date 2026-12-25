// Plays the running app in a kept-open headless browser, one short step after another, so nobody has to write a
// browser script to look at something. See ".\vl drive --help".
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { sleep, toolPort, work } from './lib/app.mjs'
import { done, heavy, warnOpen, whilePlaying } from './heavy.mjs'
import { enter, frames, places, stand } from './lib/places.mjs'
import { studio } from './lib/studio.mjs'

const help = `Play the app headless, keeping it open between calls (the first call takes about 20 s, later ones about 1 s).

  .\\vl drive "go hall" "view cold" "key e" "text" "shot"

  go <place|/path> [job="One good copy"] [seed=7] [skip=60]   places: ${Object.keys(places).join(', ')}
  view <name>              stand at a named spot of the place (tools/views.json)
  at <x> <z> [turn]        stand somewhere else
  key <key> [ms]           press a key, or hold it that long:  key w 800
  click <name>             a button, link, tab or radio by its name; else the text; or "click 640 400"
  type <text>              type into what has the focus ("\\n" is Enter)
  select <label> = <value>
  wait <text>              until that text shows (10 s); "gone <text>" until it has gone
  text [css selector]      what the screen says
  buttons                  what can be clicked
  shot [name]              a picture in .play/drive/
  skip <n>                 run the place's clock on
  get <hook> / set <hook> <js>   a place's state (see "hooks"): set night "s => ({ ...s, night: { ...s.night, t: 900 } })"
  apply <hook> <js> [times]      with the place's rules as r:   apply night "s => r.tick(s)" 300
  hooks                    which state can be reached here
  js <expression>          run in the page
  run <file.mjs> [args]    export default async ({ page, enter, stand, frames, shot }, ...args) => {}
  reload | fresh           load again; "fresh" also forgets everything saved in the browser
  stop                     close the app and browser

It stops at the first step that fails. Page errors are listed after the steps. Web edits show at once; after server or
content edits the app is rebuilt by the next call. Each open one takes over a gigabyte, so stop it when you are done; it closes itself after 10 idle minutes.`

const port = toolPort(0)
const door = `http://127.0.0.1:${port + 2}`
const out = join(work, 'drive')

async function driver() {
  const held = await studio({ port, data: join(out, 'data') })
  const errors = []
  const page = await held.page(errors)
  let place, shots = 0

  const shot = async (name = `shot-${++shots}`) => {
    const file = join(out, `${name}.png`)
    // The places draw next to nothing until a picture is wanted.
    const look = (spare) => page.evaluate((v) => localStorage.setItem('veyralabs.thrifty', v), spare ? '1' : '0').catch(() => {})
    await look(false)
    await frames(page, 12)
    await page.screenshot({ path: file })
    await look(true)
    return file
  }
  const go = async (what, options) => {
    if (places[what]) { await enter(page, held.url, what, options); place = what; return }
    if (!what.startsWith('/')) throw new Error(`No place "${what}". There are: ${Object.keys(places).join(', ')}, or give a path like /learn.`)
    place = undefined
    await page.goto(held.url + what)
    await page.getByRole('button', { name: 'No, I will check myself' }).click({ timeout: 500 }).catch(() => {})
    await frames(page, 5)
  }
  const click = async (words) => {
    const [x, y] = words.map(Number)
    if (words.length === 2 && !Number.isNaN(x) && !Number.isNaN(y)) return page.mouse.click(x, y)
    const name = words.join(' ')
    const found = ['button', 'link', 'tab', 'radio', 'checkbox', 'menuitem', 'option']
      .reduce((all, role) => all.or(page.getByRole(role, { name })), page.getByText(name, { exact: true }))
    await found.filter({ visible: true }).first().click({ timeout: 5000 })
  }
  const hook = async (name) => {
    const has = await page.evaluate((n) => !!window.__dev?.[n], name)
    if (!has) throw new Error(`No hook "${name}" on this screen. There are: ${await hooks()}`)
  }
  const hooks = () => page.evaluate(() => Object.keys(window.__dev ?? {}).join(', ') || 'none')
  const short = (value) => { const s = typeof value === 'string' ? value : JSON.stringify(value) ?? 'undefined'; return s.length > 1500 ? s.slice(0, 1500) + ` … (${s.length} characters)` : s }

  async function step(line) {
    const [verb, ...words] = line.trim().split(/\s+/)
    const rest = line.trim().slice(verb.length).trim()
    switch (verb) {
      case 'go': {
        const options = Object.fromEntries([...rest.matchAll(/(job|seed|skip)=(?:"([^"]*)"|(\S+))/g)].map((m) => [m[1], m[2] ?? m[3]]))
        await go(words[0], options)
        return
      }
      case 'view': {
        const spot = places[place]?.views[words[0]]
        if (!spot) throw new Error(`No view "${words[0]}" here. There are: ${Object.keys(places[place]?.views ?? {}).join(', ') || 'none (go to a place first)'}.`)
        return stand(page, place, spot)
      }
      case 'at': {
        if (!places[place]) throw new Error('Go to a place first.')
        const [x, z, turn = 0] = words.map(Number)
        const spot = places[place].kind === 'night' ? { heading: turn } : places[place].kind === 'case' ? { turn } : { look: [x - Math.sin(turn), 1.3, z - Math.cos(turn)] }
        return stand(page, place, { at: [x, z], ...spot })
      }
      case 'key': {
        if (words[1]) { await page.keyboard.down(words[0]); await sleep(Number(words[1])); await page.keyboard.up(words[0]) } else await page.keyboard.press(words[0])
        return frames(page, 4)
      }
      case 'click': await click(words); return frames(page, 4)
      case 'type': await page.keyboard.type(rest.replaceAll('\\n', '\n')); return frames(page, 4)
      case 'select': {
        const [label, value] = rest.split(' = ')
        await page.getByLabel(label).selectOption(value)
        return frames(page, 4)
      }
      case 'wait': return page.getByText(rest).filter({ visible: true }).first().waitFor({ timeout: 10000 })
      case 'gone': return page.getByText(rest).filter({ visible: true }).first().waitFor({ state: 'hidden', timeout: 10000 })
      case 'text': {
        const lines = (await page.locator(rest || 'body').first().innerText({ timeout: 3000 })).split('\n').map((l) => l.trim()).filter(Boolean)
        return lines.slice(0, 60).join('\n') + (lines.length > 60 ? `\n… ${lines.length - 60} more lines; give a selector` : '')
      }
      case 'buttons': {
        const names = await page.locator('button, a[href], [role=tab], select, input, textarea').filter({ visible: true })
          .evaluateAll((all) => all.map((e) => (e.ariaLabel || e.innerText || e.placeholder || e.value || e.title || '').trim().replace(/\s+/g, ' ')).filter(Boolean))
        return [...new Set(names)].join(' | ')
      }
      case 'shot': return shot(words[0])
      case 'skip': {
        const ran = await page.evaluate((n) => (window.__skip ? (window.__skip(n), true) : false), Number(words[0]))
        if (!ran) throw new Error('This screen has no clock to run on.')
        return frames(page, 4)
      }
      case 'hooks': return hooks()
      case 'get': await hook(words[0]); return short(await page.evaluate((n) => window.__dev[n].get(), words[0]))
      case 'set':
      case 'apply': {
        await hook(words[0])
        let code = rest.slice(words[0].length).trim()
        const times = verb === 'apply' && /\s(\d+)$/.test(code) ? Number(code.match(/\s(\d+)$/)[1]) : 1
        if (times > 1) code = code.replace(/\s\d+$/, '')
        await page.evaluate(async ([n, code, times]) => {
          const h = window.__dev[n], r = await h.rules?.()
          const change = new Function('r', `return (${code})`)(r)
          h.set((was) => { let s = was; for (let i = 0; i < times; i++) s = change(s); return s })
        }, [words[0], code, times])
        return frames(page, 4)
      }
      case 'js': return short(await page.evaluate(rest))
      case 'run': {
        const module = await import(pathToFileURL(resolve(words[0])).href + `?t=${Date.now()}`)
        const result = await module.default({ page, url: held.url, enter: (name, options) => go(name, options), stand: (spot) => stand(page, place, spot), frames: (n) => frames(page, n), shot }, ...words.slice(1))
        return result === undefined ? undefined : short(result)
      }
      case 'reload': await page.reload(); return frames(page, 5)
      case 'fresh': await page.evaluate(() => { localStorage.clear(); sessionStorage.clear() }); await page.reload(); place = undefined; return frames(page, 5)
      default: throw new Error(`No step "${verb}". See .\\vl drive --help`)
    }
  }

  return {
    async take(steps) {
      const lines = []
      if (await held.fresh()) lines.push('(server code changed: app rebuilt)')
      errors.length = 0
      let failed = false
      for (const line of steps) {
        const started = Date.now()
        try {
          const result = await step(line)
          const took = (Date.now() - started) / 1000
          if (result !== undefined && result !== null) lines.push(`> ${line}`, String(result))
          else lines.push(`> ${line}${took > 2 ? ` (${took.toFixed(0)} s)` : ''}`)
        } catch (e) {
          failed = true
          lines.push(`> ${line}`, `FAIL ${e.message.split('\n').slice(0, 3).join(' | ').slice(0, 400)}`, `Picture: ${await shot('failed')}`)
          break
        }
      }
      if (errors.length) lines.push('Errors on the page:', ...[...new Set(errors)].slice(0, 5))
      return { failed, text: lines.join('\n') }
    },
    close: () => held.close(),
  }
}

async function serve() {
  // Starting builds the app and starts a browser: heavy. The steps afterwards are light, and only kept gentle.
  await heavy('vl drive starting')
  console.log('Turn taken.')
  const held = await driver()
  done()
  let turn = Promise.resolve(), idle
  const quit = async () => { await held.close(); process.exit(0) }
  const wait = () => { clearTimeout(idle); idle = setTimeout(quit, 10 * 60_000) }
  createServer((request, response) => {
    let body = ''
    request.on('data', (part) => (body += part))
    request.on('end', () => {
      clearTimeout(idle)
      // The guard reads this to know which sessions nobody is using. A stop does not wait behind a step that hangs.
      mkdirSync(out, { recursive: true })
      writeFileSync(join(out, 'last'), '')
      if (body === '["stop"]') return void held.close().then(() => sleep(500)).finally(() => response.end(JSON.stringify({ text: 'Stopped.' }), () => process.exit(0)))
      turn = turn.then(async () => {
        const steps = JSON.parse(body)
        response.end(JSON.stringify(await held.take(steps)))
        wait()
      }).catch((e) => { response.end(JSON.stringify({ failed: true, text: e.message })); wait() })
    })
  }).listen(port + 2, '127.0.0.1', () => console.log('Ready.'))
  wait()
}

const send = (steps) => fetch(door, { method: 'POST', body: JSON.stringify(steps) }).then((r) => r.json()).catch((e) => { if (e.cause?.code === 'ECONNREFUSED') return undefined; throw e })

async function start() {
  mkdirSync(out, { recursive: true })
  const log = join(out, 'server.log'), to = openSync(log, 'w')
  // Detached, the server has no console of its own, so everything it starts must say windowsHide or Windows opens a
  // terminal window for it (tools/lib).
  const server = spawn(process.execPath, [fileURLToPath(import.meta.url), '--serve'], { detached: true, stdio: ['ignore', to, to], windowsHide: true })
  server.unref()
  let told = false
  warnOpen()
  for (let i = 0; i < 600; i++) {
    const said = readFileSync(log, 'utf8'), waiting = said.match(/Waiting for the turn[^\n]*/)?.[0]
    if (said.includes('Ready.')) return
    // Waiting for other work on the computer is not time spent starting.
    if (waiting && !told) { console.log(waiting); told = true }
    if (waiting && !said.includes('Turn taken.')) i--
    if (server.exitCode !== null) break
    await sleep(500)
  }
  throw new Error(`It did not start. ${readFileSync(log, 'utf8').slice(-800)}`)
}

const args = process.argv.slice(2)
if (!args.length || args.includes('--help')) console.log(help)
else if (args[0] === '--serve') await serve()
else {
  try {
    // "stop" may also come last, after the steps.
    const stop = args.at(-1) === 'stop', steps = stop ? args.slice(0, -1) : args
    if (steps.length) {
      await whilePlaying('vl drive')
      let answer = await send(steps)
      if (!answer) { await start(); answer = await send(steps) }
      console.log(answer.text)
      process.exitCode = answer.failed ? 1 : 0
    }
    if (stop) console.log((await send(['stop']))?.text ?? 'Nothing to stop.')
  } catch (e) {
    console.error(e.message)
    process.exitCode = 1
  }
}
