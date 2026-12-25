/**
 * The files on a simulated computer. A device's `disk` holds every folder and file by its full path, spelled as it was
 * made. A path from C:\ is a Windows one and its names are matched without regard to case; a path from / is a Linux one
 * and case counts. Each change returns a new site, or says in that system's words why not.
 */
import { record, setDevice, type Site } from './model'

export type Entry = { dir: true } | { text: string }
export type Disk = Record<string, Entry>
export type Change = { site: Site } | { error: string }

export const ROOT = 'C:\\'
const linux = (path: string) => path.startsWith('/')
export const rootOf = (path: string) => linux(path) ? '/' : ROOT
export const separator = (path: string) => linux(path) ? '/' : '\\'
/** A path or name as it is compared: Windows does not mind the case. */
const key = (path: string, style = path) => linux(style) ? path : path.toLowerCase()
/** Whether two paths name the same place. */
export const samePath = (a: string, b: string) => key(a) === key(b, a)
export const isFolder = (e: Entry | undefined): e is { dir: true } => !!e && 'dir' in e
export const parent = (path: string) => { const cut = path.lastIndexOf(separator(path)); return cut < rootOf(path).length ? rootOf(path) : path.slice(0, cut) }
export const nameOf = (path: string) => path === rootOf(path) ? path : path.slice(path.lastIndexOf(separator(path)) + 1)
export const join = (folder: string, name: string) => `${folder.replace(/[\\/]$/, '')}${separator(folder)}${name}`

/** A path as typed, from the folder it was typed in, with `.` and `..` worked out. */
export function full(path: string, from = ROOT): string {
  if (linux(from)) {
    const parts: string[] = []
    for (const part of (path.startsWith('/') ? path : `${from}/${path}`).split('/')) {
      if (part === '..') parts.pop()
      else if (part && part !== '.') parts.push(part)
    }
    return `/${parts.join('/')}`
  }
  let p = path.replace(/\//g, '\\').replace(/^\.$/, from)
  if (!/^[a-z]:/i.test(p)) p = p.startsWith('\\') ? `C:${p}` : join(from, p)
  const parts: string[] = []
  for (const part of p.slice(2).split('\\')) {
    if (part === '..') parts.pop()
    else if (part && part !== '.') parts.push(part)
  }
  return `${p[0].toUpperCase()}:\\${parts.join('\\')}`
}

const diskOf = (site: Site, id: string): Disk => site.devices[id].disk ?? {}
/** The path as the disk spells it, or nothing when there is nothing there. */
export function find(site: Site, id: string, path: string): string | undefined {
  if (samePath(path, rootOf(path))) return rootOf(path)
  return Object.keys(diskOf(site, id)).find((p) => samePath(path, p))
}
export const entry = (site: Site, id: string, path: string): Entry | undefined => {
  const at = find(site, id, path)
  return at !== undefined && at === rootOf(at) ? { dir: true } : at === undefined ? undefined : diskOf(site, id)[at]
}
/** What a folder holds: folders first, each by name. */
export function children(site: Site, id: string, folder: string): string[] {
  const at = find(site, id, folder) ?? folder
  const disk = diskOf(site, id)
  return Object.keys(disk).filter((p) => samePath(parent(p), at))
    .sort((a, b) => Number(isFolder(disk[b])) - Number(isFolder(disk[a])) || nameOf(a).localeCompare(nameOf(b)))
}
const within = (path: string, folder: string) => samePath(path, folder) || key(path).startsWith(key(join(folder, ''), path))

/** A name the system will not take, judged by the path it is in. */
export const badName = (path: string) => {
  const name = nameOf(path)
  return !name.trim() || (linux(path) ? name === '.' || name === '..' : /[\\/:*?"<>|]/.test(name) || /[. ]$/.test(name))
}
const bad = (path: string) => linux(path) ? 'That is not a name a file can have.' : 'A file name can\u2019t contain any of the following characters: \\ / : * ? " < > |'
const missing = (path: string) => linux(path) ? `${path}: No such file or directory` : `Cannot find path '${path}' because it does not exist.`
const noFolder = (path: string) => linux(path) ? missing(path) : `Could not find a part of the path '${path}'.`
const taken = (path: string) => linux(path) ? `${path}: File exists` : `An item with the name '${nameOf(path)}' already exists.`

const put = (site: Site, id: string, disk: Disk, action: string, path: string): Change =>
  ({ site: record(setDevice(site, id, { disk }), { computer: id, kind: 'file', fields: { action, path } }) })

/** A new folder or file. The folder it goes in has to be there already. */
export function create(site: Site, id: string, path: string, what: Entry): Change {
  const folder = find(site, id, parent(path))
  if (folder === undefined || !isFolder(entry(site, id, folder))) return { error: noFolder(path) }
  if (badName(path)) return { error: bad(path) }
  if (find(site, id, path) !== undefined) return { error: taken(path) }
  return put(site, id, { ...diskOf(site, id), [join(folder, nameOf(path))]: what }, 'created', path)
}

/** New text for a file, which is made if it is not there. */
export function write(site: Site, id: string, path: string, text: string): Change {
  const at = find(site, id, path)
  if (at === undefined) return create(site, id, path, { text })
  if (isFolder(entry(site, id, at))) return { error: linux(at) ? `${at}: Is a directory` : `Access to the path '${at}' is denied.` }
  return put(site, id, { ...diskOf(site, id), [at]: { text } }, 'changed', at)
}

export function remove(site: Site, id: string, path: string): Change {
  const at = find(site, id, path)
  if (at === undefined) return { error: missing(path) }
  if (at === rootOf(at)) return { error: 'The root of the drive cannot be deleted.' }
  return put(site, id, Object.fromEntries(Object.entries(diskOf(site, id)).filter(([p]) => !within(p, at))), 'deleted', at)
}

/** Copies or moves a file, or a folder with all it holds, to a new full path. */
export function transfer(site: Site, id: string, from: string, to: string, move: boolean): Change {
  const at = find(site, id, from), folder = find(site, id, parent(to))
  if (at === undefined) return { error: missing(from) }
  if (at === rootOf(at)) return { error: 'The root of the drive cannot be moved or copied.' }
  if (folder === undefined || !isFolder(entry(site, id, folder))) return { error: noFolder(to) }
  if (badName(to)) return { error: bad(to) }
  const target = join(folder, nameOf(to))
  if (within(target, at) && !samePath(target, at)) return { error: 'The destination folder is a subfolder of the source folder.' }
  // The same place under a different spelling is a rename.
  const same = samePath(target, at)
  if ((same && (!move || target === at)) || (!same && find(site, id, target) !== undefined)) return { error: taken(to) }
  const disk = diskOf(site, id)
  const moved = Object.fromEntries(Object.entries(disk).filter(([p]) => within(p, at)).map(([p, e]) => [target + p.slice(at.length), e]))
  const rest = move ? Object.fromEntries(Object.entries(disk).filter(([p]) => !within(p, at))) : disk
  return put(site, id, { ...rest, ...moved }, move ? 'moved' : 'copied', target)
}

/** A name for a copy made where the first one is: "notes - Copy.txt". */
export function freeName(site: Site, id: string, folder: string, name: string, tag = ' - Copy'): string {
  if (find(site, id, join(folder, name)) === undefined) return name
  const dot = name.lastIndexOf('.'), stem = dot > 0 ? name.slice(0, dot) : name, end = dot > 0 ? name.slice(dot) : ''
  for (let n = 1; ; n++) {
    const next = `${stem}${tag}${n > 1 ? ` (${n})` : ''}${end}`
    if (find(site, id, join(folder, next)) === undefined) return next
  }
}
