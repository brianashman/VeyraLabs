import { Check, TriangleAlert, X } from 'lucide-react'
import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Alert, Button, Page, cn } from '../components/ui'
import { post, request, type Attempt } from '../lib/api'
import { preloaded } from '../lib/preload'
import { usePrefs } from '../lib/prefs'
import { machines, realMachines, type Real } from '../night/rackList'
import type { NightScene, ViewName } from '../night/scene'

const Terminal = preloaded(() => import('../components/Terminal'))

/** Whether this computer draws 3D with its graphics card. In software the scene would crawl. */
function hardware() {
  const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return !!gl
}

/** The attempt behind a real server, and whether it works right now. */
function useServer({ name, real }: Real, watching: boolean) {
  const stored = `veyralabs.night.${name}`
  const [attempt, setAttempt] = useState<Attempt>()
  const [healthy, setHealthy] = useState(false)
  const [failure, setFailure] = useState('')
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    const id = localStorage.getItem(stored)
    if (!id) return setLoaded(true)
    request<Attempt>(`/api/attempts/${id}`)
      // Only one that can still be worked on, or was just finished, is worth keeping.
      .then((found) => {
        if (found.status === 'active' || (found.status === 'completed' && found.debrief?.card.resolved)) setAttempt(found)
        else localStorage.removeItem(stored)
      })
      .catch(() => localStorage.removeItem(stored))
      .finally(() => setLoaded(true))
  }, [stored])

  const id = attempt?.id
  useEffect(() => {
    if (!id) return setHealthy(false)
    let gone = false, timer = 0
    const ask = () => request<{ status: string; healthy: boolean }>(`/api/attempts/${id}/health`)
      .then((found) => {
        if (gone) return
        setHealthy(found.healthy)
        if (found.status === 'active') timer = window.setTimeout(ask, watching ? 1500 : 5000)
      })
      .catch(() => { if (!gone) timer = window.setTimeout(ask, 8000) })
    void ask()
    return () => { gone = true; clearTimeout(timer) }
  }, [id, watching])

  const starting = useRef(false)
  /** Breaks the server in a new way. */
  const start = useCallback(async (previous?: string) => {
    if (starting.current) return
    starting.current = true
    setFailure('')
    try {
      const others = real.faults.filter((f) => f !== previous)
      const next = await post<Attempt>('/api/attempts', { exerciseId: others[Math.floor(Math.random() * others.length)] })
      localStorage.setItem(stored, next.id)
      setHealthy(false)
      setAttempt(next)
    } catch (e) {
      setFailure((e as Error).message)
    } finally {
      starting.current = false
    }
  }, [stored, real])

  const again = async () => {
    if (attempt?.status === 'active') await post(`/api/attempts/${attempt.id}/abandon`)
    await start(attempt?.exerciseId)
  }

  return { name, real, attempt, healthy, failure, loaded, start, again }
}

type Server = ReturnType<typeof useServer>

export default function NightPage() {
  const { prefs, set } = usePrefs()
  const [able] = useState(hardware)
  const [anyway, setAnyway] = useState(false)
  const plain = prefs.nightView === 'plain' || (!able && !anyway)
  const [open, setOpen] = useState('')
  // The list of real servers never changes, so these hooks run in the same order every time.
  // oxlint-disable-next-line react-hooks/rules-of-hooks
  const servers = realMachines.map((machine) => useServer(machine, open === machine.name))
  const shown = servers.find((s) => s.name === open)

  const openTerminal = (name: string) => {
    const server = servers.find((s) => s.name === name)
    if (!server?.loaded) return
    setOpen(name)
    if (!server.attempt) void server.start()
  }

  const desk = shown && <Desk key={shown.name} server={shown} close={() => setOpen('')} />

  if (plain) {
    return (
      <Page title="The office at night" subtitle="The same servers as a list."
        actions={<Button variant="secondary" size="sm" onClick={() => { set({ nightView: 'scene' }); setAnyway(true) }}>Show the office</Button>}>
        {!able && <p className="note mb-5">This browser is not drawing 3D with a graphics card, so the office would be slow. The list does everything the office does.</p>}
        <table className="w-full border-collapse">
          <thead><tr className="label border-b border-ink text-left"><th className="py-1">Server</th><th>What it does</th><th>State</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {machines.map(({ name, job }) => {
              const server = servers.find((s) => s.name === name)
              return (
                <tr key={name} className={cn('border-b border-line', !server && 'text-muted')}>
                  <th scope="row" className={cn('py-2 text-left font-mono', !server && 'font-normal')}>{name}</th>
                  <td>{job}</td>
                  {server ? (
                    <>
                      <td className={server.healthy ? 'text-good' : 'text-warn'}>
                        {server.healthy ? <Check size={16} aria-hidden className="mr-1 inline" /> : <TriangleAlert size={16} aria-hidden className="mr-1 inline" />}
                        {capital(server.healthy ? server.real.well : server.real.trouble)}
                      </td>
                      <td className="text-right"><Button size="sm" aria-label={`Open the terminal of ${name}`} onClick={() => openTerminal(name)}>Open terminal</Button></td>
                    </>
                  ) : <><td>Quiet</td><td /></>}
                </tr>
              )
            })}
          </tbody>
        </table>
        {desk && <div className="mt-6 h-[38rem] border border-line">{desk}</div>}
      </Page>
    )
  }

  return <Office servers={servers} open={open} onOpen={openTerminal} onPlain={() => set({ nightView: 'plain' })}
    still={prefs.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches} drawer={desk} />
}

const capital = (text: string) => text[0].toUpperCase() + text.slice(1)

function headline(servers: Server[]) {
  const down = servers.filter((s) => !s.healthy)
  if (down.length === 0) return 'Everything is answering. It is raining.'
  if (down.length === 1) return `One alert: ${down[0].real.thing} on ${down[0].name}.`
  return `${down.length} alerts: ${down.map((s) => s.name).join(' and ')}.`
}

function Office({ servers, open, still, drawer, onOpen, onPlain }: {
  servers: Server[]; open: string; still: boolean; drawer: React.ReactNode; onOpen: (name: string) => void; onPlain: () => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const labels = useRef<Record<string, HTMLButtonElement | null>>({})
  const side = useRef<HTMLDivElement>(null)
  const scene = useRef<NightScene>(undefined)
  const [ready, setReady] = useState(false)
  const [failure, setFailure] = useState('')
  const [over, setOver] = useState<string>()
  const [at, setAt] = useState<ViewName>('overview')
  const healthy = Object.fromEntries(servers.map((s) => [s.name, s.healthy]))
  const allWell = servers.every((s) => s.healthy)
  // The scene is built once and calls whatever these are now.
  const latest = useRef({ healthy, still, onOpen })
  latest.current = { healthy, still, onOpen }
  const go = (name: ViewName) => { setAt(name); scene.current?.view(name) }
  const views: [ViewName, string][] = [['overview', 'Whole floor'], ['servers', 'Server room'],
    ...realMachines.map((m): [ViewName, string] => [m.name, m.name]), ['desk', 'On-call desk'], ['window', 'Window']]

  useEffect(() => {
    let gone = false
    void import('../night/scene').then(({ createNightScene }) => {
      if (gone) return
      scene.current = createNightScene(host.current!, {
        healthy: latest.current.healthy,
        still: latest.current.still,
        onSelect: (name) => { latest.current.onOpen(name); setAt(name); scene.current?.view(name) },
        onHover: setOver,
        onLabel: (name, x, y, visible) => {
          const tag = labels.current[name]
          if (!tag) return
          tag.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%)`
          tag.style.visibility = visible ? 'visible' : 'hidden'
        },
      })
      setReady(true)
    }).catch((e: Error) => { if (!gone) setFailure(e.message) })
    return () => {
      gone = true
      scene.current?.dispose()
      scene.current = undefined
    }
  }, [])

  const health = JSON.stringify(healthy)
  useEffect(() => {
    for (const [name, well] of Object.entries(latest.current.healthy)) scene.current?.health(name, well)
  }, [health, ready])
  useEffect(() => scene.current?.still(still), [still, ready])
  useEffect(() => {
    const wide = window.innerWidth >= 768
    scene.current?.cover(open && wide ? side.current?.offsetWidth ?? 0 : 0)
  }, [open, ready])

  // It fills what is left of the window under the header, and under a notice if one is showing.
  const main = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const fit = () => { if (main.current) main.current.style.height = `${Math.max(520, window.innerHeight - main.current.getBoundingClientRect().top - window.scrollY)}px` }
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(document.body)
    window.addEventListener('resize', fit)
    return () => { watch.disconnect(); window.removeEventListener('resize', fit) }
  }, [])

  return (
    <main ref={main} id="main" data-lenis-prevent className="relative overflow-hidden bg-[#0a0f19]">
      <div ref={host} tabIndex={0} aria-label="The office at night. Arrow keys move, Q and E turn, plus and minus zoom, Enter opens a server that needs you."
        className="absolute inset-0 outline-offset-[-3px]" />
      {!ready && !failure && <p className="delayed absolute inset-0 grid place-items-center font-serif text-[#aab3bf] italic">Switching the lights on…</p>}
      {failure && <div className="absolute inset-x-5 top-5"><Alert>{failure}</Alert><Button size="sm" variant="secondary" className="mt-2" onClick={onPlain}>Use the plain view</Button></div>}

      {servers.map((s) => (
        <button key={s.name} ref={(tag) => { labels.current[s.name] = tag }} type="button" onClick={() => { onOpen(s.name); go(s.name) }}
          className={cn('invisible absolute top-0 left-0 cursor-pointer border bg-surface/90 px-2.5 py-1 text-left text-sm whitespace-nowrap', s.healthy ? 'border-good/70' : 'border-warn', open && 'md:hidden')}>
          <span className="flex items-center gap-1.5 font-semibold">
            {s.healthy ? <Check size={14} strokeWidth={3} aria-hidden className="text-good" /> : <TriangleAlert size={14} aria-hidden className="text-warn" />}
            {s.name} is {s.healthy ? s.real.well : s.real.trouble}
          </span>
          {over === s.name && <span className="block text-muted">Open its terminal</span>}
        </button>
      ))}

      <header className={cn('pointer-events-none absolute top-4 left-4 border-l-3 bg-surface/85 py-2 pr-4 pl-3 sm:left-6', allWell ? 'border-good' : 'border-warn')}>
        <h1 className="font-serif text-xl leading-tight font-semibold">The office at night</h1>
        <p role="status" className="text-sm text-muted">{headline(servers)}</p>
      </header>

      <nav aria-label="Places to look" className="absolute bottom-4 left-4 flex max-w-[calc(100%-2rem)] flex-wrap items-center gap-x-1 border border-line bg-surface/85 px-1 sm:left-6">
        {views.map(([name, text]) => (
          <button key={name} type="button" aria-pressed={at === name} onClick={() => go(name)}
            className={cn('cursor-pointer border-b-2 px-2.5 py-1.5 text-sm font-semibold', at === name ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink')}>
            {text}
          </button>
        ))}
        <span aria-hidden className="mx-1 h-4 w-px bg-line" />
        <button type="button" onClick={onPlain} className="cursor-pointer px-2.5 py-1.5 text-sm text-muted hover:text-ink">Plain view</button>
      </nav>

      <div ref={side} className={cn('absolute inset-y-0 right-0 w-full border-l border-line bg-surface md:w-[min(44rem,52%)]', !open && 'invisible translate-x-full', 'transition-[translate] duration-200')}>
        {drawer}
      </div>
    </main>
  )
}

/** The panel for a real server: its ticket, its terminal and what to do once it works. */
function Desk({ server, close }: { server: Server; close: () => void }) {
  const { name, real, attempt, healthy, failure, again } = server
  const [busy, setBusy] = useState(false)
  const active = attempt?.status === 'active'

  return (
    <section aria-label={name} className="flex h-full min-h-0 flex-col" onKeyDown={(e) => { if (e.key === 'Escape' && !(e.target as Element).closest('.xterm')) close() }}>
      <header className="flex items-start gap-3 border-b border-line px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-serif text-lg leading-tight font-semibold"><span className="font-mono text-base">{name}</span> · {attempt?.title ?? 'Setting it up…'}</h2>
          <p role="status" className={cn('mt-0.5 flex items-center gap-1.5 text-sm font-semibold', healthy ? 'text-good' : 'text-warn')}>
            {healthy ? <Check size={14} strokeWidth={3} aria-hidden /> : <TriangleAlert size={14} aria-hidden />}
            {capital(healthy ? `${real.well} again` : real.trouble)}
            {attempt && !attempt.labId && <span className="font-normal text-muted">· simulated server</span>}
          </p>
        </div>
        <Button size="sm" variant="ghost" aria-label="Close the panel" onClick={close}><X size={18} /></Button>
      </header>
      <Alert>{failure}</Alert>
      {attempt && (
        <>
          <p className="reading max-h-36 shrink-0 overflow-y-auto border-b border-line px-4 py-3 text-[0.95rem]">{attempt.ticket}</p>
          <div className="min-h-0 flex-1">
            <Suspense fallback={<p className="delayed p-4 font-serif text-muted italic">Opening the terminal…</p>}>
              <Terminal key={attempt.id} attemptId={attempt.id} />
            </Suspense>
          </div>
          <footer className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-4 py-2.5 text-sm md:pr-44">
            <p className="min-w-0 flex-1 text-muted">
              {!active ? 'Written up and scored.' : healthy ? 'It works. Write up the cause to have it scored.' : 'The lights come back when what the ticket asks for works.'}
            </p>
            {!active ? <Button size="sm" disabled={busy} onClick={() => { setBusy(true); void again().finally(() => setBusy(false)) }}>Break it again</Button> : (
              <>
                <button type="button" className="link cursor-pointer" disabled={busy} onClick={() => { setBusy(true); void again().finally(() => setBusy(false)) }}>Try another fault</button>
                <Button asChild size="sm" variant={healthy ? 'primary' : 'secondary'}><Link to={`/attempts/${attempt.id}`}>{healthy ? 'Write it up' : 'Hints and notes'}</Link></Button>
              </>
            )}
          </footer>
        </>
      )}
    </section>
  )
}
