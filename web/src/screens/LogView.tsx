/** A log to read: search words, narrow by column, and follow a record to the machine it is about. */
import { useEffect, useRef, useState } from 'react'
import './desktop.css'

export type Column = {
  name: string
  /** Offers its values to narrow by. */
  filter?: boolean
  /** Names a machine: each value is a button. */
  machine?: boolean
}

export function LogView({ columns, rows, note, onMachine }: { columns: Column[]; rows: string[][]; note?: string; onMachine?: (name: string) => void }) {
  const [text, setText] = useState('')
  const [only, setOnly] = useState<Record<number, string>>({})
  const [newest, setNewest] = useState(false)
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  // A word with a minus in front leaves out the records that have it.
  const shown = rows.filter((row) => {
    const line = row.join(' ').toLowerCase()
    return words.every((w) => w.length > 1 && w.startsWith('-') ? !line.includes(w.slice(1)) : line.includes(w))
      && Object.entries(only).every(([i, value]) => !value || row[Number(i)] === value)
  })
  if (newest) shown.reverse()
  // New records keep coming in. The view follows them while it is at the end, and stays put once scrolled back.
  const box = useRef<HTMLDivElement>(null)
  const atEnd = useRef(true)
  useEffect(() => { if (atEnd.current && !newest && box.current) box.current.scrollTop = box.current.scrollHeight }, [rows.length, newest])
  const narrowed = words.length > 0 || Object.values(only).some(Boolean)
  return (
    <div className="logview">
      <div className="logview-bar">
        <input autoFocus type="search" aria-label="Search the log" placeholder="Search words, -word to leave out" value={text} onChange={(e) => setText(e.target.value)} />
        {columns.map((c, i) => c.filter && (
          <select key={c.name} aria-label={`Only this ${c.name.toLowerCase()}`} value={only[i] ?? ''} onChange={(e) => setOnly({ ...only, [i]: e.target.value })}>
            <option value="">Any {c.name.toLowerCase()}</option>
            {[...new Set(rows.map((r) => r[i]).filter(Boolean))].sort().map((v) => <option key={v}>{v}</option>)}
          </select>
        ))}
        <button type="button" aria-pressed={newest} onClick={() => setNewest(!newest)}>Newest first</button>
        <button type="button" disabled={!narrowed} onClick={() => { setText(''); setOnly({}) }}>Show all</button>
      </div>
      <div ref={box} onScroll={(e) => { const at = e.currentTarget; atEnd.current = at.scrollHeight - at.scrollTop - at.clientHeight < 8 }} className="logview-rows" data-lenis-prevent tabIndex={0} aria-label="Records">
        <table>
          <thead><tr>{columns.map((c) => <th key={c.name} scope="col">{c.name}</th>)}</tr></thead>
          <tbody>{shown.map((row, i) => (
            <tr key={i}>{row.map((cell, j) => (
              <td key={j}>{columns[j]?.machine && cell
                ? <button type="button" title={onMachine ? `Go to ${cell}` : `Only ${cell}`} onClick={() => onMachine ? onMachine(cell) : setOnly({ ...only, [j]: cell })}>{cell}</button>
                : cell}</td>
            ))}</tr>
          ))}</tbody>
        </table>
        {!shown.length && <p>{rows.length ? 'No records match. Press Show all to see every record.' : 'Nothing has been recorded yet. New records appear here as things happen.'}</p>}
      </div>
      <p className="logview-note" role="status">{shown.length} of {rows.length} records.{note ? ` ${note}` : ''}</p>
    </div>
  )
}
