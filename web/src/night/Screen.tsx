import { Check, TriangleAlert } from 'lucide-react'
import { Suspense, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import TicketPeople from '../components/TicketPeople'
import { Alert, Button, cn } from '../components/ui'
import { JobHelp } from '../components/JobHelp'
import { request } from '../lib/api'
import { Desktop, type Program } from '../screens/Desktop'
import { preloaded } from '../lib/preload'
import Chooser from './Chooser'
import Security from './Security'
import { apps, devices, type AppId, type Open } from './devices'
import type { Server } from './useServer'

const Terminal = preloaded(() => import('../components/Terminal'))

const capital = (text: string) => text[0].toUpperCase() + text.slice(1)

/** What the checks say, not how it fails: a server can answer perfectly and still have its ticket open. */
const stateWord = (server: Server) => server.ticket || (server.healthy ? capital(server.real.well) : server.attempt ? 'Ticket open' : 'Not started')

export function State({ server }: { server: Server }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 font-semibold', server.healthy ? 'text-good' : 'text-warn')}>
      {server.healthy ? <Check size={14} strokeWidth={3} aria-hidden /> : <TriangleAlert size={14} aria-hidden />}
      {stateWord(server)}
    </span>
  )
}

type AppProps = { servers: Server[]; server: Server; show: (app: AppId, server?: string) => void }

/**
 * A device's screen: the same full-size computer as in the other places, with the device's apps as its windows.
 */
export default function Screen({ open, servers, onShow, onClose, covered }: {
  open: Open; servers: Server[]; onShow: (open: Open) => void; onClose: () => void; covered?: (yes: boolean) => void
}) {
  const device = devices[open.device]
  const server = servers.find((s) => s.name === open.server) ?? servers[0]
  const show = (app: AppId, name = server.name) => onShow({ device: device.apps.includes(app) ? open.device : 'console', app, server: name })
  const perServer = (app: AppId) => app !== 'alerts' && app !== 'tickets' && app !== 'security'
  // A console opens on its terminal with the ticket beside it, the laptop on what is wrong and who says so, the
  // monitoring screens on the alerts and a log, and the switch on both its screens. laptops.ts paints the same.
  const starts: string[] = open.device === 'monitor' ? ['alerts', 'logs'] : open.device === 'switch' ? device.apps : open.device === 'laptop' && open.app !== 'terminal' ? [...new Set<string>(['alerts', 'tickets', open.app])] : open.app === 'terminal' ? ['terminal', 'ticket'] : [open.app]
  const ask = useMemo(() => ({ id: open.app }), [open])

  const picker = (app: AppId) => (
    <div className="flex shrink-0 flex-wrap items-center gap-2 text-sm">
      {servers.map((s) => (
        <button key={s.name} type="button" aria-pressed={s.name === server.name} onClick={() => show(app, s.name)}
          className={cn('cursor-pointer border px-2 py-0.5 font-mono', s.name === server.name ? 'border-accent text-ink' : 'border-line text-muted hover:text-ink')}>
          {s.name}
        </button>
      ))}
      <span role="status" className="ml-auto"><State server={server} /></span>
    </div>
  )
  const programs: Program[] = device.apps.map((app) => {
    const App = views[app]
    return {
      id: app, title: apps[app], dark: true, wide: app === 'terminal', tabs: false, closed: !starts.includes(app),
      body: (
        <div className="fill">
          {perServer(app) && picker(app)}
          <Alert>{server.failure}</Alert>
          <div className="fill">
            <App key={`${app}.${server.name}`} servers={servers} server={server} show={show} />
          </div>
        </div>
      ),
    }
  })
  if (device.apps.includes('terminal'))
    programs.splice(programs.findIndex((p) => p.id === 'terminal') + 1, 0, {
      id: 'ticket', title: 'Ticket and help', dark: true, closed: !starts.includes('ticket'), body: <Job key={server.name} server={server} opened={() => show('terminal')} />,
    })

  return (
    <div className="relative h-full"
      onKeyDown={(e) => { if (e.key === 'Escape' && !(e.target as Element).closest('.xterm')) onClose() }}
      // An editor in the terminal keeps Escape for itself, so there is a second way out.
      onKeyDownCapture={(e) => {
        // At a shell Escape closes the screen; in an editor it stays the editor's.
        const shell = e.key === 'Escape' && (e.target as Element).closest('.xterm') && !(e.target as Element).closest('[data-full=true]')
        if (shell || (e.ctrlKey && e.key === '.')) { e.preventDefault(); e.stopPropagation(); onClose() }
      }}>
      <Desktop partner key={open.device} id={`night.${open.device}`} covered={covered} name={device.name} system={open.device === 'switch' ? 'switch' : 'ubuntu'}
        note={`${server.name} · ${server.healthy ? 'Healthy' : 'Needs work'} · Ctrl+. steps back`} programs={programs} ask={ask} close={onClose} />
    </div>
  )
}

/** The ticket of the server in front, with the help for it. */
function Job({ server, opened }: { server: Server; opened: () => void }) {
  const { attempt, healthy, broke, again, name } = server
  const [choosing, setChoosing] = useState(false)
  const [busy, setBusy] = useState(false)
  const anew = () => { setBusy(true); void again().finally(() => setBusy(false)) }
  if (choosing) return (
    <>
      <button type="button" onClick={() => setChoosing(false)} className="link cursor-pointer self-start text-sm">Back to the ticket</button>
      <Chooser server={server} done={() => { setChoosing(false); opened() }} />
    </>
  )
  return (
    <>
      {!attempt ? (
        <>
          <p className="text-sm">{name} has not been looked at yet.</p>
          <Button size="sm" onClick={opened}>Open its terminal</Button>
        </>
      ) : (
        <>
          <p className="text-sm font-semibold">{attempt.title}</p>
          <p className="text-sm">{attempt.ticket}</p>
          <JobHelp attempt={attempt} server={name} working={healthy} broke={broke} changed={server.setAttempt} />
          <TicketPeople key={attempt.id} attempt={attempt.id} />
          {attempt.status !== 'active'
            ? <Button size="sm" disabled={busy} onClick={anew}>Break it again</Button>
            : <button type="button" className="link cursor-pointer self-start text-sm" disabled={busy} onClick={anew}>Give up on this one and get another fault</button>}
        </>
      )}
      <button type="button" onClick={() => setChoosing(true)} className="link cursor-pointer self-start text-sm">Choose problem</button>
    </>
  )
}

function Alerts({ servers, show }: AppProps) {
  const down = servers.filter((s) => !s.healthy).length
  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-1">
      <p className="px-2 font-semibold">{down === 0 ? 'Every server is well' : down === 1 ? '1 server needs you' : `${down} servers need you`}</p>
      <ul className="lap-cards mt-2">
        {servers.map((s) => (
          <li key={s.name} className="flex flex-wrap items-center gap-x-4 gap-y-1" data-state={s.healthy ? 'well' : 'ill'}>
            <span className="min-w-0 flex-1">
              <span className="block font-mono font-semibold">{s.name}</span>
              <span className="block text-sm text-muted">{s.job}</span>
            </span>
            <span className="text-sm text-muted">{stateWord(s)}</span>
            <Button size="sm" variant="secondary" onClick={() => show('terminal', s.name)}>Look at it</Button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Tickets({ servers, show }: AppProps) {
  return (
    <div className="lap-cards min-h-0 flex-1 overflow-y-auto p-1">
      {servers.map((s) => (
        <article key={s.name} data-state={s.healthy ? 'well' : 'ill'}>
          <p className="flex flex-wrap items-center justify-between gap-x-3 text-sm"><span className="font-mono">{s.name}</span><span className="text-muted">{stateWord(s)}</span></p>
          <h3 className="mt-1 font-semibold">{s.attempt?.title ?? capital(s.healthy ? s.real.well : s.real.trouble)}</h3>
          {!s.attempt && <Button size="sm" className="mt-2" onClick={() => show('terminal', s.name)}>Open the terminal</Button>}
          {s.attempt && (
            <>
              <p className="reading mt-1">{s.attempt.ticket}</p>
              <p className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                <Button size="sm" onClick={() => show('terminal', s.name)}>Open the terminal</Button>
                <Link className="link" to={`/attempts/${s.attempt.id}`}>Open as a full page</Link>
              </p>
              <div className="mt-2"><TicketPeople key={s.attempt.id} attempt={s.attempt.id} /></div>
            </>
          )}
        </article>
      ))}
    </div>
  )
}

/** One fixed command on a copy of the server, repeated while the screen is open. */
function Look({ server, view }: AppProps & { view: string }) {
  const [text, setText] = useState<{ command: string; output: string }>()
  const [failure, setFailure] = useState('')
  const id = server.attempt?.id
  const unit = server.real.unit
  useEffect(() => {
    if (!id) return
    let gone = false, timer = 0
    const ask = () => request<{ command: string; output: string }>(`/api/attempts/${id}/look/${view}?unit=${unit}`)
      .then((found) => { if (!gone) { setText(found); setFailure(''); timer = window.setTimeout(ask, 3000) } })
      .catch((e: Error) => { if (!gone) { setFailure(e.message); timer = window.setTimeout(ask, 8000) } })
    void ask()
    return () => { gone = true; clearTimeout(timer) }
  }, [id, view, unit])
  if (!id) return <p className="px-4 py-3 text-muted">Nothing to read yet. Open the terminal of {server.name} first.</p>
  return (
    <div className="min-h-0 flex-1 overflow-auto rounded-lg bg-[#0e121b] p-4 font-mono text-[0.8rem] leading-relaxed text-[#dbe2ee]" tabIndex={0}>
      {failure ? <p role="alert">{failure}</p> : !text ? <p className="delayed">Reading…</p> : (
        <>
          <p className="mb-1 text-[#8ab5f8]">{text.command}</p>
          <pre className="whitespace-pre-wrap">{text.output}</pre>
        </>
      )}
    </div>
  )
}

function Shell({ server, show }: AppProps) {
  const { attempt, name } = server
  const [asked, setAsked] = useState(false)
  if (!attempt) return (
    <div className="flex flex-col items-start gap-2 p-3">
      <p role="status">{asked ? `Setting up ${name}…` : `Nobody has signed in to ${name} yet.`}</p>
      <Button size="sm" onClick={() => { setAsked(true); show('terminal') }}>Start {name}</Button>
    </div>
  )
  return (
    <Suspense fallback={<p className="delayed p-4 font-serif text-muted italic">Opening the terminal…</p>}>
      <Terminal key={attempt.id} attemptId={attempt.id} host={name} />
    </Suspense>
  )
}

const views: Record<AppId, (props: AppProps) => ReactNode> = {
  alerts: Alerts,
  tickets: Tickets,
  security: () => <Security />,
  terminal: Shell,
  status: (p) => <Look {...p} view="status" />,
  services: (p) => <Look {...p} view="services" />,
  logs: (p) => <Look {...p} view="logs" />,
  disk: (p) => <Look {...p} view="disk" />,
  ports: (p) => <Look {...p} view="ports" />,
}
