/** A plain text editor on the server's files. What is saved is what every other program then reads. */
import { useEffect, useState } from 'react'
import { nameOf } from '../../site/disk'
import { Dialog } from '../../screens/os/kit'
import type { Drive } from './Files'

/** What each file held when the typing on it began, so a change made meanwhile is not written over unasked. */
const began = new WeakMap<Map<string, string>, Map<string, string>>()

/** "1 line", "3 lines". */
function counted(text: string) {
  const n = text ? text.replace(/\n$/, '').split('\n').length : 0
  return n === 1 ? '1 line' : `${n} lines`
}

export function Editor({ drive, path, drafts }: {
  drive: Drive; path?: string
  /** Typing not yet saved, by file. It is kept outside, so closing the window loses nothing. */
  drafts: Map<string, string>
}) {
  const [, redraw] = useState(0)
  const [problem, setProblem] = useState('')
  const [saved, setSaved] = useState<string>()
  const [gone, setGone] = useState<{ error: string; missing?: boolean }>()
  const [asking, setAsking] = useState(false)
  // Read again whenever the disk may have changed.
  useEffect(() => {
    if (!path) return
    let late = false
    void drive.read(path).then((got) => {
      if (late) return
      setSaved('text' in got ? got.text : '')
      setGone('error' in got ? got : undefined)
    })
    return () => { late = true }
  }, [drive, path])
  if (!path) return <p>Open a text file from Files.</p>
  if (saved === undefined) return <p role="status">Opening…</p>
  const text = drafts.get(path) ?? saved
  const changed = text !== saved
  // A file that could not be read is never written: what is in it is not known. A missing one may be made.
  const locked = !!gone && !gone.missing
  const starts = began.get(drafts) ?? new Map<string, string>()
  began.set(drafts, starts)
  const newer = !gone && drafts.has(path) && starts.has(path) && starts.get(path) !== saved && text !== saved
  const set = (to: string) => {
    if (to === saved) drafts.delete(path)
    else {
      if (!drafts.has(path)) starts.set(path, saved)
      drafts.set(path, to)
    }
    setProblem('')
    redraw((n) => n + 1)
  }
  const save = async (over = false) => {
    if (locked) return
    // Read once more, because the file may have changed since it was last shown.
    const now = await drive.read(path)
    if ('error' in now && !now.missing) return setProblem(now.error)
    const from = starts.get(path)
    if (!over && 'text' in now && drafts.has(path) && from !== undefined && now.text !== from && now.text !== text) return setAsking(true)
    const error = await drive.write(path, text)
    if (error) return setProblem(error)
    drafts.delete(path)
    setSaved(text)
    setGone(undefined)
  }
  return (
    <div className="os-editor" onKeyDown={(event) => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); void save() } }}>
      <div className="os-toolbar">
        <button type="button" className="os-btn" disabled={locked || (!changed && !gone)} onClick={() => void save()}>Save</button>
        <button type="button" className="os-btn" disabled={!changed} onClick={() => set(saved)}>Undo all changes</button>
        <span className="os-file" role="status">{changed ? 'Not saved' : ''}</span>
      </div>
      {gone && <p className="os-warn">{gone.error}</p>}
      {newer && <p className="os-warn">The file has changed since you started typing. “Undo all changes” shows what it holds now.</p>}
      {problem && <p role="alert" className="os-warn">{problem}</p>}
      <textarea aria-label={`Contents of ${nameOf(path)}`} spellCheck={false} value={text} readOnly={locked} onChange={(event) => set(event.target.value)} />
      <p className="os-status">{path} · {counted(text)}</p>
      {asking && (
        <Dialog title="Save over the newer file?" cancel={() => setAsking(false)}>
          <p>{nameOf(path)} has changed since you started typing. Saving replaces those changes with yours.</p>
          <footer>
            <button type="button" onClick={() => setAsking(false)}>Cancel</button>
            <button type="submit" className="os-primary" onClick={() => { setAsking(false); void save(true) }}>Save anyway</button>
          </footer>
        </Dialog>
      )}
    </div>
  )
}
