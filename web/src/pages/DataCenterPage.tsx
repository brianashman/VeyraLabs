import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { jobs, type Job, type Look } from '../cases/datacenter/jobs'
import type { Shown, Spot } from '../cases/datacenter/place'
import { createDataCenter } from '../cases/datacenter/scene'
import { Button } from '../components/ui'
import { post, request, type Attempt } from '../lib/api'
import { preloaded } from '../lib/preload'
import { useFill } from '../lib/useFill'

const Terminal = preloaded(() => import('../components/Terminal'))
type Health = { status: string; healthy: boolean; ticket?: string }
const words: Record<Look, string> = { idle: 'Not started', broken: 'Needs work', healthy: 'Healthy' }

export default function DataCenterPage() {
  const host = useRef<HTMLDivElement>(null)
  const main = useFill()
  const scene = useRef<ReturnType<typeof createDataCenter>>(undefined)
  const [open, setOpen] = useState<string | undefined>('brief')
  const [aim, setAim] = useState<Spot>()
  const [locked, setLocked] = useState(false)
  const [failed, setFailed] = useState(false)
  const [attempts, setAttempts] = useState<Attempt[]>([])
  const [health, setHealth] = useState<Record<string, Health>>({})
  const [trouble, setTrouble] = useState('')
  const [starting, setStarting] = useState(false)

  /** The attempt a job's server shows: the one being worked on, or else the last one finished well. */
  const attemptOf = useCallback((job: Job) => {
    const mine = attempts.filter((a) => a.exerciseId === job.id && !a.labId)
    return mine.find((a) => a.status === 'active') ?? mine.find((a) => a.status === 'completed' && a.debrief?.card.resolved)
  }, [attempts])

  const reload = useCallback(() => request<Attempt[]>('/api/attempts').then(setAttempts, (e: Error) => setTrouble(e.message)), [])
  useEffect(() => { void reload() }, [reload])

  // The simulated servers are asked how they are doing.
  useEffect(() => {
    const watched = jobs.flatMap((j) => attemptOf(j) ?? [])
    if (!watched.length) return
    let gone = false, timer = 0
    const ask = async () => {
      const found = await Promise.all(watched.map((a) => request<Health>(`/api/attempts/${a.id}/health`).then((h) => [a.id, h] as const, () => undefined)))
      if (gone) return
      setHealth(Object.fromEntries(found.flatMap((f) => f ? [f] : [])))
      timer = window.setTimeout(ask, 2000)
    }
    void ask()
    return () => { gone = true; clearTimeout(timer) }
  }, [attemptOf])

  const stateOf = useCallback((job: Job): Shown => {
    const attempt = attemptOf(job)
    if (!attempt) return { look: 'idle', line: job.title }
    const now = health[attempt.id]
    const healthy = attempt.status === 'completed' || !!now?.healthy
    return { look: healthy ? 'healthy' : 'broken', line: now?.ticket || (healthy ? 'Working.' : job.look) }
  }, [attemptOf, health])

  useEffect(() => {
    try {
      scene.current = createDataCenter(host.current!, { aim: setAim, use: (s) => setOpen(s.kind === 'job' ? s.id : 'desk'), locked: setLocked })
      // For the headless playthrough only; left out of a release build.
      if (import.meta.env.DEV) (window as unknown as { __datacenter?: object }).__datacenter = scene.current
    } catch { setFailed(true) }
    return () => { scene.current?.dispose(); scene.current = undefined }
  }, [])
  useEffect(() => { scene.current?.set(Object.fromEntries(jobs.map((j) => [j.id, stateOf(j)]))) }, [stateOf])
  useEffect(() => { scene.current?.pause(!!open) }, [open])
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || (e.target as Element).closest?.('.xterm')) return
      if (e.key === 'Escape') setOpen(undefined)
      else if (e.key === 'Tab' && !open) { e.preventDefault(); setOpen('desk') }
    }
    window.addEventListener('keydown', press, true)
    return () => window.removeEventListener('keydown', press, true)
  }, [open])

  const startJob = async (job: Job) => {
    setStarting(true)
    setTrouble('')
    try {
      await post<Attempt>('/api/attempts', { exerciseId: job.id })
      await reload()
    } catch (e) {
      setTrouble((e as Error).message)
    }
    setStarting(false)
  }

  const job = jobs.find((j) => j.id === open)
  const attempt = job && attemptOf(job)
  const sheet = 'absolute top-1/2 left-1/2 flex max-h-[88%] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 overflow-y-auto border border-line bg-surface p-5'

  return (
    <main ref={main} id="main" data-lenis-prevent className="relative overflow-hidden bg-[#0d121b]">
      <div ref={host} className="absolute inset-0" />
      {failed && <p className="absolute inset-x-5 top-5 border border-warn bg-surface p-4">This computer could not draw the 3D hall.</p>}
      <header className="pointer-events-none absolute top-4 left-4 border-l-3 border-warn bg-surface/85 py-2 pr-4 pl-3">
        <h1 className="font-serif text-lg font-semibold">The hosting hall</h1>
        <p className="text-sm text-muted">Ubuntu · three servers with a ticket</p>
      </header>
      {!open && (
        <>
          <span aria-hidden className="pointer-events-none absolute top-1/2 left-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80" />
          {aim && <p className="pointer-events-none absolute bottom-12 left-1/2 w-max max-w-[92%] -translate-x-1/2 border border-line bg-surface/92 px-3 py-1.5 text-sm font-semibold"><kbd>E</kbd> {aim.name}</p>}
          <p className="pointer-events-none absolute bottom-3 left-1/2 w-max max-w-[92%] -translate-x-1/2 bg-surface/80 px-3 py-1 text-sm text-muted">
            {locked ? 'W A S D walk · E use · Tab job list · Esc free the mouse' : 'Click to look around · Tab opens the job list'}
          </p>
          <Button size="sm" className="absolute top-4 right-4" onClick={() => setOpen('desk')}>Job list</Button>
        </>
      )}
      {(open === 'desk' || open === 'brief') && (
        <section aria-label="Job list" className={`${sheet} w-[min(38rem,94%)]`}>
          <h2 className="font-serif text-xl font-semibold">Jobs on the floor</h2>
          <p className="text-sm text-muted">Each job is a server with something wrong. Walk to its rack, or open it here. The building is scenery, and the servers are the app’s simulated Ubuntu ones.</p>
          <div className="flex flex-col gap-1.5">
            {jobs.map((j) => (
              <button key={j.id} type="button" onClick={() => setOpen(j.id)} className="flex cursor-pointer justify-between gap-3 border border-line px-3 py-2 text-left text-sm hover:border-ink">
                <span><strong className="font-mono">{j.server}</strong> · {j.title}</span>
                <span className="shrink-0 text-muted">{words[stateOf(j).look]}</span>
              </button>
            ))}
          </div>
          <Button onClick={() => setOpen(undefined)}>Walk the floor</Button>
        </section>
      )}
      {job && (
        <section aria-label={job.server} className={`${sheet} ${attempt ? 'h-[88%] w-[min(58rem,96%)]' : 'w-[min(34rem,94%)]'}`}>
          <header className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl font-semibold"><span className="font-mono">{job.server}</span> · {job.title}</h2>
              <p className="text-sm text-muted">Simulated Ubuntu server · {words[stateOf(job).look]}</p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => setOpen(undefined)}>Close</Button>
          </header>
          {attempt ? <p className="text-sm">{attempt.ticket}</p> : <p className="text-sm">{job.look}</p>}
          {trouble && <p role="alert" className="text-sm text-warn">{trouble}</p>}
          {!attempt && <Button disabled={starting} onClick={() => void startJob(job)}>{starting ? 'Starting…' : 'Start this job'}</Button>}
          {attempt && (
            <div className="min-h-64 flex-1">
              <Suspense fallback={<p className="p-4 font-serif text-muted italic">Opening the terminal…</p>}><Terminal key={attempt.id} attemptId={attempt.id} /></Suspense>
            </div>
          )}
          {attempt && <Link className="link text-sm font-semibold" to={`/attempts/${attempt.id}`}>{attempt.status === 'completed' ? 'See how it was marked' : 'Explain the cause and get it marked'}</Link>}
        </section>
      )}
    </main>
  )
}
