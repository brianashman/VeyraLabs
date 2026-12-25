/** The end of the Linux panel: quick settings, the clock with its calendar, and what the machine wants said. */
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Icon } from '../kit'
import type { Tray } from '../Shell'
import { choose, useChoice } from './choice'
import { frost, wallOf, WALLS } from './paint'
import { Preview } from './Wallpaper'

type Notice = { id: string; title: string; text: string; open: string }

export function LinuxTray({ panel, setPanel, open, network, sound, leave, smaller, larger, wm, clock, darkFirst }: Tray & {
  /** Dark until the player chooses. */
  darkFirst?: boolean
}) {
  const here = useRef<HTMLDivElement>(null)
  const { wall, dark } = useChoice(darkFirst)
  // The whole desktop takes the style and the wallpaper's accent, so they are set on the desktop, before it is painted.
  useLayoutEffect(() => {
    const desk = here.current?.closest<HTMLElement>('.os')
    if (!desk) return
    const paper = wallOf(wall), accent = paper.accent[dark ? 1 : 0], over = dark ? '#ffffff' : '#000000'
    desk.toggleAttribute('data-dark', dark)
    for (const [name, value] of Object.entries({
      '--accent': accent,
      '--accent-soft': `color-mix(in srgb, ${accent} ${dark ? 32 : 18}%, ${dark ? '#1d2331' : '#ffffff'})`,
      '--accent-strong': `color-mix(in srgb, ${accent} 82%, ${over})`,
      '--accent-press': `color-mix(in srgb, ${accent} ${dark ? 45 : 32}%, ${dark ? '#1d2331' : '#ffffff'})`,
      '--folder': accent,
      '--folder-fill': `color-mix(in srgb, ${accent} 40%, ${dark ? '#1d2331' : '#ffffff'})`,
      '--wall-base': paper.base(dark),
      '--frost': `url(${frost(paper, dark)})`,
    })) desk.style.setProperty(name, value)
  }, [wall, dark])
  const now = useNow()

  const notices: Notice[] = network?.fault ? [{ id: `net ${network.fault}`, title: 'No network', text: network.fault, open: network.open }] : []
  // A notice slides in once, when it is new. It stays under the clock for as long as it is true.
  const [seen, setSeen] = useState<string[]>([])
  const fresh = notices.find((n) => !seen.includes(n.id))
  // It stays while the pointer is on it or it has the keyboard.
  const [over, setOver] = useState<string>()
  const [inside, setInside] = useState<string>()
  const held = !!fresh && (over === fresh.id || inside === fresh.id)
  useEffect(() => {
    if (!fresh || held) return
    const gone = setTimeout(() => setSeen((all) => [...all, fresh.id]), 6000)
    return () => clearTimeout(gone)
  }, [fresh?.id, held])

  const toggle = (which: string) => setPanel(panel === which ? undefined : which)
  const show = (notice: Notice) => { setSeen((all) => [...all, notice.id]); setPanel(undefined); open(notice.open) }
  const status = network && (network.fault ? `Not connected: ${network.fault}` : 'Connected')

  return (
    <div ref={here} className="lx-tray">
      {wm && (
        <div className="lx-spaces" role="group" aria-label="Workspaces">
          {Array.from({ length: wm.spaces }, (_, n) => <button key={n} type="button" aria-label={`Workspace ${n + 1}${wm.used.includes(n) ? ', in use' : ''}`} title={`Workspace ${n + 1} (Alt+${n + 1})`} aria-pressed={n === wm.space} data-used={wm.used.includes(n) || undefined} onClick={() => wm.go(n)} />)}
          <button type="button" className="lx-all" aria-label="Show all windows" title="Show all windows (Alt+↑)" aria-expanded={wm.over} onClick={wm.overview}><Icon name="restore" /></button>
        </div>
      )}
      <button type="button" data-panel className="lx-pill" aria-label={status ? `Quick settings. Network: ${status}` : 'Quick settings'} aria-expanded={panel === 'quick'} onClick={() => toggle('quick')}>
        {network && <Icon name={network.fault ? 'offline' : 'network'} />}{sound && <Icon name="sound" />}<Icon name="power" />
      </button>
      <button type="button" data-panel className="lx-clock" aria-expanded={panel === 'time'} onClick={() => { setSeen(notices.map((n) => n.id)); toggle('time') }}>
        <time>{clock ? <b>{clock}</b> : <><b>{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</b><small>{now.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}</small></>}</time>
        {notices.length > 0 && <span className="lx-dot" role="img" aria-label={`${notices.length} notification`} />}
      </button>

      {panel === 'quick' && (
        <Popup name="Quick settings" close={() => setPanel(undefined)}>
          {network && <button type="button" className="lx-row" onClick={() => { setPanel(undefined); open(network.open) }}>
            <span className="lx-badge" data-off={network.fault ? '' : undefined}><Icon name={network.fault ? 'offline' : 'network'} /></span>
            <span><b>Network</b><small>{status}</small></span><Icon name="forward" />
          </button>}
          {sound && <div className="lx-sound">{sound}</div>}
          <div className="lx-row">
            <span className="lx-badge"><Icon name="size" /></span><span><b>Text size</b></span>
            <button type="button" className="lx-step" aria-label="Smaller text" disabled={!smaller} onClick={smaller}>A−</button>
            <button type="button" className="lx-step" aria-label="Larger text" disabled={!larger} onClick={larger}>A+</button>
          </div>
          {wm && (
            <button type="button" role="switch" aria-checked={wm.tiled} className="lx-row" onClick={() => wm.setTiled(!wm.tiled)}>
              <span className="lx-badge"><Icon name="apps" /></span><span><b>Tile windows</b><small>Open windows share the screen</small></span><span className="lx-switch" />
            </button>
          )}
          <button type="button" role="switch" aria-checked={dark} className="lx-row" onClick={() => choose({ dark: !dark })}>
            <span className="lx-badge"><Icon name="moon" /></span><span><b>Dark windows</b></span><span className="lx-switch" />
          </button>
          <button type="button" className="lx-row" onClick={() => setPanel('wall')}>
            <span className="lx-badge"><Icon name="table" /></span><span><b>Wallpaper</b><small>{wallOf(wall).name}</small></span><Icon name="forward" />
          </button>
          <button type="button" className="lx-row" onClick={leave}>
            <span className="lx-badge"><Icon name="leave" /></span><span><b>Step back from the computer</b></span>
          </button>
        </Popup>
      )}
      {panel === 'wall' && (
        <Popup name="Wallpaper" close={() => setPanel(undefined)}>
          <h3>Wallpaper</h3>
          <div className="lx-walls">
            {WALLS.map((w) => (
              <button key={w.id} type="button" aria-pressed={w.id === wall} onClick={() => choose({ wall: w.id })}>
                <Preview id={w.id} dark={dark} /><span>{w.name}</span>
              </button>
            ))}
          </div>
        </Popup>
      )}
      {panel === 'time' && (
        <Popup name="Calendar and notifications" middle close={() => setPanel(undefined)}>
          <h3>Notifications</h3>
          {notices.map((n) => <button key={n.id} type="button" className="lx-note" onClick={() => show(n)}><b>{n.title}</b><small>{n.text}</small></button>)}
          {!notices.length && <p className="lx-quiet">Nothing new.</p>}
          <Month today={now} />
        </Popup>
      )}
      {fresh && !panel && (
        <div className="lx-toast" role="status" onPointerEnter={() => setOver(fresh.id)} onPointerLeave={() => setOver(undefined)}
          onFocus={() => setInside(fresh.id)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setInside(undefined) }}>
          <button type="button" className="lx-note" onClick={() => show(fresh)}><b>{fresh.title}</b><small>{fresh.text}</small></button>
          <button type="button" className="lx-step" aria-label="Dismiss" onClick={() => setSeen((all) => [...all, fresh.id])}><Icon name="close" /></button>
        </div>
      )}
      <button type="button" className="lx-leave" onClick={leave}>Step back <kbd>Esc</kbd></button>
    </div>
  )
}

/** A pop-up above the panel. Escape closes it and puts the keyboard back on what opened it. */
function Popup({ name, middle, close, children }: { name: string; middle?: boolean; close: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  // Before it is taken off the page, so that it can still tell whether the keyboard was in it.
  useLayoutEffect(() => {
    const el = box.current!, before = document.activeElement as HTMLElement | null
    el.querySelector<HTMLElement>('button')?.focus()
    return () => { if (el.contains(document.activeElement)) before?.focus() }
  }, [])
  const keys = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }
  return <div ref={box} className={middle ? 'os-panel lx-popup lx-middle' : 'os-panel lx-popup'} role="dialog" aria-label={name} data-own-keys onKeyDown={keys}>{children}</div>
}

/** One month, today marked, with the others a step away. Weeks start on Monday. */
function Month({ today }: { today: Date }) {
  const [by, setBy] = useState(0)
  const first = new Date(today.getFullYear(), today.getMonth() + by, 1)
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  return (
    <div className="lx-month">
      <header>
        <b aria-live="polite">{first.toLocaleDateString([], { month: 'long', year: 'numeric' })}</b>
        <button type="button" className="lx-step" aria-label="Previous month" onClick={() => setBy(by - 1)}><Icon name="back" /></button>
        <button type="button" className="lx-step" aria-label="Next month" onClick={() => setBy(by + 1)}><Icon name="forward" /></button>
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
