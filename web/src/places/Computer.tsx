/** The one window for using a computer, switch or console in a place: what it printed, and a line to type. */
import { useEffect, useRef, useState, type FormEvent } from 'react'
import './computer.css'

export default function Computer({ prompt, lines, send, side }: { prompt: string; lines: string[]; send: (line: string) => void; side?: string }) {
  const [typed, setTyped] = useState('')
  const [sent, setSent] = useState<string[]>([])
  const back = useRef(0)
  const end = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  // After the screen it sits on has taken the focus for itself.
  useEffect(() => { const next = requestAnimationFrame(() => input.current?.focus()); return () => cancelAnimationFrame(next) }, [])
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [lines])
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (typed.trim()) setSent((had) => [...had, typed])
    send(typed)
    setTyped('')
    back.current = 0
  }
  return (
    <div className="desk-term flex h-[min(30rem,60vh)] gap-3 bg-[#0c1210] p-3 text-[#cfe0d3]">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="min-h-0 flex-1 overflow-auto font-mono text-sm whitespace-pre-wrap" role="log">{lines.map((line, i) => <div key={i}>{line}</div>)}<div ref={end} /></div>
        <form className="flex items-center gap-2 font-mono text-sm" onSubmit={submit}>
          <span>{prompt}</span>
          <input ref={input} aria-label="Command" value={typed} spellCheck={false} autoComplete="off" onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
              e.preventDefault()
              back.current = Math.max(0, Math.min(sent.length, back.current + (e.key === 'ArrowUp' ? 1 : -1)))
              setTyped(back.current ? sent[sent.length - back.current] : '')
            }}
            className="min-w-0 flex-1 border border-[#33443d] bg-transparent px-2 py-1" />
        </form>
      </div>
      {side && <aside className="hidden w-64 shrink-0 overflow-auto border-l border-[#33443d] pl-3 font-mono text-xs whitespace-pre text-[#8fa398] md:block">{side}</aside>}
    </div>
  )
}
