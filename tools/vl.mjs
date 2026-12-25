// One tool for the everyday jobs, for people and agents. Run ".\vl" (or "node tools/vl.mjs") for the help page.
import { spawnSync, execFileSync } from 'node:child_process'
import { appendFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { basename, join, relative, resolve } from 'node:path'
import { heavy } from './heavy.mjs'
import { root, veyraRoot, work } from './lib/app.mjs'
import { items, mark, record, why } from './lib/checked.mjs'
import { assetsChanged, wordsChanged, placeWith, turn, passedAlready, remember, specsFor, runSpecs, uiEnv } from './lib/suite.mjs'

const help = `Veyra Labs tool

  .\\vl check                 build and test only what your changes can break
  .\\vl check --since <rev>   the same, for everything since a commit or branch
  .\\vl check --all           everything
  .\\vl check --changed       also the browser tests your changes can break (with --since <rev> after committing)
  .\\vl new problem <id>      a new Linux problem, ready to edit
  .\\vl new question <id> <skill>
  .\\vl new lesson <id>
  .\\vl new investigation <id>
  .\\vl copy <name>           a separate working copy of both repositories, with its own port and data
  .\\vl play [options]        play problems through the running app (--problem id, --vm ubuntu, --resume)
  .\\vl ui [names]            browser tests, headless: all of them, or those named (walk, app). One whole run at a time
  .\\vl rules <module> <steps...>   a place's rules played with no browser (--help)
  .\\vl sim <problem> [commands...]   a simulated server with that fault, your commands, then the checks
  .\\vl asset <names...>     one person or object on its own, from fixed cameras, with its checks (--help)
  .\\vl shots <views...>      pictures of the 3D places from named spots (--help)
  .\\vl run <command>          run any heavy command when it is its turn, gently
  .\\vl drive <steps...>      play the app headless in a kept-open browser: go, click, key, text, shot (--help)
  .\\vl due [--list]          content not checked against the newest system version
  .\\vl checked <id...> --version "Rocky Linux 10" --source <link or how>   record a check; an id may end in *

More: docs/agents/testing.md`

const [command, ...args] = process.argv.slice(2)
const api = join(root, 'src/VeyraLabs.Api')
const content = join(api, 'Exercises/Content')
const lessons = join(api, 'Learning/Content')
const scenarios = join(api, 'Investigations/Scenarios')
const stop = message => { console.error(message); process.exit(1) }
const shown = path => relative(root, path).replaceAll('\\', '/')
const env = () => ({ ...process.env, VeyraRoot: veyraRoot() })

// ---- what has been checked ----

function due(list) {
  const data = record(), all = items()
  const open = all.map(item => ({ ...item, why: why(item, data) })).filter(item => item.why)
  if (list) for (const item of open) console.log(`${item.os} ${item.key}: ${item.why}`)
  for (const os of ['linux', 'rocky', 'windows']) {
    const counts = ['problem', 'project', 'lesson', 'question'].map(kind =>
      `${open.filter(i => i.os === os && i.kind === kind).length} of ${all.filter(i => i.os === os && i.kind === kind).length} ${kind}s`)
    console.log(`${os} (${data.newest[os] ?? 'no version set'}), to check: ${counts.join(', ')}`)
  }
  const known = new Set(all.map(i => i.key))
  for (const key of Object.keys(data.checked)) if (!known.has(key)) console.log(`In content-checks.json but no longer there: ${key}`)
}

function checked(rest) {
  const value = name => { const at = rest.indexOf(name); return at < 0 ? null : rest.splice(at, 2)[1] }
  const version = value('--version'), source = value('--source')
  if (!version || !source || !rest.length) stop('Name what was checked, the version and the source, such as: .\\vl checked rocky-rpm --version "Rocky Linux 10" --source https://docs.rockylinux.org/')
  const all = items()
  const found = rest.flatMap(id => {
    const match = all.filter(i => id.endsWith('*') ? i.id.startsWith(id.slice(0, -1)) : i.id === id || i.key === id)
    return match.length ? match : stop(`No content "${id}".`)
  })
  mark(found, version, source)
  console.log(`Recorded ${found.length}.`)
}

// ---- new ----

const template = id => ({
  id, extends: 'inventory', version: 1, title: 'TODO: what the learner sees in the list', category: 'Networking', difficulty: 2,
  ticket: 'TODO: what the person reporting it says. Keep {port} or another variable so another try reads differently.',
  learningObjectives: ['TODO: one thing they will be able to do'], skills: ['networking', 'log-analysis'],
  operations: [{ op: 'set_hosts_entry', args: { name: 'db.veyra.internal', address: '10.66.4.17' } }],
  checks: [
    { id: 'running', type: 'service_active', label: 'The service is still running', collateral: true },
    { id: 'name', type: 'name_resolves_locally', label: 'The database name resolves to this host' },
  ],
  hints: ['TODO: a nudge', 'TODO: where to look', 'TODO: what it means', 'TODO: the exact fix'],
  rootCause: 'TODO: what was wrong and why it showed this way.', takeaways: ['TODO: worth remembering next time'],
  solution: ["sudo sed -i 's/^.*db.veyra.internal.*/127.0.0.1 db.veyra.internal/' /etc/hosts"],
})

function create(kind, id, skill) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id ?? '')) stop('Give an id in lower case with dashes, such as dns-wrong-server.')
  const made = path => console.log(`Made ${shown(path)}. Replace every TODO, then run .\\vl check`)
  const free = path => existsSync(path) && stop(`${shown(path)} already exists.`)
  if (kind === 'problem') {
    const path = join(content, id + '.exercise.json')
    free(path)
    writeFileSync(path, JSON.stringify(template(id), null, 2) + '\n')
    made(path)
  } else if (kind === 'question') {
    if (!skill) stop('Name the skill too, such as: .\\vl new question umask-default linux-permissions')
    const path = join(api, 'Questions/bank.txt')
    const text = readFileSync(path, 'utf8')
    if (new RegExp(`^= ${id} `, 'm').test(text)) stop(`A question "${id}" already exists.`)
    const before = text.split('\n').length
    appendFileSync(path, `\n# ${skill}\n\n= ${id} 2\n? TODO the question\n+ TODO the right answer\n- TODO a wrong one\n- TODO another\n- TODO a third\nh TODO a hint that does not give it away\ne TODO why the answer is right\n`)
    console.log(`Added to ${shown(path)} at line ${before + 1}. Replace every TODO, then run .\\vl check`)
  } else if (kind === 'lesson') {
    const path = join(lessons, id + '.lesson.json')
    free(path)
    const lesson = JSON.parse(readFileSync(join(lessons, 'addresses.lesson.json'), 'utf8'))
    const order = Math.max(...readdirSync(lessons).map(f => JSON.parse(readFileSync(join(lessons, f), 'utf8')).order))
    Object.assign(lesson, { id, title: 'TODO: title', order: order + 1, after: [] })
    writeFileSync(path, JSON.stringify(lesson, null, 2) + '\n')
    made(path)
  } else if (kind === 'investigation') {
    const folder = join(scenarios, id)
    free(folder)
    cpSync(join(scenarios, 'service-left-behind'), folder, { recursive: true })
    for (const file of readdirSync(folder)) {
      const path = join(folder, file)
      let text = readFileSync(path, 'utf8').replaceAll('service-left-behind', id)
      if (file === 'lab.json') text = text.replace(/("(title|teaser)"\s*:\s*")[^"]*"/g, '$1TODO"')
      writeFileSync(path, text)
    }
    made(folder)
  } else stop(help)
}

// ---- copy ----

function copy(name) {
  if (!/^[a-z0-9-]+$/.test(name ?? '')) stop('Give the copy a short name, such as soc-rules.')
  const labs = resolve(root, '..', `VeyraLabs-${name}`), veyra = resolve(root, '..', `Veyra-${name}`)
  for (const folder of [labs, veyra]) if (existsSync(folder)) stop(`${folder} already exists.`)
  const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim()
  for (const [from, to] of [[root, labs], [veyraRoot(), veyra]]) {
    git('clone', '-q', from, to)
    git('-C', to, 'checkout', '-q', '-b', name)
  }
  const taken = readdirSync(resolve(root, '..')).map(f => join(root, '..', f, '.play/env.json')).filter(existsSync)
    .map(f => JSON.parse(readFileSync(f, 'utf8')).port)
  const port = Math.max(5311, ...taken) + 1
  mkdirSync(join(labs, '.play'), { recursive: true })
  writeFileSync(join(labs, '.play/env.json'), JSON.stringify({ port }))
  if (existsSync(join(work, 'labs.json'))) cpSync(join(work, 'labs.json'), join(labs, '.play/labs.json'))
  const npm = spawnSync('npm', ['ci', '--silent'], { cwd: join(labs, 'web'), shell: true, encoding: 'utf8' })
  console.log(`${labs}\n${veyra}\nbranch ${name}, test port ${port}, data in ${join(labs, '.play')}.${npm.status ? '\nnpm ci failed: run it in web.' : ''}
Builds there find their Veyra by themselves. Only committed work was copied.`)
}

// ---- check ----

function changedFiles(since) {
  const lines = (folder, ...a) => execFileSync('git', ['-C', folder, ...a], { encoding: 'utf8' }).split('\n').filter(Boolean)
  const of = folder => [...lines(folder, 'diff', '--name-only', since ?? 'HEAD'), ...lines(folder, 'ls-files', '--others', '--exclude-standard')]
  const veyra = lines(veyraRoot(), 'status', '--porcelain').map(l => l.slice(3)).filter(f => !f.endsWith('packages.lock.json'))
  return [...of(root), ...veyra.map(f => 'Veyra:' + f)]
}

/** Mistakes that can be named without building: unreadable JSON, a TODO left in, a plan naming no check. */
function lint(files) {
  const problems = []
  for (const file of files) {
    const path = join(root, file)
    if (!/^src\/.*(Content|Scenarios|Questions)\//.test(file) || !existsSync(path) || statSync(path).isDirectory()) continue
    const text = readFileSync(path, 'utf8')
    text.split('\n').forEach((line, i) => { if (/\bTODO\b/.test(line)) problems.push(`${file} line ${i + 1}: replace the TODO.`) })
    if (!file.endsWith('.json')) continue
    try { JSON.parse(text.replace(/^\s*\/\/.*$/gm, '')) }
    catch (e) {
      const at = Number(e.message.match(/position (\d+)/)?.[1])
      const line = e.message.match(/line (\d+)/)?.[1] ?? (Number.isNaN(at) ? '?' : text.slice(0, at).split('\n').length)
      problems.push(`${file} line ${line}: not valid JSON. Look for a missing or extra comma or quote there or just above.`)
      continue
    }
    if (!file.endsWith('.play.json')) continue
    const exercise = path.replace('.play.json', '.exercise.json')
    if (!existsSync(exercise)) { problems.push(`${file}: there is no problem of that name. Rename it to match its .exercise.json.`); continue }
    const own = JSON.parse(readFileSync(exercise, 'utf8'))
    const base = own.extends ? JSON.parse(readFileSync(join(api, 'Exercises/Bases', own.extends + '.json'), 'utf8')) : {}
    const ids = new Set([...(own.checks ?? []), ...(base.checks ?? [])].map(c => c.id))
    for (const c of JSON.parse(text).unsafe ?? [])
      for (const id of c.fails ?? []) if (!ids.has(id)) problems.push(`${file}: "${c.name}" expects a check "${id}". The checks are: ${[...ids].join(', ')}.`)
  }
  return problems
}

/** Which tests can notice a change to a file. An empty name means all of them. */
function testsFor(file) {
  if (/^(docs|tools|web)\/|\.md$|\.play\.json$|\.png$/.test(file)) return []
  if (/Exercises\/(Content|Bases)\//.test(file)) return ['FamilyTests', 'QuestionTests', 'SearchTests']
  if (/Questions\/.*\.txt$/.test(file)) return ['QuestionTests', 'OperatingSystemTests']
  if (/Learning\/Content\//.test(file)) return ['LessonTests', 'LessonFactsTests', 'OperatingSystemTests']
  if (/Investigations\/Scenarios\//.test(file)) return ['InvestigationTests', 'CoherenceTests', 'SolvableTests', 'SocTests']
  const own = file.match(/^tests\/.*\/(\w+Tests)\.cs$/)
  return own ? [own[1]] : ['']
}

async function check() {
  await heavy('vl check', { rerun: true })
  const since = args.includes('--since') ? args[args.indexOf('--since') + 1] : undefined
  const all = args.includes('--all')
  const files = changedFiles(since)
  if (!files.length && !all) return console.log('Nothing has changed. Use --since <rev> or --all.')
  const log = join(work, 'check.log')
  mkdirSync(work, { recursive: true })
  writeFileSync(log, '')
  let failed = false
  const run = (name, program, programArgs, pick, options = {}) => {
    const began = Date.now()
    const done = spawnSync(program, programArgs, { cwd: root, env: env(), encoding: 'utf8', maxBuffer: 1 << 26, ...options })
    const output = (done.stdout ?? '') + (done.stderr ?? '')
    appendFileSync(log, `\n## ${name}\n${output}`)
    const seconds = Math.round((Date.now() - began) / 1000)
    console.log(`${done.status === 0 ? 'ok  ' : 'FAIL'} ${name} (${seconds}s)`)
    if (done.status !== 0) {
      failed = true
      for (const line of pick(output.split(/\r?\n/)).slice(0, 12)) console.log('     ' + line.trim().slice(0, 240))
    }
  }

  const wrong = lint(all ? execFileSync('git', ['-C', root, 'ls-files', 'src'], { encoding: 'utf8' }).split('\n') : files)
  for (const line of wrong.slice(0, 12)) console.log('FAIL ' + line)
  if (wrong.length) process.exit(1) // building would only say the same, later and less clearly

  const tests = all ? new Set(['']) : new Set(files.flatMap(f => f.startsWith('Veyra:') ? ['']  : testsFor(f)))
  if (tests.size) {
    const filter = tests.has('') ? [] : ['--filter', [...tests].map(t => `FullyQualifiedName~${t}`).join('|')]
    run(tests.has('') ? 'all .NET tests' : `.NET tests: ${[...tests].join(', ')}`, 'dotnet',
      ['test', 'tests/VeyraLabs.Tests', '-nologo', ...filter],
      lines => {
        const found = lines.flatMap((l, i) => /^\s*(failed|Failed) \S|error [A-Z]+\d+|InvalidDataException/.test(l)
          ? [l, ...lines.slice(i + 1, i + 4).filter(x => /Assert|Expected|Actual|line \d+|\.cs:/.test(x))] : [])
        return [...new Set(found)]
      })
  }

  const problems = files.flatMap(f => f.match(/Exercises\/Content\/(.+?)\.(exercise|play)\.json$/)?.[1] ?? [])
  const simulator = all || files.some(f => /^Veyra:src\/Veyra\.Labs\/|^tools\/(play|lib\/(app|terminal))/.test(f))
  if (simulator || problems.length) {
    run('problems played through the app', 'node', ['tools/play.mjs', ...(simulator ? [] : ['--problem', [...new Set(problems)].join(',')])],
      lines => lines.filter(l => /^FAIL|Error|No written fix/.test(l)))
  }

  if (all || files.some(f => f.startsWith('web/') && !f.startsWith('web/e2e/'))) {
    run('web build and lint', 'npm run build --silent && npm run lint --silent', [], lines => lines.filter(l => /error|✖|×/i.test(l)),
      { cwd: join(root, 'web'), shell: true })
  }
  if (all || files.some(f => /^web\/(src\/(world|site|secops\/sim)|world-tests)/.test(f))) {
    run('simulated world, many seeds', 'npx playwright test -c playwright.world.config.ts', [], lines => lines.filter(l => /✘|Error|failed/.test(l)),
      { cwd: join(root, 'web'), shell: true })
  }
  if (all || files.some(f => /^web\/(src\/stage|tests-stage)\//.test(f))) {
    run('layout and physics, no picture', 'node --test tests-stage/*.test.ts', [], lines => lines.filter(l => /^not ok|Error/.test(l.trim())), { cwd: join(root, 'web'), shell: true })
  }
  // A change kept inside objects is proved by those objects' own checks and one look at them in a place.
  const assets = args.includes('--changed') && !all ? assetsChanged(files, since) : null
  const narrow = assets?.names.length ? assets : null
  if (narrow) {
    run(`objects: ${narrow.names.join(', ')}`, 'node', ['tools/asset.mjs', ...narrow.names, '--cam', 'front,side'], lines => lines.filter(l => /FAULT|Error|No asset|drew nothing/.test(l)))
    const place = placeWith(narrow.names)
    if (place) {
      run(`a picture of the ${place}`, 'node', ['tools/drive.mjs', `go ${place}`, 'shot changed-object'], lines => lines.filter(l => /FAIL|Error/.test(l)))
      console.log(`     Look at them: .play/asset/ and .play/drive/changed-object.png. Before handing a copy over, run .\\vl ui.`)
    }
  }
  // Rewording a sentence can only break a test that quotes it.
  const words = args.includes('--changed') && !all ? wordsChanged(files.filter(f => !narrow?.files.includes(f)), since) : null
  const covered = [...narrow?.files ?? [], ...words?.files ?? []]
  let specs = args.includes('--changed') && !all ? specsFor(files.filter(f => !covered.includes(f))) : []
  if (specs && words?.specs.length) specs = [...new Set([...specs, ...words.specs])]
  if (words?.files.length) console.log(`     Only wording changed in ${words.files.join(', ')}. See it with .\\vl drive; run .\\vl ui before handing a copy over.`)
  if (!specs || specs.length) {
    await turn()
    const began = Date.now(), done = await runSpecs(specs, env())
    appendFileSync(log, `\n## browser tests\n${done.output}`)
    console.log(`${done.status === 0 ? 'ok  ' : 'FAIL'} browser tests: ${specs?.join(', ') ?? 'all'} (${Math.round((Date.now() - began) / 1000)}s)`)
    if (done.status !== 0) {
      failed = true
      for (const line of done.output.split('\n').filter(l => /^FAIL|Error|browser:/.test(l)).slice(0, 12)) console.log('     ' + line.slice(0, 240))
    }
  }
  if (!tests.size && !simulator && !problems.length && !specs?.length && !files.some(f => f.startsWith('web/'))) console.log('Nothing to test for these changes.')
  if (failed) console.log(`Full output: ${log}`)
  process.exit(failed ? 1 : 0)
}

// ---- browser tests ----

async function ui() {
  const again = args.includes('--again'), rest = args.filter(a => a !== '--again')
  const whole = !rest.some(a => !a.startsWith('-') && Number.isNaN(Number(a)))
  if (whole) {
    const at = !again && !rest.length && passedAlready()
    if (at) return console.log(`The whole suite already passed at ${at}. Run it anyway with --again.`)
  }
  // Plain spec names (or none) can be shared out; anything else goes to Playwright as it is.
  const names = rest.map(a => a.replace(/\.spec(\.ts)?$/, ''))
  const plain = names.every(n => existsSync(join(root, `web/e2e/${n}.spec.ts`)))
  await turn()
  let status
  if (plain) {
    const done = await runSpecs(names.length ? names : null, env())
    console.log(done.output)
    status = done.status
  } else status = spawnSync(`npx playwright test --reporter=../tools/lib/e2e-reporter.mjs --trace off ${rest.join(' ')}`, [], { cwd: join(root, 'web'), shell: true, stdio: 'inherit', env: { ...env(), ...uiEnv() } }).status ?? 1
  if (status === 0 && whole && !rest.length) remember()
  process.exit(status)
}

// ---- the rest ----

// What goes to another program and is heavy waits its turn first.
const inTurn = async (what, ...rest) => { await heavy(what, { rerun: true }); passOn(...rest) }
const passOn = (program, programArgs, options) => process.exit(spawnSync(program, programArgs, { stdio: 'inherit', env: env(), ...options }).status ?? 1)

if (command === 'check') check()
else if (command === 'due') due(args.includes('--list'))
else if (command === 'checked') checked(args)
else if (command === 'new') create(...args)
else if (command === 'copy') copy(args[0])
else if (command === 'play') inTurn('vl play', 'node', [join(root, 'tools/play.mjs'), ...args], { cwd: root })
else if (command === 'rules') passOn('node', [join(root, 'tools/rules.mjs'), ...args], { cwd: root })
else if (command === 'sim') inTurn('vl sim', 'dotnet', ['run', join(root, 'tools/sim.cs'), '--', ...args], { cwd: root })
else if (command === 'asset') inTurn('vl asset', 'node', [join(root, 'tools/asset.mjs'), ...args], { cwd: root })
else if (command === 'shots') inTurn('vl shots', 'node', [join(root, 'tools/shots.mjs'), ...args], { cwd: root })
else if (command === 'drive') passOn('node', [join(root, 'tools/drive.mjs'), ...args], { cwd: root })
else if (command === 'run') passOn(process.execPath, [join(root, 'tools/heavy.mjs'), ...args])
else if (command === 'ui') ui()
else console.log(help)
