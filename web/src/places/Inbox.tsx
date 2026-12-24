/** The messages of a job, the same conversations whether they are read on the phone or on the computer. */
import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react'

const PartnerChat = lazy(() => import('../components/partner/PartnerChat'))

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
    <button type="button" role="status" onClick={open} className="night-hud appear absolute right-4 bottom-4 z-10 max-w-80 cursor-pointer border-l-3 border-accent bg-surface/95 px-3 py-2 text-left text-sm">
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

// How many of each person's messages have been read, kept while the tab is open and shared by every screen.
const KEY = 'veyralabs.places.read'
let read: Record<string, number> = (() => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? '{}') as Record<string, number> } catch { return {} } })()
const watching = new Set<() => void>()
const watch = (tell: () => void) => { watching.add(tell); return () => { watching.delete(tell) } }
const mark = (who: string, count: number) => {
  if (read[who] === count) return
  read = { ...read, [who]: count }
  sessionStorage.setItem(KEY, JSON.stringify(read))
  for (const tell of watching) tell()
}

/** How many messages from one person, or from everybody, have not been read. */
export function useUnread(messages: Message[]) {
  const seen = useSyncExternalStore(watch, () => read)
  const count = (who: string) => messages.filter((m) => m.from === who && !m.mine).length
  const of = (who: string) => Math.max(0, count(who) - (seen[who] ?? 0))
  return { of, all: [...new Set(messages.map((m) => m.from))].reduce((sum, who) => sum + of(who), 0) }
}

const PARTNER = 'Lab partner'

/**
 * The list of conversations, newest first, and the one that is open. The lab partner is always there to ask, marked as
 * the AI helper so that nobody takes it for a person in the story.
 */
export function Inbox({ messages, from, shown = true }: { messages: Message[]; from?: string; shown?: boolean }) {
  const [who, setWho] = useState(from)
  useEffect(() => { if (from) setWho(from) }, [from])
  const unread = useUnread(messages)
  const count = messages.filter((m) => m.from === who && !m.mine).length
  useEffect(() => { if (shown && who && who !== PARTNER) mark(who, count) }, [shown, who, count])
  if (who === PARTNER) return (
    <div data-own-keys className="flex min-h-0 grow flex-col gap-2">
      <div className="flex items-center gap-2"><button type="button" onClick={() => setWho(undefined)} className="link cursor-pointer">All messages</button><h2 className="font-semibold">{PARTNER} <span className="text-xs text-muted">AI helper</span></h2></div>
      <div className="flex min-h-0 grow flex-col">
        <Suspense fallback={<p className="text-muted">Loading…</p>}>
          <PartnerChat attemptId={null} lessonId={null} page="main" open explain={null} picked="" onExplained={() => {}} onExplainPicked={() => {}} />
        </Suspense>
      </div>
    </div>
  )
  if (who) return <Thread who={who} lines={messages.filter((m) => m.from === who)} back={() => setWho(undefined)} />
  // Newest conversation first.
  const threads = [...new Set([...messages].reverse().map((m) => m.from))]
  return (
    <>
      <h2 className="hud-title">Messages</h2>
      <ul className="flex flex-col gap-2">{threads.map((t) => {
        const last = messages.findLast((m) => m.from === t)!
        return (
          <li key={t}><button type="button" onClick={() => setWho(t)} className="phone-card w-full cursor-pointer text-left">
            <strong className="block">{t}{unread.of(t) > 0 && <span className="ml-2 rounded-full bg-accent px-1.5 text-xs text-on-accent">{unread.of(t)} new</span>}</strong>
            <span className="line-clamp-2 text-muted">{last.mine ? 'You: ' : ''}{last.text}</span>
          </button></li>
        )
      })}
        <li><button type="button" onClick={() => setWho(PARTNER)} className="phone-card w-full cursor-pointer text-left">
          <strong className="block">{PARTNER} <span className="text-xs text-muted">AI helper, not one of the people here</span></strong>
          <span className="text-muted">Ask about the job.</span>
        </button></li>
      </ul>
      {threads.length === 0 && <p className="text-muted">No messages from anyone yet.</p>}
    </>
  )
}
