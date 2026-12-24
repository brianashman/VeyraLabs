import { Words } from './Help'
import { keyName, keyOf, walkNames } from './feel'
import { usePrefs } from '../lib/prefs'
import { useEffect, useState, type ReactNode } from 'react'
import { SoundControls, ViewControls } from './SoundLevels'
import type { Levels } from './sound'

export type Message = { from: string; text: string; replies?: { text: string; pick: () => void }[] }
type App = 'job' | 'messages' | 'people' | 'sound'

/**
 * The job phone, the same in every place: what was asked, hints one at a time, a check of the work, what people send
 * while you work, and the sound where the room has it here. H asks for a hint, C checks, P or Escape puts it away.
 */
export function Phone({ title, task, hints: offered, messages, check, sound, close, people, first = 'job', answer }: {
  title: string; task: string; hints: string[]; messages: Message[]; check: () => ReactNode; sound?: (next: Levels) => void; close: () => void; people?: ReactNode; first?: App
  /** Set while somebody is ringing: P then answers instead of putting the phone away. */
  answer?: () => void
}) {
  const hints = usePrefs().prefs.placeHints === false ? [] : offered
  const [app, setApp] = useState<App>(first)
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
        {app === 'messages' && (messages.length === 0
          ? <p className="text-muted">No messages yet.</p>
          : <ul className="flex flex-col gap-2">{messages.map((m, i) => (
            <li key={i} className="rounded-lg border border-line p-2">
              <strong className="block text-xs text-muted">{m.from}</strong>{m.text}
              {m.replies?.map((r) => <button key={r.text} type="button" onClick={r.pick} className="mt-1 block w-full cursor-pointer border border-line px-2 py-1 text-left hover:text-accent">{r.text}</button>)}
            </li>
          ))}</ul>)}
        {app === 'people' && people}
        {app === 'sound' && sound && <><SoundControls change={sound} /><hr className="my-3 border-line" /><ViewControls /></>}
      </div>
      <nav aria-label="Phone apps" className="flex border-t border-line">{tab('job', 'Job')}{tab('messages', `Messages${messages.length ? ` (${messages.length})` : ''}`)}{people && tab('people', 'Call')}{sound && tab('sound', 'Settings')}</nav>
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
