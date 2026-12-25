import { Aimed, useAim } from '../places/aim'
import { keyName, keyOf, everyBeat, roomKeys, pause } from '../places/feel'
import { screen, useScreen } from '../places/screen'
import { dev } from '../lib/dev'
import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { jobs, rockyJobs, type Job, type Look, type Shown } from '../cases/datacenter/jobs'
import type { Spot } from '../cases/datacenter/place'
import { createDataCenter, type PlaceName } from '../cases/datacenter/scene'
import { step as driveStep, check, FAILED, hall, HINTS as DRIVE_HINTS, leadOf, type Hall } from '../site/hall'
import { inHand, items } from '../cases/datacenter/items'
import { prompt } from '../places/hands'
import * as power from '../site/feed'
import * as shift from '../site/night'
import { CALLS } from '../site/night-texts'
import { Desk, Dial, HINTS as NIGHT_HINTS, Manual, Note, Ringing, ShiftEnd } from '../cases/datacenter/NightSheets'
import { papers } from '../site/night-notes'
import { Help } from '../places/Help'
import { Phone as WorkPhone } from '../places/Phone'
import { PhoneButton } from '../places/PhoneShell'
import { ride } from '../places/ride'
import SessionControls from '../components/SessionControls'
import { Desktop } from '../screens/Desktop'
import { Button, NoRoom } from '../components/ui'
import { JobHelp } from '../components/JobHelp'
import { post, request, type Attempt, type Lab } from '../lib/api'
import { preloaded } from '../lib/preload'
import { useFill } from '../lib/useFill'
import { reached } from '../places/progress'
import { Hud, RoomMenu, TaskCard, PromptLine } from '../places/ui'
import Arrival from '../places/Arrival'

const Terminal = preloaded(() => import('../components/Terminal'))
type Health = { status: string; healthy: boolean; ticket?: string; broke?: string[] }
/** On the work phone, which is for the whole floor: how to get to one job and its own hints. */
const floorHints = {
  hall: ['Press Tab for the list of jobs, and open one marked Needs work to read what is wrong.', 'For a job on a server, walk to it and use it (E). The ticket and its own hints are beside the terminal.', 'The jobs done by hand (files-02 and cage 2) have their hints on their page in the job list.'],
  basement: ['Press Tab for the list of jobs, and open one marked Needs work to read what is wrong.', 'Then walk to that server and use it (E). The ticket and its own hints are beside the terminal.'],
}
/** What a step by hand has just broken for good, in words, or nothing. */
function harm(before: Held, next: Held) {
  if (leadOf(next.drive).drops > leadOf(before.drive).drops) return 'The network plug pulled out of files-02 on its rails. The file share is down until the lead is back in.'
  if (next.drive.lost && !before.drive.lost) return 'files-02 has lost data. In a mirror of two, once one drive has failed the other holds the only copy, and that one came out.'
  if (next.feed.dropped && !before.feed.dropped) return 'A customer server has gone down: it lost both its power feeds. Each server has two so that one can fail. Restore one, then the other.'
  if (next.feed.retrips > before.feed.retrips) return 'The breaker tripped again as you closed it. The fault is still connected: find it and unplug it first.'
  return ''
}
type Held = Pick<NonNullable<ReturnType<ReturnType<typeof createDataCenter>['held']>>, 'drive' | 'feed'>
const words: Record<Look, string> = { broken: 'Needs work', healthy: 'Healthy' }
const about = {
  hall: {
    jobs, real: false, title: 'Tidewater Colocation', line: 'Ubuntu · three servers with a ticket',
    note: 'Each job is a server with something wrong. Walk to its rack, or open it here. The building is scenery, and the servers are the app’s simulated Ubuntu ones.',
  },
  basement: {
    jobs: rockyJobs, real: true, title: 'Wren House Lower Ground', line: 'Rocky Linux · one job needs no VM',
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
const NIGHT = 'veyralabs.case.hall.night.v1', PLAYED = 'veyralabs.case.hall.night.played'
/** A different night from the last one started. */
function nextNight() {
  const n = Number(localStorage.getItem(PLAYED) ?? 0) || 0
  localStorage.setItem(PLAYED, String(n + 1))
  return shift.start(shift.KINDS[n % shift.KINDS.length])
}
type Saved = { state: shift.State; calm: shift.State }
function restoreNight(): Saved | null {
  try {
    const saved = JSON.parse(localStorage.getItem(NIGHT) ?? '') as Saved
    if (saved.state?.night?.trust && saved.calm?.night?.trust) return saved
  } catch { /* no shift running */ }
  return null
}

// Only the words are needed here; the moving parts are made with the room.
const things = items()

const walk = (job: Job) => `Walk to ${job.server} and use it (E). ${job.look}`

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
  const [asked] = useSearchParams()
  const navigate = useNavigate()
  // The job on a server that was picked, here or on the Places page. It is walked to: only somebody standing at the
  // server gets its screen, so coming in or coming back always starts in the room.
  const [sentTo, setSentTo] = useState(() => jobs.find((j) => j.id === asked.get('job')))
  const [open, setOpen] = useState<string | undefined>(() => sentTo ? undefined : asked.get('job') ?? 'brief')
  const aim = useAim<Spot>()
  const [locked, setLocked] = useState(false)
  const [failed, setFailed] = useState(false)
  const [attempts, setAttempts] = useState<Attempt[]>([])
  const [health, setHealth] = useState<Record<string, Health>>({})
  const [trouble, setTrouble] = useState('')
  const [starting, setStarting] = useState(false)
  // Where the room cannot be drawn there is nothing to walk through, and the job opens at once.
  const walkTo = (j: Job) => { setSentTo(j); setOpen(failed ? j.id : undefined) }
  useEffect(() => { if (failed) setOpen((was) => was ?? sentTo?.id ?? 'brief') }, [failed, sentTo])
  const [site, setSite] = useState(restore)
  const [now, setNow] = useState(() => Date.now())
  const [feed, setFeed] = useState(restoreFeed)
  const [said, setSaid] = useState('')
  const [paper, setPaper] = useState('')
  const [typed, setTyped] = useState<string[]>(['Type man for what this console can do.'])
  const [night, setNight] = useState(() => place === 'hall' ? restoreNight() : null)
  /** Keeps the newest state, and remembers it as a place to come back to when nothing is urgent. */
  const keep = useCallback((next: (was: shift.State) => shift.State) => setNight((was) => {
    if (!was) return was
    const state = next(was.state)
    return { state, calm: shift.calm(state) ? state : was.calm }
  }), [])
  // A call you place yourself opens at once.
  const dial = (next: shift.State) => {
    const placed = next.night.ringing
    keep(() => next)
    if (placed && placed !== night?.state.night.ringing && (placed === 'c_38' || placed === 'c_43' || placed === 'c_13')) setOpen('phone')
  }
  const running = !!night && night.state.night.ended === 'no'
  // The night waits while the manual or a note is read. On any other screen only its clock does.
  const waiting = open === 'manual' || open === 'note' || open === 'brief'
  useScreen(!!open)
  const onPhone = useRef(false)
  useEffect(() => { onPhone.current = open === 'phone' }, [open])
  // For the headless playthrough only: lets the night run on without waiting for it.
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __skip?: (n: number) => void }).__skip = (n) => keep((was) => { let s = was; for (let i = 0; i < n; i++) s = shift.tick(s); return s })
  }, [keep])
  useEffect(() => {
    if (!running || waiting) return
    return everyBeat(() => keep((was) => shift.tick(was, screen.up, onPhone.current)))
  }, [running, waiting, keep])
  useEffect(() => {
    if (night) localStorage.setItem(NIGHT, JSON.stringify(night))
    else localStorage.removeItem(NIGHT)
  }, [night])
  const ended = !!night && night.state.night.ended !== 'no'
  const last = useRef(night)
  useEffect(() => { last.current = night })
  useEffect(() => dev<shift.State | undefined>('night', { get: () => last.current?.state, set: (next) => keep((was) => next(was) ?? was), rules: () => import('../site/night') }), [keep])
  useEffect(() => {
    if (!ended) return
    if (last.current && shift.solved(last.current.state)) reached('hall-shift', 'done')
    setOpen('report')
    if (last.current) shift.keepBehind(last.current.state)
  }, [ended])
  // While a shift runs, the room shows the shift's drives and power.
  const room = night ? { drive: night.state.drive, feed: night.state.feed, now: night.state.night.t * 1000, dark: shift.dark(night.state.feed), warn: night.state.night.load > shift.LIMIT, tagged: night.state.night.tagged,
    screen: { time: shift.clock(night.state.night.t), trace: night.state.night.trace, ringing: !!night.state.night.ringing, board: shift.board(night.state),
      lines: night.state.night.log.filter((l) => !l.you).slice(-4).map((l) => `${shift.clock(l.t)}  ${l.text}`) } } : null
  const held = room ?? { drive: site, feed }
  // A call rings at the desk and buzzes in your pocket until it is answered.
  const ringing = !!room?.screen.ringing && open !== 'phone'
  useEffect(() => {
    if (!ringing) return
    const ring = () => { if (pause.held) return; scene.current?.heard('phone', [7.4, 0.85, 4.15]); scene.current?.heard('buzz') }
    ring()
    const timer = window.setInterval(ring, 4500)
    return () => clearInterval(timer)
  }, [ringing])
  // Faults can be found by ear: a dying drive knocks where it is, an overloaded board warns at the board, a trip bangs.
  const clicking = !!night && running && night.state.night.health <= 35 && night.state.night.health > 0
  const overload = !!night && running && night.state.night.load > shift.LIMIT
  const failing = !!night && running && night.state.night.health <= 15 && night.state.night.health > 0 && night.state.night.kind !== 'overload'
  useEffect(() => {
    if (!clicking && !overload) return
    const timer = window.setInterval(() => {
      if (pause.held) return
      if (clicking) scene.current?.heard('click', [5.25, 1, -2.17])
      if (overload) scene.current?.heard('alarm', [-12.9, 1.6, -18.1])
      if (failing) scene.current?.heard('alarm', [5.25, 1.4, -2.17])
    }, 5000)
    return () => clearInterval(timer)
  }, [clicking, overload, failing])
  const trips = room ? Object.values(room.feed.breakers).filter((b) => b === 'tripped').length + room.feed.retrips : 0, tripped = useRef(trips)
  useEffect(() => {
    if (trips > tripped.current) scene.current?.heard('trip', [-12.9, 1.35, -16])
    tripped.current = trips
  }, [trips])
  // Losing the cage is heard: the breaker, an alarm, and the fans there winding down.
  const cut = !!room?.dark, wasCut = useRef(cut)
  useEffect(() => {
    const room3d = scene.current
    room3d?.silence((at) => cut && at[0] > 2 && at[2] > -12)
    if (cut !== wasCut.current) {
      room3d?.heard(cut ? 'dark' : 'trip', [3.7, 1.6, -7.4])
      if (cut) room3d?.heard('relay', [3.7, 3.4, -8.6])
      wasCut.current = cut
    }
  }, [cut])
  const inRoom = useRef(room)
  useEffect(() => { inRoom.current = room })
  useEffect(() => {
    scene.current?.shift(room ?? { drive: site, feed })
    if (place !== 'hall') return
    localStorage.setItem(SAVED, JSON.stringify(site))
    localStorage.setItem(FEED, JSON.stringify(feed))
  }, [site, feed, night, place])
  useEffect(() => {
    if (!said) return
    const gone = setTimeout(() => setSaid(''), 3000 + said.length * 60)
    return () => clearTimeout(gone)
  }, [said])
  useEffect(() => {
    if (place !== 'hall' || !(site.hand || site.bin.length || site.door)) return
    reached('hall-drive', check(site, Math.max(now, site.rebuilding ?? 0)).every((t) => t.ok) ? 'done' : 'started')
  }, [site, now, place])
  useEffect(() => { if (place === 'hall' && power.check(feed).every((t) => t.ok)) reached('hall-power', 'done') }, [feed, place])
  // The check and the next step are read while a rebuild runs.
  useEffect(() => {
    if (open !== 'drive' && open !== 'desk' && !(site.rebuilding && Date.now() - site.rebuilding < 30_000)) return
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
      // The same answers leave the page as it is: drawing it again every two seconds made a slow frame each time.
      const next = Object.fromEntries(found.flatMap((f) => f ? [f] : []))
      setHealth((now) => JSON.stringify(now) === JSON.stringify(next) ? now : next)
      timer = window.setTimeout(ask, 2000)
    }
    void ask()
    return () => { gone = true; clearTimeout(timer) }
  }, [attemptOf, jobs])

  const stateOf = useCallback((job: Job): Shown => {
    const attempt = attemptOf(job)
    if (!attempt) return { look: 'broken', line: job.look }
    const now = health[attempt.id]
    // A marked job can still have something stopped by the fix, and then it is not healthy.
    const healthy = !now?.broke?.length && (attempt.status === 'completed' || !!now?.healthy)
    return { look: healthy ? 'healthy' : 'broken', line: now?.broke?.length ? 'Fixed, but something else is wrong now.' : now?.ticket || (healthy ? 'Working.' : job.look) }
  }, [attemptOf, health])

  useEffect(() => {
    try {
      scene.current = createDataCenter(place, host.current!, { aim: aim.set, use: (s) => {
        if (s.kind !== 'hand') return setOpen(s.kind === 'job' ? s.id : inRoom.current ? 'console' : 'desk')
        if (s.id === 'phone' && inRoom.current) return setOpen(inRoom.current.screen.ringing ? 'phone' : 'dial')
        if (s.id.startsWith('note-')) {
          keep((was) => shift.read(was, s.id))
          setPaper(s.id)
          return setOpen('note')
        }
        if (s.id === 'tag') return keep(shift.tag)
        const before = scene.current!.held()
        const { next, why } = scene.current!.use(s.id)
        if (why) setSaid(why)
        if (next) {
          // What just went wrong, and why, said once the room has shown it.
          setSaid(before ? harm(before, next) : '')
          if (before && next.drive.lost && !before.drive.lost) scene.current!.heard('alarm', s.at)
          if (inRoom.current) keep((was) => shift.did(was, next.drive, next.feed))
          else { setSite(next.drive); setFeed(next.feed) }
        }
      }, locked: setLocked })
      scene.current.shift({ drive: restore(), feed: restoreFeed() })
      // For the headless playthrough only; left out of a release build.
      if (import.meta.env.DEV || import.meta.env.VITE_HOOKS) (window as unknown as { __datacenter?: object }).__datacenter = scene.current
    } catch { setFailed(true) }
    return () => { scene.current?.dispose(); scene.current = undefined }
  }, [place])
  useEffect(() => {
    for (const j of jobs) if (attemptOf(j)) reached(j.id, stateOf(j).look === 'healthy' ? 'done' : 'started')
  }, [jobs, attemptOf, stateOf])
  useEffect(() => { scene.current?.set(Object.fromEntries(jobs.map((j) => [j.id, stateOf(j)]))) }, [jobs, stateOf])
  useEffect(() => { scene.current?.pause(!!open) }, [open])
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || (e.target as Element).closest?.('.xterm')) return
      if (e.key === 'Escape') setOpen(undefined)
      else if (keyOf(e) === 'p' && !open && !(e.target as Element).closest?.('input, textarea')) {
        // The phone mounts while this press is still on its way, and would take it as the one that puts it away.
        e.stopPropagation()
        setOpen(inRoom.current?.screen.ringing ? 'phone' : 'dial')
      }
      else if (e.key === 'Tab' && !open) { e.preventDefault(); if (inRoom.current) setSaid('The control desk is in the glass room by the entrance.'); else setOpen('desk') }
    }
    return roomKeys(press, true)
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

  // A night shift has its own list, and its own surprises to find.
  const cageStep = room ? undefined : power.step(held.feed)
  // The two jobs done by hand in the hall, listed with the servers' wherever jobs are.
  const driveDone = check(site, Math.max(now, site.rebuilding ?? 0)).every((t) => t.ok), powerDone = power.check(feed).every((t) => t.ok)
  const byHand = place !== 'hall' ? [] : [{ name: `${FAILED.server}: A drive has failed (by hand)`, ok: driveDone }, { name: 'cage 2: Power feed B is lost (by hand)', ok: powerDone }]
  const job = jobs.find((j) => j.id === open)
  const goingTo = sentTo && stateOf(sentTo).look !== 'healthy' ? sentTo : undefined
  const attempt = job && attemptOf(job)
  const sheet = 'absolute top-1/2 left-1/2 flex max-h-[88%] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 overflow-y-auto border border-line bg-surface p-5'

  return (
    <main ref={main} id="main" data-lenis-prevent className="relative overflow-hidden bg-[#0d121b]">
      <div ref={host} data-room className="room-host absolute inset-0" />
      <Arrival key={place} id={place} />
      {failed && <NoRoom />}
      {!running && (
        <Hud task={{
            goal: place === 'hall' ? 'Fix every server and system on the floor that needs work.' : 'Fix every server on the lower ground that needs work.',
            next: goingTo ? <Aimed at={aim}>{(aim) => aim?.kind === 'job' && aim.id === goingTo.id ? `This is ${goingTo.server}. Use it (E).` : `${walk(goingTo)} Tab lists all the jobs.`}</Aimed> : (place === 'hall' && ((held.feed.key && cageStep) || driveStep(held.drive, Math.max(now, held.drive.rebuilding ?? 0)) || cageStep)) || <Aimed at={aim}>{(aim) => aim ? 'Look it over, then use it (E).' : 'Walk to something marked Needs work and use it (E). Tab lists all the jobs.'}</Aimed>,
            careful: 'These machines are in use. Change only what the fault needs, and leave healthy ones alone.',
            items: [...jobs.map((j) => ({ name: `${j.server}: ${j.title}`, ok: stateOf(j).look === 'healthy' })), ...byHand],
          }} sound={(next) => scene.current?.sound(next)} title={title}
          // The basement is under the night office; its lift goes back up.
          actions={place === 'basement' && <Button size="sm" variant="secondary" className="bg-surface" onClick={() => ride(() => void navigate('/night'))}>Lift up to the Operations Room</Button>} locked={locked} open={!!open} notebook={() => setOpen('desk')} bookName="Jobs"
          prompt={<Aimed at={aim}>{(aim) => <PromptLine>{aim && (aim.kind === 'hand' ? prompt(things.find((i) => i.id === aim.id)!, held) : aim.name)}</PromptLine>}</Aimed>}
          sub={<>{line}{place === 'hall' && (inHand(held) || held.feed.key) && <p className="font-semibold text-warn">You have: {[inHand(held)?.name, held.feed.key && 'the cage 2 key'].filter(Boolean).join(' and ')}</p>}</>} />
      )}
      {said && <p role="status" className="pointer-events-none absolute bottom-36 left-1/2 w-max max-w-[92%] -translate-x-1/2 border border-warn bg-surface px-3 py-1.5 text-sm">{said}</p>}
      {running && !open && (
        <>
          <span aria-hidden className="crosshair pointer-events-none absolute top-1/2 left-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80" />
          <Aimed at={aim}>{(aim) => aim && <p className="pointer-events-none absolute bottom-12 left-1/2 w-max max-w-[92%] -translate-x-1/2 border border-line bg-surface/92 px-3 py-1.5 text-sm font-semibold"><kbd>{keyName('e')}</kbd> {aim.kind === 'hand' ? prompt(things.find((i) => i.id === aim.id)!, held) : aim.name}</p>}</Aimed>
          {!locked && <p className="pointer-events-none absolute bottom-3 left-1/2 w-max max-w-[92%] -translate-x-1/2 bg-surface/80 px-3 py-1 text-sm text-muted">Click to look around</p>}
          {place === 'hall' && (inHand(held) || held.feed.key) && <p className="pointer-events-none absolute bottom-24 left-1/2 w-max max-w-[92%] -translate-x-1/2 bg-surface/85 px-3 py-1 text-sm font-semibold text-warn">You have: {[inHand(held)?.name, held.feed.key && 'the cage 2 key'].filter(Boolean).join(' and ')}</p>}
          {/* One thin line in the corner: the clock stays, news fades, so signs and lamps are never covered. */}
          {night && running && (
            <div className="absolute top-2 left-2 flex max-w-[min(22rem,48%)] flex-col items-start gap-2">
            <div className="flex max-w-full items-center gap-2 text-xs">
              <b className="bg-surface/80 px-2 py-1">{shift.clock(night.state.night.t)}</b>
              <span key={night.state.night.log.length} className="night-news truncate bg-surface/80 px-2 py-1">{night.state.night.log.filter((l) => !l.you).at(-1)?.text}</span>
              {night.state.night.ringing && <span className="bg-surface/80 px-2 py-1 text-warn">Your work phone is buzzing · P to answer</span>}
            </div>
            <TaskCard task={{
              goal: 'Keep the servers and their data safe until the morning shift arrives.',
              next: night.state.night.ringing ? 'Answer the phone (P).' : goingTo ? walk(goingTo) : 'Check the alerts at the control desk, then deal with the most urgent one.',
              careful: 'The shop depends on these servers. Read before you change anything.',
              missed: night.state.night.missed?.map((id) => ({ from: CALLS[id].from, why: CALLS[id].says, back: () => { keep((was) => shift.callBack(was, id)); setOpen('phone') } })),
            }} />
            </div>
          )}
        </>
      )}
      {running && <RoomMenu title={title} open={!!open} locked={locked} notebook={() => setOpen('desk')} bookName="Jobs"
        task={{ goal: 'Keep the servers and their data safe until the morning shift arrives.', next: night?.state.night.ringing ? 'Answer the phone (P).' : goingTo ? walk(goingTo) : 'Check the alerts at the control desk, then deal with the most urgent one.', careful: 'The shop depends on these servers. Read before you change anything.' }} />}
      {(open === 'desk' || open === 'brief') && (
        <section aria-label="Job list" className={`${sheet} w-[min(38rem,94%)]`}>
          <h2 className="font-serif text-xl font-semibold">Jobs on the floor</h2>
          <p className="text-sm text-muted">{note}</p>
          {real && rocky && !rocky.length && (
            <p className="note text-sm [--note:var(--warn)]">No Rocky Linux virtual machine is set up yet. <Link to="/settings" className="link">Set one up in Settings</Link>.</p>
          )}
          <div className="flex flex-col gap-1.5">
            {place === 'hall' && (
              <button type="button" onClick={() => { if (night) return setOpen(ended ? 'report' : undefined); const state = nextNight(); setNight({ state, calm: state }); setOpen(undefined) }} className="flex cursor-pointer justify-between gap-3 border border-warn px-3 py-2 text-left text-sm hover:border-ink">
                <span><strong>One good copy</strong> · the long night shift, 20 to 30 minutes</span>
                <span className="shrink-0 text-muted">{night ? ended ? 'Ended' : 'Running' : 'Start'}</span>
              </button>
            )}
            {jobs.map((j) => (
              <button key={j.id} type="button" onClick={() => walkTo(j)} className="flex cursor-pointer justify-between gap-3 border border-line px-3 py-2 text-left text-sm hover:border-ink">
                <span><strong className="font-mono">{j.server}</strong> · {j.title}</span>
                <span className="shrink-0 text-muted">{words[stateOf(j).look]}</span>
              </button>
            ))}
            {place === 'hall' && (
              <button type="button" onClick={() => setOpen('drive')} className="flex cursor-pointer justify-between gap-3 border border-line px-3 py-2 text-left text-sm hover:border-ink">
                <span><strong className="font-mono">{FAILED.server}</strong> · A drive has failed (by hand)</span>
                <span className="shrink-0 text-muted">{driveDone ? 'Healthy' : 'Needs work'}</span>
              </button>
            )}
            {place === 'hall' && (
              <button type="button" onClick={() => setOpen('power')} className="flex cursor-pointer justify-between gap-3 border border-line px-3 py-2 text-left text-sm hover:border-ink">
                <span><strong className="font-mono">cage 2</strong> · Power feed B is lost (by hand)</span>
                <span className="shrink-0 text-muted">{powerDone ? 'Healthy' : 'Needs work'}</span>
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
          <Help key="drive" hints={DRIVE_HINTS} text="mirror drive" />
          {check(site, Math.max(now, site.rebuilding ?? 0)).map((t) => <p key={t.name} className="text-sm"><b className={t.ok ? 'text-ok' : 'text-warn'}>{t.ok ? 'Pass' : 'Fail'}</b> · {t.name}: {t.detail}</p>)}
          <div className="flex gap-2">
            <Button onClick={() => setOpen(undefined)}>Back to the floor</Button>
            <Button variant="secondary" onClick={() => setSite(hall())}>Start this job again</Button>
          </div>
        </section>
      )}
      {night && open === 'console' && <Desk covered={(yes) => scene.current?.cover(yes)} state={night.state} change={dial} lines={typed} setLines={setTyped}
        manual={() => setOpen('manual')} close={() => setOpen(undefined)} />}
      {!open && <PhoneButton unread={!!night?.state.night.ringing} raise={() => setOpen(night?.state.night.ringing ? 'phone' : 'dial')} />}
      {(open === 'dial' || open === 'phone') && (
        <WorkPhone key={open} title={title} task={night ? 'Keep the servers and their data safe until the morning shift arrives.' : 'Fix every server here that needs work.'} hints={night ? NIGHT_HINTS : floorHints[place]} messages={[]}
          sound={(next) => scene.current?.sound(next)} close={() => setOpen(undefined)} first={night ? 'call' : 'ticket'}
          answer={open === 'dial' && night?.state.night.ringing ? () => setOpen('phone') : undefined}
          people={!night ? undefined : open === 'phone' && night.state.night.ringing
            ? <Ringing call={night.state.night.ringing} say={(which) => { keep((was) => shift.answer(was, which)); setOpen(undefined) }} />
            : <Dial state={night.state} change={dial} />}
          check={() => <ul aria-label="The job now" className="flex flex-col gap-1">{jobs.map((j) => <li key={j.id} className={stateOf(j).look === 'healthy' ? 'text-good' : 'text-warn'}>{stateOf(j).look === 'healthy' ? '✓' : '✗'} {j.server}: {j.title}</li>)}</ul>} />
      )}
      {night && (open === 'manual' || open === 'note') && (
        <section aria-label="Night shift" className={`${sheet} w-[min(40rem,94%)]`}>
          {open === 'manual' && <Manual close={() => setOpen(undefined)} />}
          {open === 'note' && <Note paper={papers(night.state.night.kind).find((p) => p.id === paper)!} close={() => setOpen(undefined)} />}
        </section>
      )}
      {night && open === 'report' && <ShiftEnd state={night.state}
        resume={night.state.night.ended === 'lost' ? () => { setNight({ state: night.calm, calm: night.calm }); setOpen(undefined) } : undefined}
        again={() => { const state = nextNight(); setNight({ state, calm: state }); setOpen(undefined) }}
        close={() => { setNight(null); setOpen('desk') }} />}
      {open === 'power' && (
        <section aria-label="Power job" className={`${sheet} w-[min(36rem,94%)]`}>
          <h2 className="font-serif text-xl font-semibold">Cage 2 · Power feed B is lost</h2>
          <p className="text-sm">A customer&rsquo;s three web servers should have two power feeds each, A and B, so that one can fail. Feed B is down, and they are running on feed A alone. Find out why and fix it without cutting the power to a server. The cage key hangs in this room, the power room is through the service corridor at the far end of the floor, and spares are in the parts store.</p>
          <pre className="border border-line p-3 font-mono text-xs whitespace-pre-wrap">{'03:12  Board B, breaker B4 tripped: overcurrent\n03:14  B4 closed by night shift\n03:14  Board B, breaker B4 tripped: overcurrent\n03:15  Night shift: "left it off, something in cage 2"'}</pre>
          <Help key="power" hints={power.HINTS} text="feed B breaker" />
          {power.check(feed).map((t) => <p key={t.name} className="text-sm"><b className={t.ok ? 'text-ok' : 'text-warn'}>{t.ok ? 'Pass' : 'Fail'}</b> · {t.name}: {t.detail}</p>)}
          <div className="flex gap-2">
            <Button onClick={() => setOpen(undefined)}>Back to the floor</Button>
            <Button variant="secondary" onClick={() => setFeed(power.feed())}>Start this job again</Button>
          </div>
        </section>
      )}
      {job && attempt && (
        // The terminal and the ticket side by side, so the help is in sight.
        <Desktop covered={(yes) => scene.current?.cover(yes)} key={attempt.id} name={job.server} note={`${attempt.labId ? attempt.environment : `Simulated ${real ? 'Rocky' : 'Ubuntu'} server`} · ${words[stateOf(job).look]}`} close={() => setOpen(undefined)} programs={[
          { id: 'terminal', title: 'Terminal', dark: true, wide: true, tabs: true, body: (
            <div className="fill">
              <Suspense fallback={<p className="p-4 font-serif text-muted italic">Opening the terminal…</p>}><Terminal attemptId={attempt.id} host={job.server} /></Suspense>
            </div>
          ) },
          { id: 'ticket', title: 'Ticket and help', body: (
            <>
              <p className="text-sm font-semibold">{job.title}</p>
              <p className="text-sm">{attempt.ticket}</p>
              <JobHelp attempt={attempt} server={job.server} working={stateOf(job).look === 'healthy'} broke={health[attempt.id]?.broke}
                changed={(next) => setAttempts((all) => all.map((a) => a.id === next.id ? next : a))} />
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
            <>
              <p className="note text-sm [--note:var(--warn)]">This job needs your own Rocky Linux virtual machine. <Link to="/settings" className="link">Set one up in Settings</Link>.</p>
              <p className="text-sm">Without one, you can do the firewall job on edge-01: it runs on a simulated server.</p>
              <Button variant="secondary" onClick={() => walkTo(jobs.find((j) => j.simulated)!)}>Do the job on edge-01</Button>
            </>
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
