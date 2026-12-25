/**
 * A computer in a 3D place, used full size. It is the shared desktop (os/Shell.tsx) with the place's programs in its
 * windows: a Linux machine gets the Linux look, a Windows one the Windows look. Give it the windows to show.
 */
import { useState, type ReactNode } from 'react'
import { MessageCircleQuestion } from 'lucide-react'
import { cn } from '../components/ui'
import { openPartner } from '../lib/labContext'
import type { IconName } from './os/kit'
import { linuxLook } from './os/linux/look'
import Shell, { type App } from './os/Shell'
import { MachineColours } from './scale'
import './desktop.css'
import './laptop.css'

export type Program = {
  id: string
  title: string
  body: ReactNode
  /** Dark inside whatever the look, for a terminal. */
  dark?: boolean
  /** A wide window at its own size, for a terminal, which measures itself and must not be zoomed. */
  wide?: boolean
  /** Can be opened more than once, in tabs that each keep their own state, such as a shell. */
  tabs?: boolean
  /** Starts in the dock, not open. */
  closed?: boolean
  icon?: IconName
  /** The room it asks for, in pixels. */
  size?: [number, number]
}

/** Which system the machine runs. A switch or firewall has no screen: its console is open on a technician's Linux laptop. */
export type System = 'windows' | 'ubuntu' | 'rocky' | 'switch'
const systemOf = (text: string): System => /rocky|alma|rhel/i.test(text) ? 'rocky' : /ubuntu|linux/i.test(text) ? 'ubuntu' : /switch|sw-|firewall|fw-/i.test(text) ? 'switch' : 'windows'

/** The machines in the rooms are used at night and in dim rooms, so they start dark. */
const linux = linuxLook({ dark: true })

const icons: Record<string, IconName> = {
  alerts: 'monitor', tickets: 'ticket', ticket: 'info', about: 'ticket', security: 'users', status: 'services', load: 'monitor', services: 'services',
  logs: 'log', log: 'log', disk: 'files', ports: 'network', messages: 'text', notes: 'text', round: 'table', calls: 'sound',
}

/** The letters' colours in a real shell on a Linux machine. Its back is the window's own. */
const colours = {
  background: '#00000000', foreground: '#dbe2ee', cursor: '#8ab5f8', cursorAccent: '#0e121b', selectionBackground: '#36507f',
  scrollbarSliderBackground: '#a3adc033', scrollbarSliderHoverBackground: '#a3adc066', scrollbarSliderActiveBackground: '#a3adc099',
  black: '#2b3448', red: '#f28b82', green: '#8fd1a8', yellow: '#e8c589', blue: '#82b1f7', magenta: '#c9abe8', cyan: '#7fcbd6', white: '#c9d1e0',
  brightBlack: '#8592ab', brightRed: '#ffa79f', brightGreen: '#aae3bf', brightYellow: '#f5d9a6', brightBlue: '#a6c8ff', brightMagenta: '#dcc5f5', brightCyan: '#a1e0e8', brightWhite: '#f3f6fb',
}

export function Desktop({ id, name, note, programs, close, system, ask, covered, partner, clock }: {
  /** The story's own time, in place of the real one. */
  clock?: string
  /** The lab partner has its button on this computer, in place of the app's own. */
  partner?: boolean
  /** What its windows are remembered by, for a name that changes as it is used. */
  id?: string
  name: string; note: string; programs: Program[]; close: () => void; system?: System
  /** A window to bring up now, such as one that a link in another window asked for. A new object asks again. */
  ask?: { id: string }
  /** Told when the screen hides the room entirely, and when it no longer does, so the room need not be drawn. */
  covered?: (yes: boolean) => void
}) {
  const [desk] = useState(id ?? name)
  const windows = (system ?? systemOf(`${note} ${name}`)) === 'windows'
  const apps = programs.map((p): App => ({
    id: p.id, title: p.title, icon: p.icon ?? icons[p.id] ?? (p.wide ? 'shell' : 'settings'), dark: p.dark && p.wide, wide: p.wide,
    size: p.size ?? (p.wide ? [820, 500] : [470, 480]), body: p.tabs ? <Tabs title={p.title} body={p.body} /> : p.body,
  }))
  const extra = partner && <button type="button" className="lap-partner" aria-label="Lab partner" title="Lab partner" onClick={openPartner}><MessageCircleQuestion aria-hidden /></button>
  const shared = { desk, name, note, apps, close, ask, covered, extra, clock, first: programs.filter((p) => !p.closed).map((p) => p.id) }
  // Round the desktop and not on it: a look of its own would change how the Shell lays out its first windows.
  if (windows) return <div className="laptop contents"><Shell {...shared} /></div>
  return <MachineColours value={colours}><Shell {...shared} {...linux} look={`${linux.look} laptop`} /></MachineColours>
}

/** The same program several times over. Tabs not in front stay running. */
function Tabs({ title, body }: { title: string; body: ReactNode }) {
  const [open, setOpen] = useState([1])
  const [at, setAt] = useState(1)
  const add = () => { const next = Math.max(...open) + 1; setOpen([...open, next]); setAt(next) }
  const drop = (n: number) => {
    const rest = open.filter((o) => o !== n)
    setOpen(rest)
    if (at === n) setAt(rest[rest.length - 1])
  }
  return (
    <>
      <div className="desk-tabs" role="group" aria-label={`${title} tabs`}>
        {open.map((n) => (
          <span key={n} className={cn(n === at && 'desk-tab-on')}>
            <button type="button" aria-pressed={n === at} onClick={() => setAt(n)}>{title} {n}</button>
            {open.length > 1 && <button type="button" aria-label={`Close ${title} ${n}`} onClick={() => drop(n)}>✕</button>}
          </span>
        ))}
        {open.length < 5 && <button type="button" aria-label={`New ${title} tab`} onClick={add}>+</button>}
      </div>
      {open.map((n) => <div key={n} className="desk-tab" hidden={n !== at}>{body}</div>)}
    </>
  )
}
