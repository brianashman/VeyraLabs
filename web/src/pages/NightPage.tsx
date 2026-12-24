import { Check, TriangleAlert, X } from 'lucide-react'
import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Alert, Button, Page, cn } from '../components/ui'
import { post, request, type Attempt } from '../lib/api'
import { preloaded } from '../lib/preload'
import { usePrefs } from '../lib/prefs'
import type { NightScene, ViewName } from '../night/scene'

const Terminal = preloaded(() => import('../components/Terminal'))

/** Faults that all leave the inventory service on web-01 not answering. */
const faults = ['inventory-offline', 'inventory-port-taken', 'inventory-override', 'inventory-environment-file']
const stored = 'veyralabs.night'

const views: [ViewName, string][] = [['overview', 'Whole floor'], ['servers', 'Server room'], ['rack', 'web-01'], ['desk', 'On-call desk'], ['window', 'Window']]

/** Whether this computer draws 3D with its graphics card. In software the scene would crawl. */
function hardware() {
  const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return !!gl
}

/** The attempt behind web-01, and whether its service answers right now. */
function useServer(watching: boolean) {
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
  }, [])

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
  /** Breaks web-01 in a new way. */
  const start = useCallback(async (previous?: string) => {
    if (starting.current) return
    starting.current = true
    setFailure('')
    try {
      const others = faults.filter((f) => f !== previous)
      const next = await post<Attempt>('/api/attempts', { exerciseId: others[Math.floor(Math.random() * others.length)] })
      localStorage.setItem(stored, next.id)
      setHealthy(false)
      setAttempt(next)
    } catch (e) {
      setFailure((e as Error).message)
    } finally {
      starting.current = false
    }
  }, [])

  const again = async () => {
    if (attempt?.status === 'active') await post(`/api/attempts/${attempt.id}/abandon`)
    await start(attempt?.exerciseId)
  }

  return { attempt, healthy, failure, loaded, start, again }
}

export default function NightPage() {
  const { prefs, set } = usePrefs()
  const [able] = useState(hardware)
  const [anyway, setAnyway] = useState(false)
  const plain = prefs.nightView === 'plain' || (!able && !anyway)
  const [open, setOpen] = useState(false)
  const server = useServer(open)
  const { attempt, healthy, loaded, start } = server

  const openTerminal = useCallback(() => {
    if (!loaded) return
    setOpen(true)
    if (!attempt) void start()
  }, [loaded, attempt, start])

  const status = healthy ? 'web-01 is answering' : 'web-01 is not answering'

  if (plain) {
    return (
      <Page title="The office at night" subtitle="The same servers as a list."
        actions={<Button variant="secondary" size="sm" onClick={() => { set({ nightView: 'scene' }); setAnyway(true) }}>Show the office</Button>}>
        {!able && <p className="note mb-5">This browser is not drawing 3D with a graphics card, so the office would be slow. The list does everything the office does.</p>}
        <table className="w-full border-collapse">
          <thead><tr className="label border-b border-ink text-left"><th className="py-1">Server</th><th>What it does</th><th>State</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            <tr className="border-b border-line">
              <th scope="row" className="py-2 text-left font-mono">web-01</th><td>Inventory service</td>
              <td className={healthy ? 'text-good' : 'text-warn'}>{healthy ? <Check size={16} aria-hidden className="mr-1 inline" /> : <TriangleAlert size={16} aria-hidden className="mr-1 inline" />}{healthy ? 'Answering' : 'Not answering'}</td>
              <td className="text-right"><Button size="sm" onClick={openTerminal}>Open terminal</Button></td>
            </tr>
            {[['db-01', 'Database'], ['files-01', 'Shared folders'], ['dns-01', 'Names'], ['backup-01', 'Nightly backups']].map(([name, what]) => (
              <tr key={name} className="border-b border-line text-muted">
                <th scope="row" className="py-2 text-left font-mono font-normal">{name}</th><td>{what}</td><td>Quiet</td><td />
              </tr>
            ))}
          </tbody>
        </table>
        {open && <div className="mt-6 h-[38rem] border border-line"><Desk server={server} close={() => setOpen(false)} /></div>}
      </Page>
    )
  }

  return <Office healthy={healthy} open={open} status={status} onOpen={openTerminal} onPlain={() => set({ nightView: 'plain' })}
    still={prefs.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches}
    drawer={open && <Desk server={server} close={() => setOpen(false)} />} />
}

function Office({ healthy, open, status, still, drawer, onOpen, onPlain }: {
  healthy: boolean; open: boolean; status: string; still: boolean; drawer: React.ReactNode; onOpen: () => void; onPlain: () => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const label = useRef<HTMLButtonElement>(null)
  const side = useRef<HTMLDivElement>(null)
  const scene = useRef<NightScene>(undefined)
  const [ready, setReady] = useState(false)
  const [failure, setFailure] = useState('')
  const [over, setOver] = useState(false)
  const [at, setAt] = useState<ViewName>('overview')
  // The scene is built once and calls whatever these are now.
  const latest = useRef({ healthy, still, onOpen })
  latest.current = { healthy, still, onOpen }
  const go = (name: ViewName) => { setAt(name); scene.current?.view(name) }

  useEffect(() => {
    let gone = false
    void import('../night/scene').then(({ createNightScene }) => {
      if (gone) return
      scene.current = createNightScene(host.current!, {
        healthy: latest.current.healthy,
        still: latest.current.still,
        onSelect: () => { latest.current.onOpen(); setAt('rack'); scene.current?.view('rack') },
        onHover: setOver,
        onLabel: (x, y, visible) => {
          const tag = label.current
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

  useEffect(() => scene.current?.health(healthy), [healthy, ready])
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
      <div ref={host} tabIndex={0} aria-label="The office at night. Arrow keys move, Q and E turn, plus and minus zoom, Enter opens web-01."
        className="absolute inset-0 outline-offset-[-3px]" />
      {!ready && !failure && <p className="delayed absolute inset-0 grid place-items-center font-serif text-[#aab3bf] italic">Switching the lights on…</p>}
      {failure && <div className="absolute inset-x-5 top-5"><Alert>{failure}</Alert><Button size="sm" variant="secondary" className="mt-2" onClick={onPlain}>Use the plain view</Button></div>}

      <button ref={label} type="button" onClick={() => { onOpen(); go('rack') }}
        className={cn('invisible absolute top-0 left-0 cursor-pointer border bg-surface/90 px-2.5 py-1 text-left text-sm whitespace-nowrap', healthy ? 'border-good/70' : 'border-warn', open && 'md:hidden')}>
        <span className="flex items-center gap-1.5 font-semibold">
          {healthy ? <Check size={14} strokeWidth={3} aria-hidden className="text-good" /> : <TriangleAlert size={14} aria-hidden className="text-warn" />}
          {status}
        </span>
        {over && <span className="block text-muted">Open its terminal</span>}
      </button>

      <header className={cn('pointer-events-none absolute top-4 left-4 border-l-3 bg-surface/85 py-2 pr-4 pl-3 sm:left-6', healthy ? 'border-good' : 'border-warn')}>
        <h1 className="font-serif text-xl leading-tight font-semibold">The office at night</h1>
        <p role="status" className="text-sm text-muted">{healthy ? 'Everything is answering. It is raining.' : 'One alert: the inventory service on web-01.'}</p>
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

/** The panel for web-01: its ticket, its terminal and what to do once it works. */
function Desk({ server, close }: { server: ReturnType<typeof useServer>; close: () => void }) {
  const { attempt, healthy, failure, again } = server
  const [busy, setBusy] = useState(false)
  const active = attempt?.status === 'active'

  return (
    <section aria-label="web-01" className="flex h-full min-h-0 flex-col" onKeyDown={(e) => { if (e.key === 'Escape' && !(e.target as Element).closest('.xterm')) close() }}>
      <header className="flex items-start gap-3 border-b border-line px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-serif text-lg leading-tight font-semibold"><span className="font-mono text-base">web-01</span> · {attempt?.title ?? 'Setting it up…'}</h2>
          <p role="status" className={cn('mt-0.5 flex items-center gap-1.5 text-sm font-semibold', healthy ? 'text-good' : 'text-warn')}>
            {healthy ? <Check size={14} strokeWidth={3} aria-hidden /> : <TriangleAlert size={14} aria-hidden />}
            {healthy ? 'Answering again' : 'Not answering'}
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
              {!active ? 'Written up and scored.' : healthy ? 'It works. Write up the cause to have it scored.' : 'The lights come back when the service answers, now and after a reboot.'}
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
