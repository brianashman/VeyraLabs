/** The log viewer: the system journal, for everything or one service, and the files in /var/log. */
import { useEffect, useState } from 'react'
import { request } from '../../../lib/api'
import { deskUrl, look, type Machine } from './machine'
import { OnMachine } from './parts'

const bad = /fail|error|denied|refused|unreachable|traceback|not permitted/i

export function Logs({ attempt }: { attempt: string }) {
  return <OnMachine attempt={attempt}>{(machine) => <Journal attempt={attempt} machine={machine} />}</OnMachine>
}

function Journal({ attempt, machine }: { attempt: string; machine: Machine }) {
  // "" is the whole journal; "unit:x" is one service's part of it; a path is a file.
  const [source, setSource] = useState('')
  const [words, setWords] = useState('')
  const [files, setFiles] = useState<string[]>([])
  const [read, setRead] = useState<{ source: string; lines: string[] }>()
  useEffect(() => {
    void request<{ path: string; folder: boolean }[]>(`${deskUrl(attempt)}/files?admin=true`)
      .then((all) => setFiles(all.filter((f) => !f.folder && f.path.startsWith('/var/log/')).map((f) => f.path)), () => setFiles([]))
  }, [attempt, machine])
  useEffect(() => {
    if (!source) return
    let gone = false
    const text = source.startsWith('unit:')
      ? look(attempt, `sudo journalctl -u ${source.slice(5)} -n 400`).then((ran) => ran.output || ran.error)
      : request<{ text: string | null; error: string | null }>(`${deskUrl(attempt)}/file?path=${encodeURIComponent(source)}&admin=true`).then((file) => file.text ?? file.error ?? '', (e: Error) => e.message)
    void text.then((all) => { if (!gone) setRead({ source, lines: all.split('\n').filter(Boolean) }) })
    return () => { gone = true }
    // The journal says whether it has anything new, and the file stamp whether a log file was written.
  }, [attempt, source, machine.journal.length, machine.journal.at(-1), machine.fileStamp])

  const lines = source ? (read?.source === source ? read.lines : []) : machine.journal
  const shown = words ? lines.filter((l) => l.toLowerCase().includes(words.toLowerCase())) : lines
  return (
    <>
      <div className="os-toolbar">
        <select aria-label="Which log" value={source} onChange={(e) => setSource(e.target.value)}>
          <option value="">Whole journal</option>
          <optgroup label="One service">{machine.units.map((u) => <option key={u.name} value={`unit:${u.name}`}>{u.name}</option>)}</optgroup>
          {!!files.length && <optgroup label="Files">{files.map((f) => <option key={f}>{f}</option>)}</optgroup>}
        </select>
        <input type="search" className="lx-grow" aria-label="Find in the log" placeholder="Find" data-own-keys value={words} onChange={(e) => setWords(e.target.value)} />
      </div>
      {/* Read from the bottom, as a log is: the newest line is in view as it arrives. */}
      <div className="lx-log" tabIndex={0} aria-label="Log lines">
        <div>{shown.map((line, i) => <p key={i} className={bad.test(line) ? 'lx-bad' : undefined}>{line}</p>)}</div>
      </div>
      <p className="os-status" role="status">{shown.length} {shown.length === 1 ? 'line' : 'lines'}{words ? ` with “${words}”` : ''}</p>
    </>
  )
}
