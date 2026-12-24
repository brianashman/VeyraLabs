import { Words } from './Help'
import { keyName, keyOf, walkNames } from './feel'
import { usePrefs } from '../lib/prefs'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { SoundControls, ViewControls } from './SoundLevels'
import type { Levels } from './sound'

/** One thing on the phone, oldest first: from somebody, or with `mine` the player's own words to them. */
export type Message = { from: string; text: string; mine?: boolean; note?: string; replies?: { text: string; pick: () => void }[] }

/** A new message: who and how it starts. It goes by itself, and opening it shows the conversation. */
export function Notice({ from, text, open }: { from: string; text: string; open: () => void }) {
  const [gone, setGone] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setGone(true), 8000)
    return () => clearTimeout(timer)
  }, [])
  return gone ? null : (
    <button type="button" role="status" onClick={open} className="max-w-80 cursor-pointer border-l-3 border-accent bg-surface/95 px-3 py-2 text-left text-sm">
      <strong className="block">{from}</strong><span className="line-clamp-1">{text}</span>
    </button>
  )
}

/** One conversation: everything said both ways. An answer to the player shows after a moment, as if typed. */
function Thread({ who, lines, back }: { who: string; lines: Message[]; back: () => void }) {
  const [shown, setShown] = useState(lines.length)
  useEffect(() => {
    if (shown >= lines.length) return
    const timer = setTimeout(() => setShown(shown + 1), lines[shown].mine ? 0 : 1200)
    return () => clearTimeout(timer)
  }, [shown, lines])
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [shown])
  return (
    <>
      <div className="flex items-center gap-2"><button type="button" onClick={back} className="link cursor-pointer">All messages</button><h2 className="font-semibold">{who}</h2></div>
      <ul aria-label={`Conversation with ${who}`} className="flex flex-col gap-2">{lines.slice(0, shown).map((m, i) => (
        <li key={i} className={m.mine ? 'ml-6 rounded-lg bg-accent/20 p-2' : 'mr-6 rounded-lg border border-line p-2'}>
          {m.note && <span className="block text-xs text-muted">{m.note}</span>}{m.mine && <span className="sr-only">You: </span>}{m.text}
          {m.replies?.map((r) => <button key={r.text} type="button" onClick={r.pick} className="mt-1 block w-full cursor-pointer border border-line px-2 py-1 text-left hover:text-accent">{r.text}</button>)}
        </li>
      ))}</ul>
      {shown < lines.length && <p className="text-muted">{who} is typing…</p>}
      <div ref={end} />
    </>
  )
}

/** How many of each person's messages have been read, kept while the page is open. */
function useRead(messages: Message[], open: string | undefined) {
  const [read, setRead] = useState<Record<string, number>>({})
  const count = (who: string) => messages.filter((m) => m.from === who && !m.mine).length
  const now = open ? count(open) : 0
  useEffect(() => { if (open) setRead((had) => had[open] === now ? had : { ...had, [open]: now }) }, [open, now])
  return (who: string) => Math.max(0, count(who) - (who === open ? now : read[who] ?? 0))
}
type App = 'job' | 'messages' | 'people' | 'sound'

/**
 * The job phone, the same in every place: what was asked, hints one at a time, a check of the work, what people send
 * while you work, and the sound where the room has it here. H asks for a hint, C checks, P or Escape puts it away.
 */
export function Phone({ title, task, hints: offered, messages, check, sound, close, people, first = 'job', answer, from }: {
  title: string; task: string; hints: string[]; messages: Message[]; check: () => ReactNode; sound?: (next: Levels) => void; close: () => void; people?: ReactNode; first?: App
  /** Set while somebody is ringing: P then answers instead of putting the phone away. */
  answer?: () => void
  /** The conversation to open at, from a notification or a ringing call. */
  from?: string
}) {
  const hints = usePrefs().prefs.placeHints === false ? [] : offered
  const [app, setApp] = useState<App>(from ? 'messages' : first)
  const [who, setWho] = useState(from)
  const unread = useRead(messages, app === 'messages' ? who : undefined)
  // Newest conversation first.
  const threads = [...new Set([...messages].reverse().map((m) => m.from))]
  const fresh = threads.reduce((sum, t) => sum + unread(t), 0)
  const [given, setGiven] = useState(0)
  const [checked, setChecked] = useState(false)
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.target instanceof HTMLInputElement) return
      const key = keyOf(e)
      if (key === 'p') (answer ?? close)()
      else if (key === 'h') { setApp('job'); setGiven((n) => Math.min(hints.length, n + 1)) }
      else if (key === 'c') { setApp('job'); setChecked(true) }
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [close, answer, hints.length])

  const tab = (id: App, name: string) => (
    <button type="button" aria-pressed={app === id} onClick={() => setApp(id)} className="grow cursor-pointer border-t-2 border-transparent py-2 text-sm text-muted aria-pressed:border-accent aria-pressed:text-ink">{name}</button>
  )
  return (
    <section aria-label="Work phone" className="absolute right-4 bottom-16 flex h-[min(34rem,calc(100%-5rem))] w-80 flex-col overflow-hidden rounded-[1.75rem] border-4 border-[#0b0f16] bg-surface shadow-2xl">
      <header className="flex items-center justify-between px-4 pt-3 pb-1 text-xs text-muted">
        <span>Work phone</span>
        <button type="button" onClick={close} className="link cursor-pointer">Put away <kbd>{keyName('p')}</kbd></button>
      </header>
      <div className="flex min-h-0 grow flex-col gap-3 overflow-y-auto px-4 py-2 text-sm">
        {app === 'job' && (
          <>
            <h2 className="font-serif text-lg font-semibold">{title}</h2>
            <p>{task}</p>
            <Words text={`${title} ${task} ${hints.slice(0, given).join(' ')}`} />
            {given > 0 && <ol aria-label="Hints" className="flex flex-col gap-2">{hints.slice(0, given).map((h, i) => <li key={h} className="border-l-2 border-accent pl-2"><strong>Hint {i + 1}.</strong> {h}</li>)}</ol>}
            {checked && check()}
            <div className="mt-auto flex gap-2 pt-2">
              {given < hints.length && <button type="button" onClick={() => setGiven(given + 1)} className="grow cursor-pointer border border-line px-2 py-1.5">Hint {given + 1} of {hints.length} <kbd>{keyName('h')}</kbd></button>}
              <button type="button" onClick={() => setChecked(true)} className="grow cursor-pointer bg-accent px-2 py-1.5 font-semibold text-[#0d121b]">Check my fix <kbd>{keyName('c')}</kbd></button>
            </div>
          </>
        )}
        {app === 'messages' && (who ? <Thread who={who} lines={messages.filter((m) => m.from === who)} back={() => setWho(undefined)} />
          : threads.length === 0 ? <p className="text-muted">No messages yet.</p>
            : <ul className="flex flex-col gap-2">{threads.map((t) => {
              const last = messages.findLast((m) => m.from === t)!
              return (
                <li key={t}><button type="button" onClick={() => setWho(t)} className="w-full cursor-pointer rounded-lg border border-line p-2 text-left">
                  <strong className="block">{t}{unread(t) > 0 && <span className="ml-2 rounded-full bg-accent px-1.5 text-xs text-[#0d121b]">{unread(t)} new</span>}</strong>
                  <span className="line-clamp-2 text-muted">{last.mine ? 'You: ' : ''}{last.text}</span>
                </button></li>
              )
            })}</ul>)}
        {app === 'people' && people}
        {app === 'sound' && sound && <><SoundControls change={sound} /><hr className="my-3 border-line" /><ViewControls /></>}
      </div>
      <nav aria-label="Phone apps" className="flex border-t border-line">{tab('job', 'Job')}{tab('messages', `Messages${fresh ? ` (${fresh})` : ''}`)}{people && tab('people', 'Call')}{sound && tab('sound', 'Settings')}</nav>
    </section>
  )
}

const keys = (): [string, string][] => [[walkNames(), 'Walk'], ['Mouse', 'Look (click first)'], [keyName('e'), 'Read, use or talk to what you look at'], ['1 to 4', 'Say something, while talking'], [keyName('p'), 'Work phone'], [keyName('h'), 'A hint, on the phone'], [keyName('c'), 'Check your fix, on the phone'], ['Tab', 'Notebook'], [keyName('m'), 'Music on or off'], ['?', 'These keys'], ['Esc', 'Put down what you hold, free the mouse']]

export function KeyHelp({ close }: { close: () => void }) {
  return (
    <section aria-label="Keys" className="absolute top-1/2 left-1/2 w-[min(26rem,92%)] -translate-x-1/2 -translate-y-1/2 border border-line bg-surface p-5">
      <h2 className="mb-3 font-serif text-xl font-semibold">Keys</h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">{keys().map(([key, does]) => <div key={key} className="contents"><dt><kbd>{key}</kbd></dt><dd>{does}</dd></div>)}</dl>
      <button type="button" onClick={close} className="link mt-4 cursor-pointer text-sm">Close</button>
    </section>
  )
}
