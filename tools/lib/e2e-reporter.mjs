// A few lines for a browser run: counts, then only the failures. Everything goes to .play/e2e.log.
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const log = process.env.E2E_LOG ?? join(dirname(fileURLToPath(import.meta.url)), '../../.play/e2e.log')
const plain = text => text.replace(/\x1b\[[0-9;]*m/g, '')

export default class Short {
  results = new Map()
  onTestEnd(test, result) { this.results.set(test, result) }
  onError(error) { console.log(plain(error.message ?? String(error)).slice(0, 600)) }
  onEnd() {
    let ok = 0, failed = 0, skipped = 0
    const full = []
    for (const [test, result] of this.results) {
      if (result.status === 'passed') ok++
      else if (result.status === 'skipped') skipped++
      else {
        failed++
        const error = plain(result.error?.message ?? result.status)
        console.log(`FAIL ${test.title}: ${error.split('\n').map(l => l.trim()).filter(Boolean).slice(0, 3).join(' | ').slice(0, 220)}`)
        full.push(`## ${test.title}\n${error}\n${plain(result.error?.stack ?? '')}`)
      }
    }
    mkdirSync(dirname(log), { recursive: true })
    writeFileSync(log, full.join('\n\n'))
    console.log(`browser: ${ok} ok, ${failed} failed, ${skipped} skipped.${failed ? ' Details: ' + log : ''}`)
  }
  printsToStdio() { return true }
}
