/** A plain text editor on the server's files. What is saved is what every other program then reads. */
import { useState } from 'react'
import { entry, isFolder, nameOf, write } from '../../site/disk'
import type { Site } from '../../site/model'

export function Editor({ site, change, path, drafts }: {
  site: Site; change: (next: Site) => void; path?: string
  /** Typing not yet saved, by file. It is kept outside, so closing the window loses nothing. */
  drafts: Map<string, string>
}) {
  const [, redraw] = useState(0)
  const [problem, setProblem] = useState('')
  if (!path) return <p>Open a text file from Files.</p>
  const e = entry(site, 'server', path)
  const saved = e && !isFolder(e) ? e.text : ''
  const text = drafts.get(path) ?? saved
  const changed = text !== saved
  const set = (to: string) => { if (to === saved) drafts.delete(path); else drafts.set(path, to); setProblem(''); redraw((n) => n + 1) }
  const save = () => {
    const made = write(site, 'server', path, text)
    if ('error' in made) return setProblem(made.error)
    drafts.delete(path)
    change(made.site)
  }
  return (
    <div className="os-editor" onKeyDown={(event) => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); save() } }}>
      <div className="os-toolbar">
        <button type="button" className="os-btn" disabled={!changed && !!e} onClick={save}>Save</button>
        <button type="button" className="os-btn" disabled={!changed} onClick={() => set(saved)}>Undo all changes</button>
        <span className="os-file" role="status">{changed ? 'Not saved' : ''}</span>
      </div>
      {!e && <p className="os-warn">This file is no longer on the disk. Save to make it again.</p>}
      {problem && <p role="alert" className="os-warn">{problem}</p>}
      <textarea aria-label={`Contents of ${nameOf(path)}`} spellCheck={false} value={text} onChange={(event) => set(event.target.value)} />
      <p className="os-status">{path} · {text ? text.replace(/\n$/, '').split('\n').length : 0} lines</p>
    </div>
  )
}
