/**
 * The one window for using a computer, switch or console in a place: what it printed, and a line to type. It works as
 * the app's terminals do where it can: history, Tab completion, find, copy and paste. `man` explains any command.
 */
import { useContext, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { bookFor, books, closest, complete, elsewhere, known } from '../screens/manuals'
import { TextScale } from '../screens/scale'
import { Hint } from '../components/disclosure'
import '../screens/desktop.css'

type Note = { after: number; lines: string[] }

export default function Computer({ prompt, lines, send, side, book: named, secret }:
  { prompt: string; lines: string[]; send: (line: string) => void; side?: string; book?: string
    /** The next line is a password: it is not shown, kept or checked against the manual. */
    secret?: boolean }) {
  const name = named ?? bookFor(prompt)
  const book = books[name] ?? []
  // A switch takes words cut short; the other consoles want them whole.
  const short = name === 'switch'
  const scale = useContext(TextScale)
  const historyKey = `veyralabs.console.${name}`
  const [typed, setTyped] = useState('')
  const [sent, setSent] = useState<string[]>(() => JSON.parse(sessionStorage.getItem(historyKey) ?? '[]') as string[])
  const [notes, setNotes] = useState<Note[]>([])
  const [from, setFrom] = useState(0)
  const [hint, setHint] = useState('')
  const [finding, setFinding] = useState(false)
  const [find, setFind] = useState('')
  const [queue, setQueue] = useState<string[]>([])
  const back = useRef(0)
  const end = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  // After the screen it sits on has taken the focus for itself.
  useEffect(() => { const next = requestAnimationFrame(() => input.current?.focus()); return () => cancelAnimationFrame(next) }, [])
  // Only the log scrolls: scrollIntoView would move the whole page along when the window is near an edge.
  useEffect(() => { const log = end.current?.parentElement; if (log) log.scrollTop = log.scrollHeight }, [lines, notes])

  const all = [...lines.map((text, at) => ({ text, at, local: false })), ...notes.flatMap((n) => n.lines.map((text) => ({ text, at: n.after - 0.5, local: true })))]
    .sort((a, b) => a.at - b.at).filter((l) => l.at >= from - 0.5)
  const shown = find ? all.filter((l) => l.text.toLowerCase().includes(find.toLowerCase())) : all

  const say = (line: string, out: string[]) => setNotes((had) => [...had.slice(-100), { after: lines.length, lines: [`${prompt} ${line}`, ...out] }])

  const look = name === 'server' || name === 'domain' || name === 'clinic' ? 'term-windows' : name === 'switch' || name === 'small-switch' ? 'term-switch' : 'term-appliance'

  const manual = (topic: string) => {
    if (!topic) return ['Commands here. Type man and a command for more.', ...book.map((c) => `  ${c.use}`), '  man <command>   history   clear']
    const found = book.filter((c) => c.use.toLowerCase().startsWith(topic.toLowerCase()) || c.use.toLowerCase().split(' ')[0] === topic.toLowerCase())
    if (!found.length) return [`No manual entry for ${topic}.`]
    return found.flatMap((c) => [c.use, `    ${c.does}`, ...(c.example ? [`    Example: ${c.example}`] : [])])
  }

  /** One line, as entered. What the machine itself does not handle is answered here. */
  const enter = (line: string) => {
    const said = line.trim(), [first = '', ...rest] = said.split(/\s+/)
    setHint('')
    if (secret) return send(line)
    if (said) {
      const next = [...sent.filter((s) => s !== said), said].slice(-200)
      setSent(next)
      sessionStorage.setItem(historyKey, JSON.stringify(next))
    }
    const word = first.toLowerCase()
    if (word === 'clear' || word === 'cls' || word === 'clear-host') { setFrom(lines.length + 0.5); setNotes([]); return }
    // PowerShell's own way of asking is answered from the same pages.
    if (word === 'man' || (name === 'clinic' && (word === 'help' || word === 'get-help'))) return say(said, manual(rest.join(' ')))
    if (word === 'history') return say(said, sent.map((s, i) => `${String(i + 1).padStart(4)}  ${s}`))
    if (said && !known(book, said, short)) {
      const near = closest(book, said)
      // PowerShell knows ls and ps as other names for dir and Get-Process.
      if (elsewhere.includes(word) && !(look === 'term-windows' && (word === 'ls' || word === 'ps')) && !book.some((c) => c.use.toLowerCase().split(' ')[0] === word)) {
        return say(said, [`${first} is not simulated on this console. Type man for what is.`])
      }
      // The machine still answers for itself; this only points the way.
      // PowerShell takes quotes, pipes and more switches than the pages list: a known command name needs no hint.
      const named = look === 'term-windows' && book.some((c) => c.use.toLowerCase().split(' ')[0] === word)
      if (near && !named) setHint(`Did you mean ${near.use}? Type man ${near.use.replace(/ <.*$/, '')} to read about it.`)
    }
    send(line)
  }

  // Pasted lines run one at a time, each after the one before has printed.
  useEffect(() => {
    if (!queue.length) return
    const next = setTimeout(() => { setQueue(queue.slice(1)); enter(queue[0]) }, 60)
    return () => clearTimeout(next)
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    enter(typed)
    setTyped('')
    back.current = 0
  }

  const tab = () => {
    const found = complete(book, typed, lines, short)
    const stem = typed.replace(/\S*$/, '')
    if (!found.length) return setHint('Nothing to complete here.')
    if (found.length === 1) { setTyped(`${stem}${found[0]} `); return setHint('') }
    const same = found.reduce((a, b) => { let i = 0; while (i < a.length && a[i]?.toLowerCase() === b[i]?.toLowerCase()) i++; return a.slice(0, i) })
    if (same.length > typed.length - stem.length) setTyped(stem + same)
    setHint(found.join('   '))
  }

  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    const ctrl = e.ctrlKey || e.metaKey, letter = e.key.toLowerCase()
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      back.current = Math.max(0, Math.min(sent.length, back.current + (e.key === 'ArrowUp' ? 1 : -1)))
      setTyped(back.current ? sent[sent.length - back.current] : '')
    } else if (e.key === 'Tab' && !e.shiftKey && typed.trim()) {
      // With nothing typed, Tab moves on as it does everywhere else.
      e.preventDefault()
      tab()
    } else if (ctrl && letter === 'l') {
      e.preventDefault()
      setFrom(lines.length + 0.5)
      setNotes([])
    } else if (ctrl && letter === 'c' && e.currentTarget.selectionStart === e.currentTarget.selectionEnd && !String(getSelection())) {
      e.preventDefault()
      if (typed) say(`${typed}^C`, [])
      setTyped('')
      setQueue([])
    } else if (ctrl && e.shiftKey && letter === 'f') {
      e.preventDefault()
      setFinding(true)
    }
  }

  return (
    <div className={`desk-term term ${look}`} style={{ fontSize: `${0.875 * scale}rem` }}>
      <div className="term-main">
        <div className="term-tools">
          <span />
          {finding && (
            <input autoFocus aria-label="Find in the console" placeholder="Find" value={find} onChange={(e) => setFind(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setFinding(false); setFind(''); input.current?.focus() } }} />
          )}
          {finding && <span role="status">{find ? `${shown.length} lines` : ''}</span>}
          <Hint about="the list of keys">Tab completes a command, ↑ brings back the last one, man explains one, and Ctrl+L clears the screen.</Hint>
          <button type="button" aria-pressed={finding} onClick={() => { setFinding(!finding); setFind('') }}>Find</button>
          <button type="button" onClick={() => void navigator.clipboard.writeText(shown.map((l) => l.text).join('\n'))}>Copy all</button>
        </div>
        <div className="term-log" role="log" data-lenis-prevent onMouseUp={() => { if (!String(getSelection())) input.current?.focus() }}>
          {shown.map((l, i) => <div key={i} className={l.text.startsWith(`${prompt} `) || /^PS [A-Z]:\\[^>]*> /.test(l.text) ? 'term-said' : /^%|not recogni[sz]ed|not simulated|^Cannot|not found|^[\w-]+ : /.test(l.text) ? 'term-bad' : undefined}>{l.text || ' '}</div>)}
          <div ref={end} />
        </div>
        <p className="term-hint" role="status">{hint}</p>
        <form className="term-line" onSubmit={submit}>
          <span>{prompt}</span>
          <input ref={input} aria-label={secret ? 'Password' : 'Command'} type={secret ? 'password' : 'text'} value={typed} spellCheck={false} autoComplete="off" autoCapitalize="off"
            onChange={(e) => { setTyped(e.target.value); setHint('') }} onKeyDown={key}
            onPaste={(e) => {
              const text = e.clipboardData.getData('text')
              if (!/\n/.test(text.trim())) return
              e.preventDefault()
              setQueue((had) => [...had, ...text.trim().split(/\r?\n/)])
            }} />
        </form>
      </div>
      {side && <aside className="term-side">{side}</aside>}
    </div>
  )
}
