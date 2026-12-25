/**
 * A notebook on the computer. Notes are kept in this browser, one set for each computer. A copy of what another window
 * shows can be put in a note, with the time, as evidence of what was seen.
 */
import { useEffect, useState } from 'react'
import { useDesk, type MenuItem } from '../kit'
import './apps.css'

type Note = { id: number; text: string }

function load(key: string): Note[] {
  try {
    const kept = JSON.parse(localStorage.getItem(key) ?? '') as Note[]
    if (Array.isArray(kept) && kept.length) return kept
  } catch { /* nothing kept yet */ }
  return [{ id: 1, text: '' }]
}

const titleOf = (note: Note) => note.text.trim().split('\n')[0].slice(0, 40) || 'New note'

/** The words a window is showing. A terminal gives its screen; anything else leaves out its bars and lists of places. */
function shownBy(window: Element) {
  const screens = [...window.querySelectorAll<HTMLElement>('.xterm-rows')].filter((s) => s.offsetParent)
  const body = window.querySelector<HTMLElement>('.os-body')
  body?.classList.add('ax-copying')
  const text = screens.length ? screens.map((s) => s.innerText).join('\n\n') : body?.innerText ?? ''
  body?.classList.remove('ax-copying')
  return text.replace(/\u00a0/g, ' ').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim()
}

export function Notes({ desk }: { desk: string }) {
  const key = `veyralabs.desk.notes.${desk}`
  const [notes, setNotes] = useState(() => load(key))
  const [chosen, setChosen] = useState(notes[0].id)
  const { menu } = useDesk()
  useEffect(() => { localStorage.setItem(key, JSON.stringify(notes)) }, [key, notes])
  const note = notes.find((n) => n.id === chosen) ?? notes[0]
  const write = (text: string) => setNotes((all) => all.map((n) => n.id === note.id ? { ...n, text } : n))
  const add = () => {
    const id = Math.max(...notes.map((n) => n.id)) + 1
    setNotes([...notes, { id, text: '' }])
    setChosen(id)
  }
  const remove = () => {
    const rest = notes.filter((n) => n.id !== note.id)
    const left = rest.length ? rest : [{ id: note.id + 1, text: '' }]
    setNotes(left)
    setChosen(left[0].id)
  }
  const keep = (window: Element) => {
    const title = window.getAttribute('aria-label')
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    write(`${note.text.trimEnd()}${note.text.trim() ? '\n\n' : ''}--- ${title}, ${time} ---\n${shownBy(window) || 'Nothing to copy.'}\n`)
  }

  return (
    <div className="ax-app ax-notes">
      <div className="os-toolbar">
        <button type="button" className="os-btn" onClick={add}>New note</button>
        <button type="button" className="os-btn" onClick={(e) => {
          const others = [...e.currentTarget.closest('.os')!.querySelectorAll('[data-window]')].filter((w) => w.getAttribute('data-window') !== 'notes')
          const items: MenuItem[] = others.map((w) => ({ label: w.getAttribute('aria-label')!, run: () => keep(w) }))
          menu(e, items.length ? items : [{ label: 'Open another window first', run: () => {}, off: true }])
        }}>Copy from a window</button>
        <button type="button" className="os-btn ax-end" onClick={remove}>Delete note</button>
      </div>
      <div className="os-split">
        <ul className="os-places" aria-label="Notes">
          {notes.map((n) => <li key={n.id}><button type="button" aria-current={n.id === note.id} onClick={() => setChosen(n.id)}>{titleOf(n)}</button></li>)}
        </ul>
        <textarea aria-label="Note" data-own-keys value={note.text} placeholder="What did you see? What will you try?" onChange={(e) => write(e.target.value)} />
      </div>
      <p className="os-status">Saved as you type.</p>
    </div>
  )
}
