import { MessageSquare, Music, PhoneCall, Settings, Ticket } from 'lucide-react'
import PhoneShell, { type PhoneApp } from './PhoneShell'
import { Words } from './Help'
import { keyName, keyOf, walkNames, roomKeys } from './feel'
import { usePrefs } from '../lib/prefs'
import { Inbox, useUnread, type Message } from './Inbox'
import { useEffect, useState, type ReactNode } from 'react'
import { SoundControls, ViewControls } from './SoundLevels'
import type { Levels } from './sound'

type App = 'job' | 'messages' | 'people' | 'sound' | 'settings'
export { Notice, type Message } from './Inbox'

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
  const { prefs } = usePrefs()
  const hints = prefs.placeHints === false ? [] : offered
  const [app, setApp] = useState<App>(from ? 'messages' : first)
  const unread = useUnread(messages)
  const [given, setGiven] = useState(0)
  const [checked, setChecked] = useState(false)
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      const key = keyOf(e)
      if (key === 'p') (answer ?? close)()
      else if (key === 'h') { setApp('job'); setGiven((n) => Math.min(hints.length, n + 1)) }
      else if (key === 'c') { setApp('job'); setChecked(true) }
    }
    return roomKeys(press)
  }, [close, answer, hints.length])

  const [up, setUp] = useState(false)
  useEffect(() => {
    const frame = requestAnimationFrame(() => setUp(true))
    return () => cancelAnimationFrame(frame)
  }, [])

  const task_ = (
    <>
      <h2 className="hud-title">{title}</h2>
      <p>{task}</p>
      <Words text={`${title} ${task} ${hints.slice(0, given).join(' ')}`} />
      {given > 0 && <ol aria-label="Hints" className="flex flex-col gap-2">{hints.slice(0, given).map((h, i) => <li key={h} className="phone-card phone-in"><strong className="text-accent">Hint {i + 1}.</strong> {h}</li>)}</ol>}
      {checked && check()}
      <div className="mt-auto flex gap-2 pt-2 [&>button]:flex-1">
        {given < hints.length && <button type="button" onClick={() => setGiven(given + 1)} className="phone-button">Hint {given + 1} of {hints.length} <kbd>{keyName('h')}</kbd></button>}
        <button type="button" onClick={() => setChecked(true)} className="phone-button phone-primary">Check my fix <kbd>{keyName('c')}</kbd></button>
      </div>
    </>
  )
  const apps: PhoneApp[] = [
    { id: 'job', name: 'Task', icon: Ticket, page: task_ },
    { id: 'messages', name: 'Messages', icon: MessageSquare, page: <Inbox messages={messages} from={from} shown={app === 'messages'} />, unread: unread.all > 0 },
    ...(people ? [{ id: 'people', name: 'Call', icon: PhoneCall, page: <><h2 className="hud-title">Call</h2>{people}</> }] : []),
    ...(sound ? [
      { id: 'sound', name: 'Music', icon: Music, page: <><h2 className="hud-title">Music and sound</h2><SoundControls change={sound} /></> },
      { id: 'settings', name: 'Settings', icon: Settings, page: <><h2 className="hud-title">Settings</h2><ViewControls /></> },
    ] : []),
  ]
  return (
    <>
      <div aria-hidden className="absolute inset-0 bg-black/45" onClick={close} />
      <PhoneShell up={up} className="phone-read" title="Work phone" apps={apps} app={app} setApp={(id) => setApp(id as App)} put={{ key: keyName('p'), away: close }} still={prefs.reduceMotion} />
    </>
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
