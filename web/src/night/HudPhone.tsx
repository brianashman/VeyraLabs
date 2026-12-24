import { Check, MessageSquare, Music, Server as ServerIcon, SkipForward, Smartphone, Ticket, TriangleAlert, Volume1, Volume2, Map as MapIcon, Settings } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '../components/ui'
import { tracks } from './playlist'
import type { SoundChoice } from './sound'
import HudReading from './HudReading'
import type { Server } from './useServer'
import { useTicket } from './useTicket'
import PhoneShell from '../places/PhoneShell'
import { keyName, keyOf } from '../places/feel'

const apps = [
  { id: 'ticket', name: 'Ticket', icon: Ticket },
  { id: 'servers', name: 'Servers', icon: ServerIcon },
  { id: 'map', name: 'Map', icon: MapIcon },
  { id: 'music', name: 'Music', icon: Music },
  { id: 'messages', name: 'Messages', icon: MessageSquare },
  { id: 'settings', name: 'Settings', icon: Settings },
] as const

export type Sounds = { choice: SoundChoice; choose: (next: SoundChoice) => void; track: number; skip: () => void; progress: () => number }

const capital = (text: string) => text[0].toUpperCase() + text.slice(1)

/**
 * The work phone: the one thing to remember is Tab. While it is up the mouse is free, and H, C, 1 to 5, N and the
 * volume keys work; while walking only Tab and M are heard here, so a stray key does nothing.
 */
export default function HudPhone({ up, setUp, locked, still, servers, current, onPick, sounds, map, settings }: {
  up: boolean; setUp: (up: boolean) => void; locked: boolean; still: boolean; servers: Server[]; current: Server
  onPick: (name: string) => void; sounds: Sounds; map: ReactNode; settings: ReactNode
}) {
  const [app, setApp] = useState(0)
  const body = useRef<HTMLElement>(null)
  const { note, hints, left, check, hint } = useTicket(current)
  const { choice, choose, track, skip, progress } = sounds
  const on = choice.music
  const level = (n: number) => choose({ ...choice, musicVolume: Math.round(Math.min(1, Math.max(0, n)) * 100) / 100 })
  const messages = servers.filter((s) => s.ticket)

  // A message not yet looked at makes the little phone pulse.
  const [read, setRead] = useState('')
  const all = messages.map((s) => s.ticket).join('\n')
  const unread = messages.some((s) => !read.split('\n').includes(s.ticket))
  useEffect(() => { if (up && apps[app].id === 'messages') setRead(all) }, [up, app, all])

  // How far the track has got, while it can be seen.
  const [done, setDone] = useState(0)
  const clock = useRef(progress)
  clock.current = progress
  const listening = up && apps[app].id === 'music' && on
  useEffect(() => {
    if (!listening) return
    const read = () => setDone(clock.current())
    read()
    const every = setInterval(read, 500)
    return () => clearInterval(every)
  }, [listening, track])
  // The line about the arrow keys is only needed until they have been used.
  const [learned, setLearned] = useState(() => localStorage.getItem('veyralabs.night.phone') === 'used')

  // M while walking says what it did, for a moment.
  const [said, setSaid] = useState('')
  useEffect(() => {
    if (!said) return
    const away = setTimeout(() => setSaid(''), 4000)
    return () => clearTimeout(away)
  }, [said])

  const phoneBody = () => body.current?.querySelector<HTMLElement>('[data-phone-body]')
  const latest = useRef<(e: KeyboardEvent) => void>(undefined)
  latest.current = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
    if (e.target instanceof Element && e.target.closest('input:not([type=range], [type=checkbox]), textarea, select, [contenteditable=true], .xterm')) return
    const key = e.key.toLowerCase()
    const walking = !!document.pointerLockElement || !!(e.target instanceof Element && e.target.closest('[aria-label^="The office at night, on foot"]'))
    if (keyOf(e) === 'p' && (up || walking)) { e.preventDefault(); return setUp(!up) }
    // Asked of the page, not of the last render: M can follow the click that took the mouse at once.
    if (key === 'm' && (up || locked || document.pointerLockElement)) {
      choose({ ...choice, music: !on })
      return setSaid(on ? 'Music off' : 'Music on')
    }
    if (!up) return
    if (key.startsWith('arrow')) { localStorage.setItem('veyralabs.night.phone', 'used'); setLearned(true) }
    const step = key === ',' ? -0.1 : key === '.' ? 0.1 : 0
    if (key === 'escape') setUp(false)
    else if (key === 'h') { setApp(0); void hint() }
    else if (key === 'c') { setApp(0); void check() }
    else if (servers[Number(key) - 1]) onPick(servers[Number(key) - 1].name)
    else if (key === 'n' && on) skip()
    else if (step && on) level(choice.musicVolume + step)
    else if ((key === 'arrowleft' || key === 'arrowright') && !(e.target instanceof HTMLInputElement)) {
      e.preventDefault()
      setApp((app + (key === 'arrowleft' ? apps.length - 1 : 1)) % apps.length)
      phoneBody()?.focus()
    } else if (key === 'arrowup' || key === 'arrowdown') {
      e.preventDefault()
      const found = [...phoneBody()!.querySelectorAll<HTMLElement>('[data-page][aria-hidden=false] button, [data-page][aria-hidden=false] input')]
      const at = found.indexOf(document.activeElement as HTMLElement)
      found[(at + (key === 'arrowdown' ? 1 : found.length - (at < 0 ? 0 : 1))) % found.length]?.focus()
    }
  }
  useEffect(() => {
    const down = (e: KeyboardEvent) => latest.current!(e)
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [])

  const mark = (s: Server) => s.healthy
    ? <Check size={14} strokeWidth={3} aria-hidden className="shrink-0 text-good" />
    : <TriangleAlert size={14} aria-hidden className="shrink-0 text-warn" />
  const { name, attempt, healthy, real } = current

  const pages: Record<(typeof apps)[number]['id'], ReactNode> = {
    ticket: (
      <>
        <p className="hud-small flex items-center gap-2 text-muted">{mark(current)} <span className="font-mono font-semibold text-ink">{name}</span> <span key={String(healthy)} className="phone-changed">{healthy ? real.well : real.trouble}</span></p>
        <h2 className="hud-title">{attempt?.title ?? `${capital(real.thing)} on ${name}`}</h2>
        {current.ticket && <p className="font-semibold text-warn">{current.ticket}</p>}
        <p className="leading-relaxed">{attempt?.ticket ?? `Use the ${name} rack to open its terminal and read the ticket.`}</p>
        <HudReading server={current} live={up && apps[app].id === 'ticket'} />
        {hints.length > 0 && (
          <ol aria-label="Hints" className="flex flex-col gap-2">
            {hints.map((h) => <li key={h.level} className="phone-card phone-in"><span className="font-semibold text-accent">Hint {h.level}.</span> {h.text}</li>)}
          </ol>
        )}
        <p role="status" className={note ? 'phone-changed font-semibold' : 'sr-only'}>{note}</p>
        {attempt?.status === 'active' && (
          <div className="sticky bottom-0 mt-auto flex gap-2 [&>button]:flex-1 [&>button]:whitespace-nowrap">
            {left > 0 && <button type="button" onClick={() => void hint()} className="phone-button">Hint <span key={hints.length} className="phone-changed">{hints.length + 1}</span> of {attempt.hintCount} <kbd>H</kbd></button>}
            <button type="button" onClick={() => void check()} className="phone-button phone-primary">Check my fix <kbd>C</kbd></button>
          </div>
        )}
      </>
    ),
    servers: (
      <>
        <h2 className="hud-title">Servers</h2>
        {servers.map((s, i) => (
          <button key={s.name} type="button" aria-pressed={s.name === name} onClick={() => { onPick(s.name); setApp(0) }} className="phone-button">
            {mark(s)}
            <span className="flex min-w-0 flex-col"><span className="font-mono">{s.name}</span>
              <span key={String(s.healthy)} className="phone-changed hud-small text-muted">{s.off ? 'switched off' : s.healthy ? s.real.well : s.real.trouble}</span></span>
            <kbd>{i + 1}</kbd>
          </button>
        ))}
      </>
    ),
    map: (
      <>
        <h2 className="hud-title">Map</h2>
        {up && apps[app].id === 'map' ? <div className="phone-map">{map}</div> : null}
      </>
    ),
    music: (
      <>
        <h2 className="hud-title">Music</h2>
        <div aria-hidden className={cn('phone-wave', on && up && 'phone-playing')}>
          {Array.from({ length: 36 }, (_, i) => <span key={i} data-played={on && i / 36 < done} style={{ animationDelay: `${-((i * 7) % 11) * 0.13}s`, height: `${30 + ((i * 37) % 70)}%` }} />)}
        </div>
        <div role="progressbar" aria-label="Track progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(done * 100)} className="phone-progress"><span style={{ width: `${on ? done * 100 : 0}%` }} /></div>
        <p key={track} className="phone-changed text-center"><span className="block font-semibold">{on ? `Track ${track + 1} of ${tracks.length}` : 'Music is off'}</span><span className="hud-small text-muted">Music: Stable Audio</span></p>
        <button type="button" aria-pressed={on} onClick={() => choose({ ...choice, music: !on })} className="phone-button phone-primary">{on ? 'Turn music off' : 'Turn music on'} <kbd>M</kbd></button>
        <button type="button" disabled={!on} onClick={skip} className="phone-button"><SkipForward size={16} aria-hidden /> Next track <kbd className="ml-auto">N</kbd></button>
        <label className="flex items-center gap-2 text-muted">
          <Volume1 size={16} aria-hidden />
          <input type="range" aria-label="Music volume" min={0} max={100} value={Math.round(choice.musicVolume * 100)} onChange={(e) => level(Number(e.target.value) / 100)} className="min-w-0 grow" />
          <Volume2 size={16} aria-hidden /> <kbd>,</kbd><kbd>.</kbd>
        </label>
      </>
    ),
    settings: (
      <>
        <h2 className="hud-title">Settings</h2>
        {up && apps[app].id === 'settings' ? <div className="flex flex-col items-stretch gap-3">{settings}</div> : null}
      </>
    ),
    messages: (
      <>
        <h2 className="hud-title">Messages</h2>
        {messages.length === 0 && <p className="text-muted">No new messages. A quiet night so far.</p>}
        {messages.map((s) => (
          <button key={s.ticket} type="button" onClick={() => { onPick(s.name); setApp(0) }} className="phone-card phone-in cursor-pointer text-left">
            <span className="hud-small flex items-center gap-2 text-muted">{mark(s)} <span className="font-mono">{s.name}</span></span>
            <span className="block">{s.ticket}</span>
          </button>
        ))}
      </>
    ),
  }

  return (
    <>
      {!up && (
        <div className="night-hud absolute bottom-5 left-6 flex items-center gap-3">
          <button type="button" onClick={() => { setApp(unread ? 4 : app); setUp(true) }} onMouseDown={(e) => e.preventDefault()} aria-label={unread ? 'Raise the phone: new message' : 'Raise the phone'}
            className={cn('phone-icon hud-veil flex cursor-pointer items-center gap-2', unread && 'phone-pulse')}>
            <Smartphone size={18} aria-hidden className={unread ? 'text-warn' : 'text-accent'} /> <kbd>{keyName('p')}</kbd>
            {unread && <span className="text-warn">New message</span>}
          </button>
          <p role="status" className={said ? 'hud-veil hud-small' : 'sr-only'}>{said}</p>
        </div>
      )}
      <div ref={body as React.RefObject<HTMLDivElement>} className="contents">
        <PhoneShell up={up} title="On call" still={still} alert={messages.length > 0} app={apps[app].id} setApp={(id) => setApp(apps.findIndex((a) => a.id === id))}
          apps={apps.map((a) => ({ ...a, page: pages[a.id], unread: a.id === 'messages' && unread }))} put={{ key: keyName('p'), away: () => setUp(false) }}
          hint={!learned && <p aria-hidden className="pb-2 text-center text-[0.6875rem] text-muted">← → apps · ↑ ↓ move</p>} />
      </div>
    </>
  )
}
