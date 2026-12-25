/** Cards that come up over the desktop when somebody writes or something on the server changes. */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Message } from '../../places/Inbox'
import { Icon, useDesk, type IconName } from '../../screens/os/kit'

/** A thing on the server that is either wrong or not. `app` is where to look. */
export type Watched = { id: string; title: string; icon: IconName; app: string; wrong?: string; right: string }
type Card = { key: number; title: string; text: string; icon: IconName; app: string }

/** Whether what somebody wrote is in front of the player already: the Messages window, on top, at their words or the list. */
function onScreen(from: string) {
  const box = document.querySelector('[data-window="messages"]')
  if (!box?.checkVisibility()) return false
  const { x, y, width, height } = box.getBoundingClientRect()
  return box.contains(document.elementFromPoint(x + width / 2, y + height / 2)) && !!box.querySelector(`[aria-label="Conversation with ${from}"], .phone-card`)
}

/** A card that goes by itself, but stays while the pointer is on it or it has the keyboard. */
function Passing({ gone, children }: { gone: () => void; children: ReactNode }) {
  const [over, setOver] = useState(false)
  const [inside, setInside] = useState(false)
  const leave = useRef(gone)
  useEffect(() => { leave.current = gone })
  useEffect(() => {
    if (over || inside) return
    const timer = setTimeout(() => leave.current(), 8000)
    return () => clearTimeout(timer)
  }, [over, inside])
  return (
    <div className="os-notice" onPointerEnter={() => setOver(true)} onPointerLeave={() => setOver(false)}
      onFocus={() => setInside(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setInside(false) }}>
      {children}
    </div>
  )
}

export function Notices({ messages, watched }: { messages: Message[]; watched: Watched[] }) {
  const { open } = useDesk()
  const [cards, setCards] = useState<Card[]>([])
  const next = useRef(0)
  const incoming = messages.filter((m) => !m.mine)
  // What was already there when the computer was sat down at is not news.
  const had = useRef({ messages: incoming.length, wrong: new Map(watched.map((w) => [w.id, w.wrong])) })
  const drop = (key: number) => setCards((all) => all.filter((c) => c.key !== key))
  useEffect(() => {
    const fresh: Omit<Card, 'key'>[] = incoming.slice(had.current.messages).filter((m) => !onScreen(m.from)).map((m) => ({ title: m.from, text: m.text, icon: 'mail', app: 'messages' }))
    had.current.messages = incoming.length
    for (const w of watched) {
      if (had.current.wrong.get(w.id) === w.wrong) continue
      had.current.wrong.set(w.id, w.wrong)
      fresh.push({ title: w.title, text: w.wrong ?? w.right, icon: w.icon, app: w.app })
    }
    for (const card of fresh) {
      const key = ++next.current
      setCards((all) => [...all.slice(-2), { ...card, key }])
    }
  })
  return (
    <div className="os-notices" role="status">
      {cards.map((c) => (
        <Passing key={c.key} gone={() => drop(c.key)}>
          <button type="button" onClick={() => { drop(c.key); open(c.app) }}><Icon name={c.icon} /><b>{c.title}</b><span>{c.text}</span></button>
          <button type="button" aria-label={`Dismiss: ${c.title}`} onClick={() => drop(c.key)}><Icon name="close" /></button>
        </Passing>
      ))}
    </div>
  )
}
