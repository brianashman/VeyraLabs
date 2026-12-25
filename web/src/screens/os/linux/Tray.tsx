/** The end of the Linux panel: quick settings, the clock with its calendar, and what the machine wants said. */
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Icon } from '../kit'
import type { Tray } from '../Shell'
<<<<<<< HEAD
=======
import { frost } from './Wallpaper'
>>>>>>> 643cb0632af512c2afa5ad853a6af020812e001c

const DARK = 'veyralabs.screen.dark'
type Notice = { id: string; title: string; text: string; open: string }

<<<<<<< HEAD
export function LinuxTray({ panel, setPanel, open, network, sound, leave, smaller, larger }: Tray) {
  const here = useRef<HTMLDivElement>(null)
  const [dark, setDark] = useState(() => localStorage.getItem(DARK) === 'yes')
  // The whole desktop takes the style, so it is marked on the desktop, before it is painted.
  useLayoutEffect(() => {
    here.current?.closest('.os')?.toggleAttribute('data-dark', dark)
    localStorage.setItem(DARK, dark ? 'yes' : 'no')
  }, [dark])
  const now = useNow()

  const notices: Notice[] = network.fault ? [{ id: `net ${network.fault}`, title: 'No network', text: network.fault, open: network.open }] : []
=======
export function LinuxTray({ panel, setPanel, open, network, sound, leave, smaller, larger, darkFirst }: Tray & {
  /** Dark until the player chooses. */
  darkFirst?: boolean
}) {
  const here = useRef<HTMLDivElement>(null)
  const [dark, setDark] = useState(() => { const saved = localStorage.getItem(DARK); return saved ? saved === 'yes' : !!darkFirst })
  // The whole desktop takes the style, so it is marked on the desktop, before it is painted.
  useLayoutEffect(() => {
    const desk = here.current?.closest<HTMLElement>('.os')
    desk?.toggleAttribute('data-dark', dark)
    desk?.style.setProperty('--frost', `url(${frost(desk)})`)
  }, [dark])
  // Only a choice is saved, so another computer can still begin its own way.
  const choose = (to: boolean) => { localStorage.setItem(DARK, to ? 'yes' : 'no'); setDark(to) }
  const now = useNow()

  const notices: Notice[] = network?.fault ? [{ id: `net ${network.fault}`, title: 'No network', text: network.fault, open: network.open }] : []
>>>>>>> 643cb0632af512c2afa5ad853a6af020812e001c
  // A notice slides in once, when it is new. It stays under the clock for as long as it is true.
  const [seen, setSeen] = useState<string[]>([])
  const fresh = notices.find((n) => !seen.includes(n.id))
  useEffect(() => {
    if (!fresh) return
    const gone = setTimeout(() => setSeen((all) => [...all, fresh.id]), 6000)
    return () => clearTimeout(gone)
  }, [fresh?.id])

  const toggle = (which: string) => setPanel(panel === which ? undefined : which)
  const show = (notice: Notice) => { setSeen((all) => [...all, notice.id]); setPanel(undefined); open(notice.open) }
<<<<<<< HEAD
  const status = network.fault ? `Not connected: ${network.fault}` : 'Connected'

  return (
    <div ref={here} className="lx-tray">
      <button type="button" data-panel className="lx-pill" aria-label={`Quick settings. Network: ${status}`} aria-expanded={panel === 'quick'} onClick={() => toggle('quick')}>
        <Icon name={network.fault ? 'offline' : 'network'} />{sound && <Icon name="sound" />}<Icon name="power" />
=======
  const status = network && (network.fault ? `Not connected: ${network.fault}` : 'Connected')

  return (
    <div ref={here} className="lx-tray">
      <button type="button" data-panel className="lx-pill" aria-label={status ? `Quick settings. Network: ${status}` : 'Quick settings'} aria-expanded={panel === 'quick'} onClick={() => toggle('quick')}>
        {network && <Icon name={network.fault ? 'offline' : 'network'} />}{sound && <Icon name="sound" />}<Icon name="power" />
>>>>>>> 643cb0632af512c2afa5ad853a6af020812e001c
      </button>
      <button type="button" data-panel className="lx-clock" aria-expanded={panel === 'time'} onClick={() => { setSeen(notices.map((n) => n.id)); toggle('time') }}>
        <time><b>{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</b><small>{now.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}</small></time>
        {notices.length > 0 && <span className="lx-dot" role="img" aria-label={`${notices.length} notification`} />}
      </button>

      {panel === 'quick' && (
        <Popup name="Quick settings" close={() => setPanel(undefined)}>
<<<<<<< HEAD
          <button type="button" className="lx-row" onClick={() => { setPanel(undefined); open(network.open) }}>
            <span className="lx-badge" data-off={network.fault ? '' : undefined}><Icon name={network.fault ? 'offline' : 'network'} /></span>
            <span><b>Network</b><small>{status}</small></span><Icon name="forward" />
          </button>
=======
          {network && <button type="button" className="lx-row" onClick={() => { setPanel(undefined); open(network.open) }}>
            <span className="lx-badge" data-off={network.fault ? '' : undefined}><Icon name={network.fault ? 'offline' : 'network'} /></span>
            <span><b>Network</b><small>{status}</small></span><Icon name="forward" />
          </button>}
>>>>>>> 643cb0632af512c2afa5ad853a6af020812e001c
          {sound && <div className="lx-sound">{sound}</div>}
          <div className="lx-row">
            <span className="lx-badge"><Icon name="size" /></span><span><b>Text size</b></span>
            <button type="button" className="lx-step" aria-label="Smaller text" disabled={!smaller} onClick={smaller}>A−</button>
            <button type="button" className="lx-step" aria-label="Larger text" disabled={!larger} onClick={larger}>A+</button>
          </div>
<<<<<<< HEAD
          <button type="button" role="switch" aria-checked={dark} className="lx-row" onClick={() => setDark(!dark)}>
=======
          <button type="button" role="switch" aria-checked={dark} className="lx-row" onClick={() => choose(!dark)}>
>>>>>>> 643cb0632af512c2afa5ad853a6af020812e001c
            <span className="lx-badge"><Icon name="moon" /></span><span><b>Dark style</b></span><span className="lx-switch" />
          </button>
          <button type="button" className="lx-row" onClick={leave}>
            <span className="lx-badge"><Icon name="leave" /></span><span><b>Step back from the computer</b></span>
          </button>
        </Popup>
      )}
      {panel === 'time' && (
<<<<<<< HEAD
        <Popup name="Calendar and notifications" close={() => setPanel(undefined)}>
=======
        <Popup name="Calendar and notifications" middle close={() => setPanel(undefined)}>
>>>>>>> 643cb0632af512c2afa5ad853a6af020812e001c
          <h3>Notifications</h3>
          {notices.map((n) => <button key={n.id} type="button" className="lx-note" onClick={() => show(n)}><b>{n.title}</b><small>{n.text}</small></button>)}
          {!notices.length && <p className="lx-quiet">Nothing new.</p>}
          <Month today={now} />
        </Popup>
      )}
      {fresh && !panel && (
        <div className="lx-toast" role="status">
          <button type="button" className="lx-note" onClick={() => show(fresh)}><b>{fresh.title}</b><small>{fresh.text}</small></button>
          <button type="button" className="lx-step" aria-label="Dismiss" onClick={() => setSeen((all) => [...all, fresh.id])}><Icon name="close" /></button>
        </div>
      )}
      <button type="button" className="lx-leave" onClick={leave}>Step back <kbd>Esc</kbd></button>
    </div>
  )
}

/** A pop-up above the panel. Escape closes it and puts the keyboard back on what opened it. */
<<<<<<< HEAD
function Popup({ name, close, children }: { name: string; close: () => void; children: ReactNode }) {
=======
function Popup({ name, middle, close, children }: { name: string; middle?: boolean; close: () => void; children: ReactNode }) {
>>>>>>> 643cb0632af512c2afa5ad853a6af020812e001c
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    box.current?.querySelector<HTMLElement>('button')?.focus()
    return () => { if (box.current?.contains(document.activeElement)) before?.focus() }
  }, [])
  const keys = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }
<<<<<<< HEAD
  return <div ref={box} className="os-panel lx-popup" role="dialog" aria-label={name} data-own-keys onKeyDown={keys}>{children}</div>
=======
  return <div ref={box} className={middle ? 'os-panel lx-popup lx-middle' : 'os-panel lx-popup'} role="dialog" aria-label={name} data-own-keys onKeyDown={keys}>{children}</div>
>>>>>>> 643cb0632af512c2afa5ad853a6af020812e001c
}

/** One month, today marked, with the others a step away. Weeks start on Monday. */
function Month({ today }: { today: Date }) {
  const [by, setBy] = useState(0)
  const first = new Date(today.getFullYear(), today.getMonth() + by, 1)
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  return (
    <div className="lx-month">
      <header>
        <b>{first.toLocaleDateString([], { month: 'long', year: 'numeric' })}</b>
        <button type="button" className="lx-step" aria-label="Month before" onClick={() => setBy(by - 1)}><Icon name="back" /></button>
        <button type="button" className="lx-step" aria-label="Month after" onClick={() => setBy(by + 1)}><Icon name="forward" /></button>
      </header>
      <div className="lx-days">
        {/* 1 January 2024 was a Monday. */}
        {[1, 2, 3, 4, 5, 6, 7].map((d) => <small key={d}>{new Date(2024, 0, d).toLocaleDateString([], { weekday: 'narrow' })}</small>)}
        {Array.from({ length: days }, (_, i) => <span key={i} aria-current={!by && i + 1 === today.getDate() ? 'date' : undefined} style={i ? undefined : { gridColumnStart: (first.getDay() + 6) % 7 + 1 }}>{i + 1}</span>)}
      </div>
    </div>
  )
}

function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const tick = setInterval(() => setNow(new Date()), 15_000); return () => clearInterval(tick) }, [])
  return now
}
