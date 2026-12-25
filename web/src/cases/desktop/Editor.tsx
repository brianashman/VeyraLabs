/** A plain text editor on the server's files. What is saved is what every other program then reads. */
import { useEffect, useState } from 'react'
import { nameOf } from '../../site/disk'
import type { Drive } from './Files'

export function Editor({ drive, path, drafts }: {
  drive: Drive; path?: string
  /** Typing not yet saved, by file. It is kept outside, so closing the window loses nothing. */
  drafts: Map<string, string>
}) {
  const [, redraw] = useState(0)
  const [problem, setProblem] = useState('')
  const [saved, setSaved] = useState<string>()
  const [gone, setGone] = useState('')
  // Read again whenever the disk may have changed.
  useEffect(() => {
    if (!path) return
    let late = false
    void drive.read(path).then((got) => {
      if (late) return
      setSaved('text' in got ? got.text : '')
      setGone('error' in got ? got.error : '')
    })
    return () => { late = true }
  }, [drive, path])
  if (!path) return <p>Open a text file from Files.</p>
  if (saved === undefined) return <p role="status">Opening…</p>
  const text = drafts.get(path) ?? saved
  const changed = text !== saved
  const set = (to: string) => { if (to === saved) drafts.delete(path); else drafts.set(path, to); setProblem(''); redraw((n) => n + 1) }
  const save = async () => {
    const error = await drive.write(path, text)
    if (error) return setProblem(error)
    drafts.delete(path)
    setSaved(text)
    setGone('')
  }
  return (
    <div className="os-editor" onKeyDown={(event) => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); void save() } }}>
      <div className="os-toolbar">
        <button type="button" className="os-btn" disabled={!changed && !gone} onClick={() => void save()}>Save</button>
        <button type="button" className="os-btn" disabled={!changed} onClick={() => set(saved)}>Undo all changes</button>
        <span className="os-file" role="status">{changed ? 'Not saved' : ''}</span>
      </div>
      {gone && <p className="os-warn">{gone}</p>}
      {problem && <p role="alert" className="os-warn">{problem}</p>}
      <textarea aria-label={`Contents of ${nameOf(path)}`} spellCheck={false} value={text} onChange={(event) => set(event.target.value)} />
      <p className="os-status">{path} · {text ? text.replace(/\n$/, '').split('\n').length : 0} lines</p>
    </div>
  )
}
