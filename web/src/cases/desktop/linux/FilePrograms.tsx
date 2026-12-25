/** Files and the text editor. Both can work as the administrator, which is sudo with a switch. */
import { useEffect, useState } from 'react'
import { Editor } from '../Editor'
import { Files, type Place } from '../Files'
import { useDrive } from './drive'

/**
 * What the two windows share. It is kept by attempt and by how often it was started over, so closing the desktop loses
 * neither your place nor your typing, and starting over loses both.
 */
export type FileState = { at: string; open?: string; admin: boolean; drafts: Map<string, string> }
const kept = new Map<string, FileState>()
const readers = new Set<() => void>()

function useFiles(id: string) {
  const state = kept.get(id) ?? { at: '/home/student', admin: false, drafts: new Map<string, string>() }
  kept.set(id, state)
  const [, redraw] = useState(0)
  useEffect(() => {
    const read = () => redraw((n) => n + 1)
    readers.add(read)
    return () => { readers.delete(read) }
  }, [])
  const set = (to: Partial<FileState>) => { kept.set(id, { ...kept.get(id)!, ...to }); readers.forEach((read) => read()) }
  return [state, set] as const
}

const places: Place[] = [
  ['Home', '/home/student', 'folder'],
  ['Computer', '/', 'files'],
  ['Settings files', '/etc', 'folder'],
  ['Logs', '/var/log', 'log'],
  ['Programs', '/usr/local/bin', 'folder'],
  ['Temporary', '/tmp', 'folder'],
]

const Admin = ({ on, set }: { on: boolean; set: (on: boolean) => void }) => (
  <label className={on ? 'lx-admin lx-admin-on' : 'lx-admin'}>
    <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />
    {on ? 'Working as administrator (sudo)' : 'Work as administrator'}
  </label>
)

export function FilesProgram({ attempt, kept }: { attempt: string; kept: string }) {
  const [state, set] = useFiles(kept)
  const drive = useDrive(attempt, state.admin)
  if (!drive) return <p role="status">Reading the files…</p>
  return (
    <div className="lx-app">
      <Files drive={drive} places={places} at={state.at} go={(at) => set({ at })} open={(open) => set({ open })} />
      <Admin on={state.admin} set={(admin) => set({ admin })} />
    </div>
  )
}

export function EditorProgram({ attempt, kept }: { attempt: string; kept: string }) {
  const [state, set] = useFiles(kept)
  const drive = useDrive(attempt, state.admin)
  if (!drive) return <p role="status">Reading the files…</p>
  return (
    <div className="lx-app">
      <Editor key={state.open} drive={drive} path={state.open} drafts={state.drafts} />
      {state.open && <Admin on={state.admin} set={(admin) => set({ admin })} />}
    </div>
  )
}
