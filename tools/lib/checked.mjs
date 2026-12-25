// What content has been checked against which system version. The record is content-checks.json at the root; the app
// reads only the first web address of each source, to link it under the explanation. Anything not in it has not been checked. See docs/agents/testing.md.
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { root } from './app.mjs'

const api = join(root, 'src/VeyraLabs.Api')
const file = join(root, 'content-checks.json')
const text = path => readFileSync(path, 'utf8').replace(/\r\n/g, '\n').replace(/^\uFEFF/, '')
const json = path => JSON.parse(text(path).replace(/^\s*\/\/.*$/gm, ''))
const short = value => createHash('sha1').update(value).digest('hex').slice(0, 10)

/** Every piece of content: its key, system and a hash that changes when what it says changes. */
export function items() {
  const found = []
  const add = (kind, id, os, content) => found.push({ key: `${kind}/${id}`, kind, id, os, hash: short(content) })

  const exercises = join(api, 'Exercises/Content'), bases = join(api, 'Exercises/Bases')
  for (const name of readdirSync(exercises).filter(f => f.endsWith('.exercise.json'))) {
    const own = json(join(exercises, name))
    const basePath = own.extends ? join(bases, own.extends + '.json') : null
    const base = basePath && existsSync(basePath) ? text(basePath) : ''
    const whole = { ...(base ? JSON.parse(base.replace(/^\s*\/\/.*$/gm, '')) : {}), ...own }
    add(whole.project ? 'project' : 'problem', own.id, whole.os ?? 'linux', text(join(exercises, name)) + base)
  }

  const lessons = join(api, 'Learning/Content')
  for (const name of readdirSync(lessons).filter(f => f.endsWith('.lesson.json'))) {
    const lesson = json(join(lessons, name))
    add('lesson', lesson.id, lesson.os ?? 'linux', text(join(lessons, name)))
  }

  const questions = join(api, 'Questions')
  for (const name of readdirSync(questions).filter(f => f.endsWith('.txt'))) {
    const os = name.startsWith('windows') ? 'windows' : name === 'rocky.txt' ? 'rocky' : 'linux'
    for (const block of text(join(questions, name)).split(/^(?== )/m).slice(1)) {
      // A question ends at its explanation; a topic heading or note after it belongs to the next one.
      const lines = block.split('\n')
      const end = lines.findIndex(l => l.startsWith('e '))
      add('question', lines[0].split(/\s+/)[1], os, lines.slice(0, end + 1).join('\n'))
    }
  }
  return found
}

export const record = () => existsSync(file) ? json(file) : { newest: {}, checked: {} }

export function save(data) {
  const checked = Object.fromEntries(Object.entries(data.checked).sort(([a], [b]) => a.localeCompare(b)))
  // One line for each piece, so a change to one shows as one line.
  const lines = Object.entries(checked).map(([key, value]) => `    ${JSON.stringify(key)}: ${JSON.stringify(value)}`)
  writeFileSync(file, `{\n  "newest": ${JSON.stringify(data.newest)},\n  "checked": {\n${lines.join(',\n')}\n  }\n}\n`)
}

/** Writes that these were checked today, as they read now. */
export function mark(found, version, source) {
  const data = record(), on = new Date().toLocaleDateString('sv')
  for (const item of found) data.checked[item.key] = { version, on, source, hash: item.hash }
  save(data)
}

/** Why a piece needs checking, or null when its check still stands. */
export function why(item, data) {
  const seen = data.checked[item.key]
  if (!seen) return 'not checked'
  if (seen.hash !== item.hash) return 'changed since it was checked'
  const newest = data.newest[item.os]
  return newest && !(seen.version + '.').startsWith(newest + '.') && !seen.version.startsWith(newest + ' ')
    ? `checked on ${seen.version}, newest is ${newest}` : null
}
