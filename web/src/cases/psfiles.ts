/** The file commands of the clinic server's PowerShell window, on the same disk the Files window shows. */
import type { Args } from '../site/psline'
import { children, create, entry, find, freeName, full, isFolder, join, nameOf, parent, remove, transfer, write, type Change } from '../site/disk'
import type { Site } from '../site/model'

export type FileResult = { site: Site; out: string[]; cwd?: string }

export const fileAliases: Record<string, string> = {
  cd: 'set-location', chdir: 'set-location', sl: 'set-location', pwd: 'get-location', gl: 'get-location', cat: 'get-content', type: 'get-content', gc: 'get-content',
  ren: 'rename-item', rni: 'rename-item', copy: 'copy-item', cp: 'copy-item', cpi: 'copy-item', move: 'move-item', mv: 'move-item', mi: 'move-item', ni: 'new-item', sc: 'set-content', ac: 'add-content',
}

export const fileParams: Record<string, [string[], string[]?]> = {
  'get-childitem': [['path'], ['recurse']],
  'set-location': [['path']],
  'get-location': [[]],
  'test-path': [['path']],
  'get-content': [['path']],
  'set-content': [['path', 'value']],
  'add-content': [['path', 'value']],
  'new-item': [['path', 'name', 'itemtype', 'value'], ['force']],
  mkdir: [['path']],
  md: [['path']],
  'rename-item': [['path', 'newname']],
  'copy-item': [['path', 'destination'], ['recurse', 'force']],
  'move-item': [['path', 'destination'], ['force']],
  'remove-item': [['path'], ['recurse', 'force']],
}

export const fileTitles = ['Get-ChildItem', 'Set-Location', 'Get-Location', 'Test-Path', 'Get-Content', 'Set-Content', 'Add-Content', 'New-Item', 'Rename-Item', 'Copy-Item', 'Move-Item', 'Remove-Item']

const listing = (site: Site, folder: string) => {
  const rows = children(site, 'server', folder).map((p) => {
    const e = entry(site, 'server', p)!
    return isFolder(e) ? `d-----  ${''.padStart(8)}  ${nameOf(p)}` : `-a----  ${String(e.text.length).padStart(8)}  ${nameOf(p)}`
  })
  return rows.length ? ['', `    Directory: ${folder}`, '', 'Mode      Length  Name', '----      ------  ----', ...rows, ''] : []
}

/** One file command, run in the folder `cwd`. `fail` words an error as that command's. */
export function fileCommand(site: Site, name: string, { named, loose }: Args, cwd: string, fail: (...out: string[]) => FileResult): FileResult {
  const same: FileResult = { site, out: [] }
  const say = (...out: string[]): FileResult => ({ site, out })
  const done = (change: Change): FileResult => 'error' in change ? fail(change.error) : { site: change.site, out: [] }
  const given = named.path ?? loose[0]
  const path = given === undefined ? cwd : full(given, cwd)
  const real = find(site, 'server', path)
  const missing = () => fail(`Cannot find path '${path}' because it does not exist.`)

  if (name === 'get-location') return say('', 'Path', '----', cwd, '')
  if (name === 'set-location') {
    if (real === undefined || !isFolder(entry(site, 'server', real))) return missing()
    return { ...same, cwd: real }
  }
  if (name === 'test-path') return say(real === undefined ? 'False' : 'True')
  if (name === 'get-childitem') {
    if (real === undefined) return missing()
    return isFolder(entry(site, 'server', real)) ? say(...listing(site, real)) : say(...listing(site, parent(real)).filter((l, i) => i < 5 || l.endsWith(`  ${nameOf(real)}`)))
  }
  if (name === 'get-content') {
    if (given === undefined) return fail('Name the file: Get-Content <path>')
    if (real === undefined) return missing()
    const e = entry(site, 'server', real)!
    if (isFolder(e)) return fail(`Access to the path '${real}' is denied.`)
    if (/\.docx$/i.test(real)) return fail('This is a Word document, not plain text, and no program on this server opens it.')
    return say(...e.text.replace(/\n$/, '').split('\n'))
  }
  if (name === 'set-content' || name === 'add-content') {
    const value = named.value ?? loose[named.path === undefined ? 1 : 0]
    if (given === undefined || value === undefined) return fail('Say which file and what: -Path <file> -Value "text"')
    const had = entry(site, 'server', path)
    return done(write(site, 'server', path, `${name === 'add-content' && had && !isFolder(had) ? had.text : ''}${value}\n`))
  }
  if (name === 'new-item' || name === 'mkdir' || name === 'md') {
    if (given === undefined && !named.name) return fail('Give the path: New-Item <path> -ItemType File (or Directory)')
    const at = named.name ? join(path, named.name) : path
    const folder = name !== 'new-item' || /^dir/i.test(named.itemtype ?? '')
    const change = create(site, 'server', at, folder ? { dir: true } : { text: named.value ?? '' })
    return 'error' in change ? fail(change.error) : { site: change.site, out: listing(change.site, find(change.site, 'server', parent(at))!).filter((l, i) => i < 5 || l.endsWith(`  ${nameOf(at)}`)) }
  }
  if (given === undefined) return fail('Name the file or folder.')
  if (real === undefined) return missing()
  if (name === 'rename-item') {
    const to = named.newname ?? loose[named.path === undefined ? 1 : 0]
    if (!to) return fail('Give the new name with -NewName.')
    return done(transfer(site, 'server', real, join(parent(real), to), true))
  }
  if (name === 'copy-item' || name === 'move-item') {
    const to = named.destination ?? loose[named.path === undefined ? 1 : 0]
    if (!to) return fail('Say where to with -Destination.')
    let target = full(to, cwd)
    // Into a folder keeps the name; anything else is the new name.
    if (isFolder(entry(site, 'server', target))) target = join(target, name === 'copy-item' && target.toLowerCase() === parent(real).toLowerCase() ? freeName(site, 'server', target, nameOf(real)) : nameOf(real))
    return done(transfer(site, 'server', real, target, name === 'move-item'))
  }
  const e = entry(site, 'server', real)
  if (isFolder(e) && children(site, 'server', real).length && !('recurse' in named)) return fail(`The folder ${real} is not empty. Add -Recurse to delete it and all it holds.`)
  if (cwd.toLowerCase() === real.toLowerCase() || cwd.toLowerCase().startsWith(`${real.toLowerCase()}\\`)) return fail(`Cannot remove the item at '${real}' because it is in use.`)
  return done(remove(site, 'server', real))
}
