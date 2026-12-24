import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { jobs, rockyJobs, type Job, type Look, type Shown } from '../cases/datacenter/jobs'
import type { Spot } from '../cases/datacenter/place'
import { createDataCenter, type PlaceName } from '../cases/datacenter/scene'
import { check, FAILED, hall, openDoor, slide, atBay, toBin, atShelf, type Hall } from '../site/hall'
import { words as thingWords, type Thing } from '../cases/datacenter/hardware'
import { words as feedWords, type Thing as FeedThing } from '../cases/datacenter/feedroom'
import * as power from '../site/feed'
import { SoundLevels } from '../places/SoundLevels'
import SessionControls from '../components/SessionControls'
import { Desktop } from '../screens/Desktop'
import { Button } from '../components/ui'
import { post, request, type Attempt, type Lab } from '../lib/api'
import { preloaded } from '../lib/preload'
import { useFill } from '../lib/useFill'

const Terminal = preloaded(() => import('../components/Terminal'))
type Health = { status: string; healthy: boolean; ticket?: string }
const words: Record<Look, string> = { broken: 'Needs work', healthy: 'Healthy' }
const about = {
  hall: {
    jobs, real: false, title: 'The hosting hall', line: 'Ubuntu · three servers with a ticket',
    note: 'Each job is a server with something wrong. Walk to its rack, or open it here. The building is scenery, and the servers are the app’s simulated Ubuntu ones.',
  },
  basement: {
    jobs: rockyJobs, real: true, title: 'The basement', line: 'Rocky Linux · one job needs no VM',
    note: 'Each job is a server with something wrong. Walk to its cabinet, or open it here. These jobs run on your own Rocky Linux virtual machine. The firewall job on edge-01 also runs on a simulated server, so you can do that one without a VM.',
  },
}

const SAVED = 'veyralabs.case.hall.drive.v1'
function restore(): Hall {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVED) ?? '') as Hall
    if (saved.bays?.[FAILED.server]?.length === 4 && saved.shelf?.length === 3 && Array.isArray(saved.bin)) return saved
  } catch { /* nothing saved yet */ }
  return hall()
}

const FEED = 'veyralabs.case.hall.feed.v1'
function restoreFeed(): power.Feed {
  try {
    const saved = JSON.parse(localStorage.getItem(FEED) ?? '') as power.Feed
    if (saved.breakers?.B4 && saved.cords?.b && typeof saved.retrips === 'number') return saved
  } catch { /* nothing saved yet */ }
  return power.feed()
}
const work = (f: power.Feed, thing: FeedThing): power.Feed =>
  thing.is === 'key' ? power.takeKey(f) : thing.is === 'gate' ? power.gate(f) : thing.is === 'breaker' ? power.throwBreaker(f, thing.id)
    : thing.is === 'cord' ? power.cord(f, thing.side, thing.server) : thing.is === 'supply' ? power.supplySlot(f) : thing.is === 'spare' ? power.takeSpare(f) : power.giveBack(f)

/** One thing in the room, used. */
const touch = (site: Hall, thing: Thing): Hall =>
  thing.is === 'door' ? openDoor(site, !site.door) : thing.is === 'server' ? slide(site, thing.server)
    : thing.is === 'bay' ? atBay(site, thing.server, thing.bay, Date.now()) : thing.is === 'shelf' ? atShelf(site, thing.at) : toBin(site)

export default function DataCenterPage({ place }: { place: PlaceName }) {
  const { jobs, real, title, line, note } = about[place]
  const [labs, setLabs] = useState<Lab[]>()
  const [picked, setPicked] = useState('')
  const rocky = labs?.filter((l) => l.os === 'rocky')
  const lab = rocky?.find((l) => l.id === picked) ?? rocky?.[0]
  // Whether the VM gives each problem its own container. Unknown (undefined) while it is being asked.
  const [boxes, setBoxes] = useState<{ labId: string; on: boolean }>()
  const boxed = boxes && boxes.labId === lab?.id ? boxes.on : undefined
  const [approved, setApproved] = useState(false)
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
  const [site, setSite] = useState(restore)
  const [now, setNow] = useState(() => Date.now())
  const [feed, setFeed] = useState(restoreFeed)
  useEffect(() => { scene.current?.feed(feed); if (place === 'hall') localStorage.setItem(FEED, JSON.stringify(feed)) }, [feed, place])
  useEffect(() => { scene.current?.hardware(site); if (place === 'hall') localStorage.setItem(SAVED, JSON.stringify(site)) }, [site, place])
  // The check is read while a rebuild runs.
  useEffect(() => {
    if (open !== 'drive' && open !== 'desk') return
    const timer = window.setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  })

  /** The attempt a job's server shows: the one being worked on, or else the last one finished well. */
  const attemptOf = useCallback((job: Job) => {
    const mine = attempts.filter((a) => a.exerciseId === job.id && (!!a.labId === real || !!job.simulated && !a.labId))
    return mine.find((a) => a.status === 'active') ?? mine.find((a) => a.status === 'completed' && a.debrief?.card.resolved)
  }, [attempts, real])

  const reload = useCallback(() => request<Attempt[]>('/api/attempts').then(setAttempts, (e: Error) => setTrouble(e.message)), [])
  useEffect(() => { void reload() }, [reload])
  useEffect(() => {
    if (real) request<Lab[]>('/api/labs').then(setLabs, (e: Error) => setTrouble(e.message))
  }, [real])
  const labId = lab?.id
  useEffect(() => {
    if (!labId) return
    let current = true
    request<boolean>(`/api/labs/${labId}/boxes`).then((on) => current && setBoxes({ labId, on }), () => current && setBoxes({ labId, on: false }))
    return () => { current = false }
  }, [labId])

  // The simulated servers are asked how they are doing. A real VM is only known to be fixed once it is marked.
  useEffect(() => {
    const watched = jobs.flatMap((j) => attemptOf(j) ?? []).filter((a) => !a.labId)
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
  }, [attemptOf, jobs])

  const stateOf = useCallback((job: Job): Shown => {
    const attempt = attemptOf(job)
    if (!attempt) return { look: 'broken', line: job.look }
    const now = health[attempt.id]
    const healthy = attempt.status === 'completed' || !!now?.healthy
    return { look: healthy ? 'healthy' : 'broken', line: now?.ticket || (healthy ? 'Working.' : job.look) }
  }, [attemptOf, health])

  useEffect(() => {
    try {
      scene.current = createDataCenter(place, host.current!, { aim: setAim, use: (s) => s.kind === 'feed' ? setFeed((was) => work(was, s.thing)) : s.kind === 'thing' ? setSite((was) => touch(was, s.thing)) : setOpen(s.kind === 'job' ? s.id : 'desk'), locked: setLocked })
      scene.current.hardware(restore())
      scene.current.feed(restoreFeed())
      // For the headless playthrough only; left out of a release build.
      if (import.meta.env.DEV) (window as unknown as { __datacenter?: object }).__datacenter = scene.current
    } catch { setFailed(true) }
    return () => { scene.current?.dispose(); scene.current = undefined }
  }, [place])
  useEffect(() => { scene.current?.set(Object.fromEntries(jobs.map((j) => [j.id, stateOf(j)]))) }, [jobs, stateOf])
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

  const startJob = async (job: Job, onVm: boolean) => {
    setStarting(true)
    setTrouble('')
    try {
      await post<Attempt>('/api/attempts', onVm ? { exerciseId: job.id, labId: lab!.id, confirmed: approved || !!boxed } : { exerciseId: job.id })
      setApproved(false)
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
      {failed && <p className="absolute inset-x-5 top-5 border border-warn bg-surface p-4">This computer could not draw this room.</p>}
      <header className="pointer-events-none absolute top-4 left-4 border-l-3 border-warn bg-surface/85 py-2 pr-4 pl-3">
        <h1 className="font-serif text-lg font-semibold">{title}</h1>
        <p className="text-sm text-muted">{line}</p>
      </header>
      {!open && (
        <>
          <span aria-hidden className="pointer-events-none absolute top-1/2 left-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80" />
          {aim && <p className="pointer-events-none absolute bottom-12 left-1/2 w-max max-w-[92%] -translate-x-1/2 border border-line bg-surface/92 px-3 py-1.5 text-sm font-semibold"><kbd>E</kbd> {aim.kind === 'thing' ? thingWords(aim.thing, site) : aim.kind === 'feed' ? feedWords(aim.thing, feed) : aim.name}</p>}
          <p className="pointer-events-none absolute bottom-3 left-1/2 w-max max-w-[92%] -translate-x-1/2 bg-surface/80 px-3 py-1 text-sm text-muted">
            {locked ? 'W A S D walk · E use · Tab job list · Esc free the mouse' : 'Click to look around · Tab opens the job list'}
          </p>
          {site.hand && place === 'hall' && <p className="pointer-events-none absolute bottom-24 left-1/2 -translate-x-1/2 bg-surface/85 px-3 py-1 text-sm font-semibold text-warn">In your hand: {site.hand.size} drive</p>}
          {(feed.hand || feed.key) && place === 'hall' && <p className="pointer-events-none absolute bottom-32 left-1/2 -translate-x-1/2 bg-surface/85 px-3 py-1 text-sm font-semibold text-warn">You have: {[feed.key && 'the cage 2 key', feed.hand && `a ${feed.hand === 'new' ? 'spare' : 'failed'} power supply`].filter(Boolean).join(' and ')}</p>}
          <div className="absolute top-4 right-4 flex gap-2">
            <Button size="sm" onClick={() => setOpen('desk')}>Job list</Button>
            <SoundLevels change={(next) => scene.current?.sound(next)} />
          </div>
        </>
      )}
      {(open === 'desk' || open === 'brief') && (
        <section aria-label="Job list" className={`${sheet} w-[min(38rem,94%)]`}>
          <h2 className="font-serif text-xl font-semibold">Jobs on the floor</h2>
          <p className="text-sm text-muted">{note}</p>
          {real && rocky && !rocky.length && (
            <p className="note text-sm [--note:var(--warn)]">No Rocky Linux virtual machine is set up yet. <Link to="/settings" className="link">Set one up in Settings</Link>.</p>
          )}
          <div className="flex flex-col gap-1.5">
            {jobs.map((j) => (
              <button key={j.id} type="button" onClick={() => setOpen(j.id)} className="flex cursor-pointer justify-between gap-3 border border-line px-3 py-2 text-left text-sm hover:border-ink">
                <span><strong className="font-mono">{j.server}</strong> · {j.title}</span>
                <span className="shrink-0 text-muted">{words[stateOf(j).look]}</span>
              </button>
            ))}
            {place === 'hall' && (
              <button type="button" onClick={() => setOpen('drive')} className="flex cursor-pointer justify-between gap-3 border border-line px-3 py-2 text-left text-sm hover:border-ink">
                <span><strong className="font-mono">{FAILED.server}</strong> · A drive has failed (by hand)</span>
                <span className="shrink-0 text-muted">{check(site, Math.max(now, site.rebuilding ?? 0)).every((t) => t.ok) ? 'Healthy' : 'Needs work'}</span>
              </button>
            )}
            {place === 'hall' && (
              <button type="button" onClick={() => setOpen('power')} className="flex cursor-pointer justify-between gap-3 border border-line px-3 py-2 text-left text-sm hover:border-ink">
                <span><strong className="font-mono">cage 2</strong> · Power feed B is lost (by hand)</span>
                <span className="shrink-0 text-muted">{power.check(feed).every((t) => t.ok) ? 'Healthy' : 'Needs work'}</span>
              </button>
            )}
          </div>
          <Button onClick={() => setOpen(undefined)}>Walk the floor</Button>
        </section>
      )}
      {open === 'drive' && (
        <section aria-label="Drive job" className={`${sheet} w-[min(34rem,94%)]`}>
          <h2 className="font-serif text-xl font-semibold"><span className="font-mono">{FAILED.server}</span> · A drive has failed</h2>
          <p className="text-sm">Monitoring says bay {FAILED.bay + 1} of {FAILED.server} has failed. Its mirror is running on one drive. Swap the drive without touching a good one, send the old one back and leave the rack shut. The rack is in aisle B and spares are in the parts store.</p>
          {check(site, Math.max(now, site.rebuilding ?? 0)).map((t) => <p key={t.name} className="text-sm"><b className={t.ok ? 'text-ok' : 'text-warn'}>{t.ok ? 'Pass' : 'Fail'}</b> · {t.name}: {t.detail}</p>)}
          <div className="flex gap-2">
            <Button onClick={() => setOpen(undefined)}>Back to the floor</Button>
            <Button variant="secondary" onClick={() => setSite(hall())}>Start this job again</Button>
          </div>
        </section>
      )}
      {open === 'power' && (
        <section aria-label="Power job" className={`${sheet} w-[min(36rem,94%)]`}>
          <h2 className="font-serif text-xl font-semibold">Cage 2 · Power feed B is lost</h2>
          <p className="text-sm">A customer&rsquo;s three web servers are running on feed A alone. Find out why feed B is down, fix it and leave everything as you should. The cage key hangs in this room, the power room is through the service corridor at the far end of the floor, and spares are in the parts store.</p>
          <pre className="border border-line p-3 font-mono text-xs whitespace-pre-wrap">{'03:12  Board B, breaker B4 tripped: overcurrent\n03:14  B4 closed by night shift\n03:14  Board B, breaker B4 tripped: overcurrent\n03:15  Night shift: "left it off, something in cage 2"'}</pre>
          {power.check(feed).map((t) => <p key={t.name} className="text-sm"><b className={t.ok ? 'text-ok' : 'text-warn'}>{t.ok ? 'Pass' : 'Fail'}</b> · {t.name}: {t.detail}</p>)}
          <div className="flex gap-2">
            <Button onClick={() => setOpen(undefined)}>Back to the floor</Button>
            <Button variant="secondary" onClick={() => setFeed(power.feed())}>Start this job again</Button>
          </div>
        </section>
      )}
      {job && attempt && (
        <Desktop key={attempt.id} name={job.server} note={`${attempt.labId ? attempt.environment : `Simulated ${real ? 'Rocky' : 'Ubuntu'} server`} · ${words[stateOf(job).look]}`} close={() => setOpen(undefined)} programs={[
          { id: 'terminal', title: 'Terminal', dark: true, wide: true, body: (
            <div className="h-[19rem]">
              <Suspense fallback={<p className="p-4 font-serif text-muted italic">Opening the terminal…</p>}><Terminal attemptId={attempt.id} /></Suspense>
            </div>
          ) },
          { id: 'ticket', title: 'Ticket', body: (
            <>
              <p className="text-sm font-semibold">{job.title}</p>
              <p className="text-sm">{attempt.ticket}</p>
              <Link className="text-sm font-semibold text-[#14508c] underline" to={`/attempts/${attempt.id}`}>{attempt.status === 'completed' ? 'See how it was marked' : 'Explain the cause and get it marked'}</Link>
              {attempt.labId && <div className="flex gap-2" style={{ colorScheme: 'dark' }}><SessionControls size="sm" attempt={attempt} onChanged={() => void reload()} /></div>}
            </>
          ) },
        ]} />
      )}
      {job && !attempt && (
        <section aria-label={job.server} className={`${sheet} w-[min(34rem,94%)]`}>
          <header className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl font-semibold"><span className="font-mono">{job.server}</span> · {job.title}</h2>
              <p className="text-sm text-muted">{!real ? 'Simulated Ubuntu server' : job.simulated ? 'Simulated server, or your Rocky Linux VM' : 'Real Rocky Linux VM'} · {words[stateOf(job).look]}</p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => setOpen(undefined)}>Close</Button>
          </header>
          <p className="text-sm">{job.look}</p>
          {trouble && <p role="alert" className="text-sm text-warn">{trouble}</p>}
          {(!real || job.simulated) && <Button disabled={starting} onClick={() => void startJob(job, false)}>{starting ? 'Starting…' : real ? 'Start on a simulated server' : 'Start this job'}</Button>}
          {real && !job.simulated && rocky && !rocky.length && (
            <p className="note text-sm [--note:var(--warn)]">This job needs your own Rocky Linux virtual machine. <Link to="/settings" className="link">Set one up in Settings</Link>.</p>
          )}
          {real && lab && (
            <>
              {rocky!.length > 1 && (
                <label className="block text-sm font-semibold">Virtual machine
                  <select className="mt-1 font-normal" value={lab.id} disabled={starting} onChange={(e) => { setPicked(e.target.value); setApproved(false) }}>
                    {rocky!.map((l) => <option key={l.id} value={l.id}>{l.name} ({l.host})</option>)}
                  </select>
                </label>
              )}
              {boxed === undefined && <p className="text-sm text-muted">Checking {lab.name}…</p>}
              {boxed && <p className="text-sm">This job gets its own container on <b>{lab.name}</b>. The VM and its snapshots are not changed.</p>}
              {boxed === false && (
                <label className="note flex gap-3 text-sm [--note:var(--warn)]">
                  <input type="checkbox" checked={approved} disabled={starting} onChange={(e) => setApproved(e.target.checked)} />
                  <span>I approve changing <b>{lab.name}</b>. Veyra Labs will install a practice service and deliberately break it. Restoring later reverts the whole VM to its baseline snapshot.</span>
                </label>
              )}
              <Button disabled={starting || (!boxed && !approved)} onClick={() => void startJob(job, true)}>{starting ? 'Preparing the VM…' : job.simulated ? 'Start on your VM' : 'Start this job'}</Button>
            </>
          )}
        </section>
      )}
    </main>
  )
}
