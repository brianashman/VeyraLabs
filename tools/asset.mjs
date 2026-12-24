// ".\vl asset": a sheet of one asset from fixed cameras and its checks, through the kept-open browser of "vl drive".
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { work } from './lib/app.mjs'

const help = `Look at one person or object on its own, with its checks. The first call takes about 20 s, later ones 2 to 3 s.

  .\\vl asset elena                    front, side and close, and the checks
  .\\vl asset elena mug --light secops
  .\\vl asset elena --before           keep this sheet to compare with; the next call puts the two side by side
  --cam front,side,back,close,far   --light studio|clinic|secops   --pose sit   --say "words"   --mood <mood>
  --list                              what can be shown

To turn a person by hand and watch them move: npx vite in web/, then /bench/asset.html`

const args = process.argv.slice(2), options = {}, names = []
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--before' || args[i] === '--list') options[args[i].slice(2)] = true
  else if (args[i].startsWith('--')) options[args[i].slice(2)] = args[++i]
  else names.push(args[i])
}
if (args.includes('--help') || (!names.length && !options.list)) { console.log(help); process.exit(0) }

const out = join(work, 'asset')
mkdirSync(out, { recursive: true })
const name = names.join('+').replace(/[^\w+-]/g, '_') || 'list'
const sheet = join(out, `${name}.png`), before = join(out, `${name}.before.png`), both = join(out, `${name}.both.png`)
const query = new URLSearchParams({ show: names.join(';') })
for (const key of ['cam', 'light', 'pose', 'mood', 'say']) if (options[key]) query.set(key, options[key])

const script = join(out, 'take.mjs')
writeFileSync(script, `import { readFileSync } from 'node:fs'
export default async ({ page, url }) => {
  await page.goto(url + ${JSON.stringify(`/bench/sheet.html?${query}`)})
  const done = await (await page.waitForFunction(() => window.done, null, { timeout: 30000 })).jsonValue()
  if (done.error) return [{ error: done.error }]
  await page.setViewportSize({ width: done.width, height: done.height })
  await page.screenshot({ path: ${JSON.stringify(sheet)} })
  if (!${Boolean(options.before)} && ${existsSync(before)}) {
    const src = (file) => 'data:image/png;base64,' + readFileSync(file).toString('base64')
    await page.setContent('<body style="margin:0;background:#000;font:600 18px sans-serif;color:#fff">' +
      [['Before', ${JSON.stringify(before)}], ['Now', ${JSON.stringify(sheet)}]].map(([t, f]) => '<div style="padding:6px">' + t + '</div><img style="display:block" src="' + src(f) + '">').join(''))
    await page.setViewportSize({ width: done.width, height: done.height * 2 + 64 })
    await page.screenshot({ path: ${JSON.stringify(both)} })
  }
  await page.setViewportSize({ width: 1280, height: 800 })
  return done.checks
}
`)

const drive = spawnSync(process.execPath, [fileURLToPath(new URL('./drive.mjs', import.meta.url)), `run ${script}`], { encoding: 'utf8' })
const lines = drive.stdout.trim().split('\n')
let checks
try { checks = JSON.parse(lines.find((l) => l.startsWith('['))) } catch { console.log(drive.stdout + drive.stderr); process.exit(1) }
let failed = false
if (checks[0]?.error) { console.log(checks[0].error.split('\n').slice(0, 4).join('\n')); process.exit(1) }
for (const c of checks) {
  console.log(`${c.name}: ${c.width} wide, ${c.height} tall, ${c.depth} deep; ${c.triangles} triangles, ${c.draws} draws, ${c.glowing} glowing; built in ${c.ms} ms`)
  for (const fault of c.faults) { console.log(`  FAULT ${fault}`); failed = true }
}
if (options.before) { copyFileSync(sheet, before); console.log(`Kept for comparing: ${before}`) }
else console.log(`Picture: ${existsSync(before) ? both : sheet}`)
process.exitCode = failed ? 1 : 0
