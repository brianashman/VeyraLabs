/**
 * The machine's files as the file manager and the editor see them: the same files the terminal works on, with their
 * owners and permissions. Every change is the command a learner would type, so the machine decides what is allowed.
 */
import { useEffect, useMemo, useState } from 'react'
import { post, request } from '../../../lib/api'
import { nameOf, parent } from '../../../site/disk'
import type { Drive } from '../Files'
import { deskUrl, run, useMachine } from './machine'

export type FileInfo = {
  path: string; folder: boolean; open: boolean; permissions: string; mode: number
  owner: string; group: string; size: number; modified: string; link: string | null
}

/** A path as one word of a command. Spaces and signs mean nothing inside single quotes. */
const word = (path: string) => `'${path}'`
const quoted = "The desktop can’t handle a ' in a name. Use the terminal for this one."

/** The drive of one attempt, as the learner or, with `admin`, as root. Undefined until it has been read. */
export function useDrive(attempt: string, admin: boolean): Drive | undefined {
  const { machine } = useMachine(attempt)
  const [files, setFiles] = useState<FileInfo[]>()
  const stamp = machine?.fileStamp
  useEffect(() => {
    let late = false
    void request<FileInfo[]>(`${deskUrl(attempt)}/files?admin=${admin}`).then((all) => { if (!late) setFiles(all) }, () => {})
    return () => { late = true }
  }, [attempt, admin, stamp])
  const users = machine?.users
  const groups = machine?.groups
  return useMemo(() => files && makeDrive(attempt, admin, files, users?.map((u) => u.name) ?? [], groups ?? []), [attempt, admin, files, users, groups])
}

function makeDrive(attempt: string, admin: boolean, files: FileInfo[], users: string[], groups: string[]): Drive {
  const byPath = new Map(files.map((f) => [f.path, f]))
  const inside = new Map<string, FileInfo[]>()
  for (const file of files) inside.set(parent(file.path), [...inside.get(parent(file.path)) ?? [], file])
  const find = (path: string) => path === '/' || byPath.has(path) ? path : undefined

  /** Runs it and hands back why it failed, if it did. */
  const command = async (line: string, ...paths: string[]) => {
    if (paths.some((p) => p.includes("'"))) return quoted
    const ran = await run(attempt, `${admin ? 'sudo ' : ''}${line}`)
    return ran.code ? ran.error.trim() || ran.output.trim() || 'That did not work.' : undefined
  }

  return {
    root: '/',
    find,
    entry: (path) => {
      if (path === '/') return { dir: true, size: 4096 }
      const f = byPath.get(path)
      return f && { dir: f.folder, size: f.size, link: !!f.link, type: f.link ? `Link to ${f.link}` : f.folder && !f.open ? 'Folder, no access' : undefined }
    },
    children: (folder) => [...inside.get(folder) ?? []]
      .sort((a, b) => Number(b.folder) - Number(a.folder) || nameOf(a.path).localeCompare(nameOf(b.path)))
      .map((f) => f.path),
    freeName: (folder, name, tag = ' copy') => {
      const dot = name.lastIndexOf('.'), stem = dot > 0 ? name.slice(0, dot) : name, end = dot > 0 ? name.slice(dot) : ''
      let next = name
      for (let n = 1; find(`${folder === '/' ? '' : folder}/${next}`); n++) next = `${stem}${tag}${n > 1 || !tag.trim() ? ` ${n + 1}` : ''}${end}`
      return next
    },
    create: (path, dir) => command(`${dir ? 'mkdir' : 'touch'} ${word(path)}`, path),
    remove: (path) => command(`rm ${byPath.get(path)?.folder && !byPath.get(path)?.link ? '-r ' : ''}${word(path)}`, path),
    transfer: async (from, to, move) => {
      // mv and cp write over a file without a word, so the machine is asked first. The list here can be a moment old.
      try {
        const now = await request<FileInfo[]>(`${deskUrl(attempt)}/files?admin=${admin}`)
        if (now.some((f) => f.path === to)) return `There is already a file or folder called ${nameOf(to)} in ${parent(to)}. Rename or delete it first.`
      } catch (e) { return (e as Error).message }
      return command(`${move ? 'mv' : `cp ${byPath.get(from)?.folder ? '-r ' : ''}`} ${word(from)} ${word(to)}`, from, to)
    },
    read: async (path) => {
      try {
        const file = await request<{ text: string | null; error: string | null }>(`${deskUrl(attempt)}/file?path=${encodeURIComponent(path)}&admin=${admin}`)
        return file.error === null ? { text: file.text ?? '' } : { error: `${path}: ${file.error}`, missing: file.error === 'No such file or directory' }
      } catch (e) { return { error: (e as Error).message } }
    },
    write: async (path, text) => {
      try {
        const saved = await post<{ error: string | null }>(`${deskUrl(attempt)}/file`, { path, text, admin })
        return saved.error === null ? undefined : `${path}: ${saved.error}`
      } catch (e) { return (e as Error).message }
    },
    columns: [
      ['Owner', (path) => byPath.get(path)?.owner ?? ''],
      ['Group', (path) => byPath.get(path)?.group ?? ''],
      ['Permissions', (path) => byPath.get(path)?.permissions ?? ''],
    ],
    properties: (path) => {
      const file = byPath.get(path)
      return file && <Permissions key={path} file={file} users={users} groups={groups} command={command} />
    },
  }
}

/** Owner, group and who may read, write and run it: chown and chmod with boxes to tick. */
function Permissions({ file, users, groups, command }: { file: FileInfo; users: string[]; groups: string[]; command: (line: string, ...paths: string[]) => Promise<string | undefined> }) {
  // Only what has been changed here is held. The rest follows the file, as the terminal may change it meanwhile.
  const [edit, setEdit] = useState<{ mode?: number; owner?: string; group?: string }>({})
  const mode = edit.mode ?? file.mode & 0o777, owner = edit.owner ?? file.owner, group = edit.group ?? file.group
  const [said, setSaid] = useState<{ text: string; bad: boolean }>()
  const special = file.mode & 0o7000
  const octal = (special | mode).toString(8).padStart(3, '0')
  const apply = async () => {
    const lines = [
      ...(owner !== file.owner || group !== file.group ? [`chown ${owner}:${group} ${word(file.path)}`] : []),
      ...(mode !== (file.mode & 0o777) ? [`chmod ${octal} ${word(file.path)}`] : []),
    ]
    for (const line of lines) {
      const error = await command(line, file.path)
      if (error) return setSaid({ text: error, bad: true })
    }
    setEdit({})
    setSaid({ text: lines.length ? `Ran ${lines.join(' and ')}` : 'Nothing changed.', bad: false })
  }
  return (
    <>
      <dl className="os-facts">
        <dt><label htmlFor="lx-owner">Owner</label></dt>
        <dd><select id="lx-owner" value={owner} onChange={(e) => setEdit({ ...edit, owner: e.target.value })}>{[...new Set([...users, file.owner])].map((n) => <option key={n}>{n}</option>)}</select></dd>
        <dt><label htmlFor="lx-group">Group</label></dt>
        <dd><select id="lx-group" value={group} onChange={(e) => setEdit({ ...edit, group: e.target.value })}>{[...new Set([...groups, file.group])].map((n) => <option key={n}>{n}</option>)}</select></dd>
      </dl>
      <table className="lx-table">
        <thead><tr><th /><th scope="col">Read</th><th scope="col">Write</th><th scope="col">{file.folder ? 'Enter' : 'Run'}</th></tr></thead>
        <tbody>
          {([['Owner', 6], ['Group', 3], ['Everyone else', 0]] as const).map(([who, shift]) => (
            <tr key={who}>
              <th scope="row">{who}</th>
              {([['read', 4], ['write', 2], ['run', 1]] as const).map(([what, bit]) => (
                <td key={what}><input type="checkbox" aria-label={`${who} may ${file.folder && what === 'run' ? 'enter' : what}`} checked={!!(mode & (bit << shift))} onChange={() => setEdit({ ...edit, mode: mode ^ (bit << shift) })} /></td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p>Mode {octal}</p>
      {said && <p role={said.bad ? 'alert' : 'status'} className={said.bad ? 'os-warn' : undefined}>{said.text}</p>}
      <p><button type="button" onClick={() => void apply()}>Change permissions</button></p>
    </>
  )
}
