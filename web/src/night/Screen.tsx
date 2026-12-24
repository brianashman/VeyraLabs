import { Check, Maximize2, Minimize2, TriangleAlert, X } from 'lucide-react'
import { Suspense, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import TicketPeople from '../components/TicketPeople'
import { Alert, Button, cn } from '../components/ui'
import { request } from '../lib/api'
import { preloaded } from '../lib/preload'
import Chooser from './Chooser'
import Security from './Security'
import { apps, devices, type AppId, type Open } from './devices'
import type { Server } from './useServer'

const Terminal = preloaded(() => import('../components/Terminal'))

const capital = (text: string) => text[0].toUpperCase() + text.slice(1)

export function State({ server }: { server: Server }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 font-semibold', server.healthy ? 'text-good' : 'text-warn')}>
      {server.healthy ? <Check size={14} strokeWidth={3} aria-hidden /> : <TriangleAlert size={14} aria-hidden />}
      {server.ticket || capital(server.healthy ? server.real.well : server.real.trouble)}
    </span>
  )
}

type AppProps = { servers: Server[]; server: Server; show: (app: AppId, server?: string) => void }

/** The panel a device's screen opens in. It can be enlarged to fill the window. */
export default function Screen({ open, servers, onShow, onClose, large, onLarge }: {
  open: Open; servers: Server[]; onShow: (open: Open) => void; onClose: () => void; large: boolean; onLarge: () => void
}) {
  const device = devices[open.device]
  const server = servers.find((s) => s.name === open.server) ?? servers[0]
  const show = (app: AppId, name = server.name) => onShow({ device: device.apps.includes(app) ? open.device : 'console', app, server: name })
  const App = views[open.app]
  // Which rack is being chosen for, if any.
  const [choosing, setChoosing] = useState('')
  const perServer = open.app !== 'alerts' && open.app !== 'tickets' && open.app !== 'security'

  return (
    // Enlarging only restyles it, so a terminal keeps its session.
    <section aria-label={device.name} className={cn('flex min-h-0 flex-col', large ? 'fixed inset-0 z-40 bg-surface' : 'h-full')}
      onKeyDown={(e) => { if (e.key === 'Escape' && !(e.target as Element).closest('.xterm')) (large ? onLarge : onClose)() }}
      // An editor in the terminal keeps Escape for itself, so there is a second way out.
      onKeyDownCapture={(e) => {
        // At a shell Escape closes the screen; in an editor it stays the editor's.
        const shell = e.key === 'Escape' && (e.target as Element).closest('.xterm') && !(e.target as Element).closest('[data-full=true]')
        if (shell || (e.ctrlKey && e.key === '.')) { e.preventDefault(); e.stopPropagation(); onClose() }
      }}>
      <header className="flex items-center gap-2 border-b border-line px-4 py-2">
        <h2 className="min-w-0 flex-1 font-serif text-lg leading-tight font-semibold">{device.name}</h2>
        <Button size="sm" variant="ghost" aria-label={large ? 'Make the screen smaller' : 'Enlarge the screen'} onClick={onLarge} className="max-md:hidden">
          {large ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </Button>
        <Button size="sm" variant="ghost" aria-label="Close the screen" title="Close (Ctrl and full stop)" onClick={onClose}><X size={18} /> Close <kbd className="font-mono text-xs text-muted max-md:hidden">Ctrl+.</kbd></Button>
      </header>
      <nav aria-label="Apps" className="flex flex-wrap gap-x-1 border-b border-line px-2">
        {device.apps.map((app) => (
          <button key={app} type="button" aria-pressed={app === open.app} onClick={() => show(app)}
            className={cn('cursor-pointer border-b-2 px-2 py-1.5 text-sm font-semibold', app === open.app ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink')}>
            {apps[app]}
          </button>
        ))}
      </nav>
      {perServer && (
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2 text-sm">
          {servers.map((s) => (
            <button key={s.name} type="button" aria-pressed={s.name === server.name} onClick={() => show(open.app, s.name)}
              className={cn('cursor-pointer border px-2 py-0.5 font-mono', s.name === server.name ? 'border-accent text-ink' : 'border-line text-muted hover:text-ink')}>
              {s.name}
            </button>
          ))}
          <button type="button" aria-expanded={choosing === server.name} onClick={() => setChoosing(choosing === server.name ? '' : server.name)} className="link cursor-pointer">
            {choosing === server.name ? 'Back' : 'Choose problem'}
          </button>
          <span role="status" className="ml-auto"><State server={server} /></span>
        </div>
      )}
      <Alert>{server.failure}</Alert>
      {perServer && choosing === server.name
        ? <Chooser server={server} done={() => { setChoosing(''); show('terminal') }} />
        : <App key={`${open.app}.${server.name}`} servers={servers} server={server} show={show} />}
    </section>
  )
}

function Alerts({ servers, show }: AppProps) {
  const down = servers.filter((s) => !s.healthy).length
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
      <p className="label">{down === 0 ? 'Nothing is open' : `${down} open`}</p>
      <ul className="mt-2 divide-y divide-line border-y border-line">
        {servers.map((s) => (
          <li key={s.name} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
            <span className="w-24 font-mono">{s.name}</span>
            <span className="min-w-0 flex-1 text-sm text-muted">{s.job}</span>
            <span className="text-sm"><State server={s} /></span>
            <Button size="sm" variant="secondary" onClick={() => show('terminal', s.name)}>Look at it</Button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Tickets({ servers, show }: AppProps) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
      {servers.map((s) => (
        <article key={s.name} className="border-b border-line py-3 first:pt-0">
          <p className="text-sm"><span className="font-mono">{s.name}</span> · <State server={s} /></p>
          <h3 className="mt-1 font-serif text-lg font-semibold">{s.attempt?.title ?? 'Not looked at yet'}</h3>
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
    <div className="min-h-0 flex-1 overflow-auto bg-[#0c1210] p-4 font-mono text-[0.8rem] leading-relaxed text-[#cfe0d3]" tabIndex={0}>
      {failure ? <p role="alert">{failure}</p> : !text ? <p className="delayed">Reading…</p> : (
        <>
          <p className="text-[#7f9187]">{text.command}</p>
          <pre className="whitespace-pre-wrap">{text.output}</pre>
        </>
      )}
    </div>
  )
}

function Shell({ server }: AppProps) {
  const { real, attempt, healthy, again } = server
  const [busy, setBusy] = useState(false)
  const active = attempt?.status === 'active'
  const anew = () => { setBusy(true); void again().finally(() => setBusy(false)) }
  if (!attempt) return <p className="delayed p-4 font-serif text-muted italic">Setting up {server.name}…</p>
  return (
    <>
      <p className="reading max-h-36 shrink-0 overflow-y-auto border-b border-line px-4 py-3 text-[0.95rem]"><b>{attempt.title}.</b> {attempt.ticket}</p>
      <div className="min-h-0 flex-1">
        <Suspense fallback={<p className="delayed p-4 font-serif text-muted italic">Opening the terminal…</p>}>
          <Terminal key={attempt.id} attemptId={attempt.id} />
        </Suspense>
      </div>
      <footer className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-4 py-2.5 text-sm md:pr-44">
        <p className="min-w-0 flex-1 text-muted">
          {!active ? 'Written up and scored.' : healthy ? `It is ${real.well} again. Write up the cause to have it scored.` : 'The lights come back when what the ticket asks for works.'}
        </p>
        {!active ? <Button size="sm" disabled={busy} onClick={anew}>Break it again</Button> : (
          <>
            <button type="button" className="link cursor-pointer" disabled={busy} onClick={anew}>Try another fault</button>
            <Button asChild size="sm" variant={healthy ? 'primary' : 'secondary'}><Link to={`/attempts/${attempt.id}`}>{healthy ? 'Write it up' : 'Hints and notes'}</Link></Button>
          </>
        )}
      </footer>
    </>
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
