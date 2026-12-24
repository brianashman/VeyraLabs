// Lists what floats or is misplaced in the walkable places. With the app running: node tools/floating.mjs [address]
import { createRequire } from 'node:module'
const require = createRequire(new URL('../web/package.json', import.meta.url))
const { chromium } = require('@playwright/test')
// The development server only: the places hand out their scene there and nowhere else.
const base = process.argv[2] ?? 'http://localhost:5173'
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] })
let found = 0
for (const [path, hook] of [['/datacenter', '__datacenter'], ['/basement', '__datacenter'], ['/case/warehouse', '__warehouse']]) {
  const page = await browser.newPage()
  await page.goto(base + path)
  await page.waitForFunction((h) => window[h], hook, { timeout: 60000 })
  await page.waitForTimeout(1500)
  const loose = await page.evaluate((h) => window[h].loose(), hook)
  found += loose.length
  console.log(`${path}: ${loose.length} floating or misplaced`)
  for (const l of loose.slice(0, Number(process.env.SHOW ?? 80))) console.log(`  at ${l.at.join(', ')}  size ${l.size.join(' x ')}  (${l.why ?? `floating, ${l.pieces} pieces`})`)
  await page.close()
}
// The clinic and the security room hand their scene out on the element they are drawn in.
for (const [path, button] of [['/case/win-share-cannot-save', 'Go in'], ['/secops?job=beacon', 'Go in'], ['/secops?job=access', 'Go in'], ['/secops?job=bay', 'Go in']]) {
  const page = await browser.newPage()
  await page.goto(base + path)
  await page.waitForFunction(() => document.querySelector('main > div')?.loose || [...document.querySelectorAll('button')].some((b) => b.textContent === 'Go in'), undefined, { timeout: 60000 })
  const enter = page.getByRole('button', { name: button })
  if (await enter.count()) await enter.click()
  await page.waitForFunction(() => document.querySelector('main > div')?.loose, undefined, { timeout: 60000 })
  await page.waitForTimeout(2500)
  const loose = await page.evaluate(() => document.querySelector('main > div').loose())
  found += loose.length
  console.log(`${path}: ${loose.length} floating or misplaced`)
  for (const l of loose.slice(0, Number(process.env.SHOW ?? 80))) console.log(`  at ${l.at.join(', ')}  size ${l.size.join(' x ')}  (${l.why ?? `floating, ${l.pieces} pieces`})`)
  await page.close()
}
await browser.close()
process.exitCode = found ? 1 : 0
