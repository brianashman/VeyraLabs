/** How a job ends, the same in every place: the room first, then a few plain lines, and the report if it is wanted. */
import Techniques from '../components/Techniques'
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import '../night/hud.css'

/** The same green as the rest of the app, over the rooms' own lamp colour. */
const green = { '--accent': '#86c5a0', '--on-accent': '#0f1b14' } as CSSProperties

export type Fact = { at: number; to?: number; stamp?: string; text: string; tone?: 'you' | 'sign' | 'harm' }
export type Result = { ok: boolean; name: string; detail: string }

const when = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

/**
 * Waits while the room plays it out, then darkens. Any key or a click skips the wait.
 */
export function Ending({ wait, bad, stamp, title, sentence, points, actions }: {
  wait: number; bad: boolean; stamp: string; title: string; sentence: string; points: Result[]; actions: ReactNode
}) {
  const [here, setHere] = useState(wait <= 0)
  useEffect(() => {
    if (here) return
    const timer = setTimeout(() => setHere(true), wait)
    const skip = () => setHere(true)
    window.addEventListener('keydown', skip)
    window.addEventListener('pointerdown', skip)
    return () => { clearTimeout(timer); window.removeEventListener('keydown', skip); window.removeEventListener('pointerdown', skip) }
  }, [here, wait])
  if (!here) return <p role="status" className="night-hud absolute bottom-6 left-1/2 -translate-x-1/2 text-sm text-muted">Press any key to skip</p>
  return (
    <section style={green} aria-label="How it ended" className="night-hud appear absolute inset-0 z-30 flex flex-col justify-center gap-4 overflow-y-auto bg-linear-to-r from-[#070b12] from-55% to-[#070b12]/75 px-[7%] py-8" data-lenis-prevent>
      <p className={bad ? 'font-semibold text-bad' : 'font-semibold text-good'}>{stamp}</p>
      <h2 className="font-serif text-4xl font-semibold sm:text-5xl">{title}</h2>
      <p className="max-w-2xl text-lg">{sentence}</p>
      <ul className="flex flex-col gap-1">{points.map((p) => <li key={p.name} className="flex gap-2"><span aria-hidden className={p.ok ? 'text-good' : 'text-bad'}>●</span><span className="sr-only">{p.ok ? 'Held: ' : 'Lost: '}</span>{p.detail}</li>)}</ul>
      <div className="flex flex-wrap gap-2 pt-3">{actions}</div>
    </section>
  )
}

/** The report, as a window on the player's computer. */
export function ShiftReport({ title, job, results, summary, timeline, stopped, commands, commandsTitle = 'What you typed', said = [], techniques = [], ai, actions, close }: {
  title: string; job: string; results: Result[]; summary: string[]; timeline: Fact[]; stopped: string[]; commands: string[]; commandsTitle?: string; said?: string[]; techniques?: string[]; ai?: ReactNode; actions: ReactNode; close: () => void
}) {
  const part = (name: string, body: ReactNode, open = false) => (
    <details open={open} className="border-t border-line py-2">
      <summary className="cursor-pointer font-serif text-lg font-semibold">{name}</summary>
      <div className="pt-2">{body}</div>
    </details>
  )
  return (
    <div style={green} className="night-hud absolute inset-0 z-40 flex justify-center overflow-y-auto bg-[#101722]/95 p-4 sm:p-8" data-lenis-prevent>
      <section aria-label="Shift report" className="h-max w-full max-w-4xl rounded-lg border border-line bg-surface shadow-2xl">
        <header className="flex items-center justify-between rounded-t-lg bg-sunk px-4 py-2 text-sm font-semibold">
          <span>Shift report</span><button type="button" onClick={close} aria-label="Close the report" className="cursor-pointer px-2">✕</button>
        </header>
        <div className="flex flex-col gap-3 p-5 sm:p-7">
          <h2 className="font-serif text-2xl font-semibold">{title}</h2>
          <p className="text-muted">{job} · {results.filter((r) => r.ok).length} of {results.length} goals held</p>
          <div className="flex max-w-2xl flex-col gap-1.5">{summary.map((s) => <p key={s}>{s}</p>)}</div>
          {ai}
          {timeline.length > 0 && part('Timeline', <ol aria-label="Timeline" className="flex flex-col gap-1.5 border-l-2 border-line pl-4">{timeline.map((f, i) => (
            <li key={i} className={f.tone === 'harm' ? 'text-bad' : f.tone === 'sign' ? 'text-warn' : ''}><span className="mr-2 font-mono text-muted">{f.stamp ?? when(f.at)}{f.to !== undefined && ` to ${when(f.to)}`}</span>{f.tone === 'you' ? <b>{f.text.startsWith('You ') ? f.text : `You: ${f.text}`}</b> : f.text}</li>
          ))}</ol>, true)}
          {part('What held and what did not', <ul className="flex flex-col gap-1">{results.map((r) => <li key={r.name}><span aria-hidden className={r.ok ? 'text-good' : 'text-bad'}>{r.ok ? '✓' : '✕'} </span><span className="sr-only">{r.ok ? 'Held: ' : 'Lost: '}</span><b>{r.name}.</b> <span className="text-muted">{r.detail}</span></li>)}</ul>, !timeline.length)}
          {said.length > 0 && part('What people said', <ul className="flex flex-col gap-1">{said.map((s) => <li key={s}>{s}</li>)}</ul>)}
          {stopped.length > 0 && part('What would have stopped it', <ul className="list-disc pl-5">{stopped.map((s) => <li key={s}>{s}</li>)}</ul>)}
          {techniques.length > 0 && part('The attack in MITRE ATT&CK', <p><Techniques ids={techniques} /></p>)}
          {commands.length > 0 && part(commandsTitle, <ul className="font-mono text-sm">{commands.map((c, i) => <li key={i}>{c}</li>)}</ul>)}
          <div className="flex flex-wrap gap-2 pt-3">{actions}</div>
        </div>
      </section>
    </div>
  )
}
