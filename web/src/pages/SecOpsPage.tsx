import { Aimed, useAim } from '../places/aim'
import { usePrefs } from '../lib/prefs'
import { Ending, ShiftReport } from '../places/Ending'
import { useKept } from '../places/reports'
import { Help } from '../places/Help'
import { Told } from '../places/Told'
import { keyName } from '../places/feel'
import { dev } from '../lib/dev'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { createCaseScene } from '../cases/scene'
import type { Evidence, Place } from '../cases/types'
import CaseDebrief from '../components/CaseDebrief'
import { BoardEditor, useBoard } from '../components/EvidenceBoard'
import LogExplorer from '../components/LogExplorer'
import { Alert, Button, Loading, NoRoom } from '../components/ui'
import { post, request, useApi, type Attempt } from '../lib/api'
import { stamp, type Case } from '../lib/investigation'
import { useFill } from '../lib/useFill'
import AccessJob from '../secops/AccessJob'
import { makeRoom } from '../secops/room'
import { bayHints, bayStep, incidents, type IncidentKey } from '../secops/incidents'
import { consoles } from '../secops/sim'
import { baySpots, investigation, seed, spots, type Spot } from '../secops/story'
import { reached } from '../places/progress'
import { Hud, Sheet, useRoomKeys, PromptLine } from '../places/ui'
import { Desktop } from '../screens/Desktop'
import Incident from '../secops/Incident'
import { CameraReplay, RuleEditor, SiteLog, Terminal, weekOf } from '../secops/Tools'
import type { Site, SiteEvent } from '../site/model'
import { swipe } from '../site/physical'
import { grade, type Graded } from '../site/scenario'
import { cable } from '../site/model'
import Arrival from '../places/Arrival'

// The warehouse is only loaded by somebody who walks over to it.
const BaySearch = lazy(() => import('../secops/BaySearch'))

const key = 'veyralabs.secops'
let starting: Promise<string> | undefined

/** The attempt this room works on: the one kept in this browser, or a new one of the same incident. */
function open(fresh: boolean): Promise<string> {
  return starting ??= (async () => {
    const kept = localStorage.getItem(`${key}.attempt`)
    if (kept && !fresh) {
      // One that can no longer be read is replaced; a server that is away fails the next call, which says so.
      const had = await request<Attempt>(`/api/attempts/${kept}`).catch(() => undefined)
      if (had && had.status !== 'abandoned') return kept
    }
    const next = await post<Attempt>('/api/investigations', { id: investigation, seed })
    localStorage.setItem(`${key}.attempt`, next.id)
    localStorage.removeItem(`${key}.read`)
    localStorage.removeItem(`${key}.site.beacon`)
    return next.id
  })().finally(() => { starting = undefined })
}

export default function SecOpsPage() {
  const [asked] = useSearchParams()
  // The remote access job goes on by itself and needs no case file, so it has a page of its own.
  // So does the server that calls out. The warehouse's case is still the older, still one.
  return asked.get('job') === 'access' ? <AccessJob /> : asked.get('job') === 'bay' ? <Calls /> : <Incident />
}

function Calls() {
  const [asked] = useSearchParams()
  const [id, setId] = useState('')
  const [which, setWhich] = useState<IncidentKey>(() => (asked.get('job') ?? localStorage.getItem(`${key}.incident`)) === 'bay' ? 'bay' : 'beacon')
  const choose = (next: IncidentKey) => { localStorage.setItem(`${key}.incident`, next); setWhich(next) }
  const [error, setError] = useState('')
  useEffect(() => { open(false).then(setId, (e: Error) => setError(e.message)) }, [])
  if (!id) return <Loading error={error} />
  return <Ready key={`${id}.${which}`} id={id} which={which} choose={choose} again={() => open(true).then(setId, (e: Error) => setError(e.message))} />
}

type Which = { which: IncidentKey; choose: (next: IncidentKey) => void }

function Ready({ id, again, which, choose }: { id: string; again: () => void } & Which) {
  const attempt = useApi<Attempt>(`/api/attempts/${id}`)
  const story = useApi<Case>(`/api/investigations/${id}`)
  if (!attempt.data || !story.data) return <Loading error={attempt.error || story.error} />
  return <Room attempt={attempt.data} story={story.data} onChanged={attempt.setData} reload={attempt.reload} again={again} which={which} choose={choose} />
}

const stored = (name: string): string[] => { try { return JSON.parse(localStorage.getItem(name) ?? '[]') as string[] } catch { return [] } }

function Room({ attempt, story, onChanged, reload, again, which, choose }:
  { attempt: Attempt; story: Case; onChanged: (next: Attempt) => void; reload: () => void; again: () => void } & Which) {
  const host = useRef<HTMLDivElement>(null)
  const main = useFill()
  const bay = which === 'bay'
  const incident = incidents[which]
  const places = bay ? baySpots : spots
  const [room] = useState(() => makeRoom(bay))
  const scene = useRef<ReturnType<typeof createCaseScene>>(undefined)
  const aim = useAim<Spot>()
  const [locked, setLocked] = useState(false)
  const [open, setOpen] = useState<Spot | 'notebook' | 'brief' | 'night' | undefined>('brief')
  /** Next door, looking for the box. The security room waits as it was. */
  const [searching, setSearching] = useState(false)
  const navigate = useNavigate()
  const readKey = bay ? `${key}.read.bay` : `${key}.read`
  const [found, setFound] = useState(() => stored(readKey))
  const [failed, setFailed] = useState(false)
  const board = useBoard(attempt.id)
  const sheets = places.filter((s) => !s.tool)
  const siteKey = `${key}.site.${which}`
  const [site, setSite] = useState<Site>(() => {
    try { return JSON.parse(localStorage.getItem(siteKey)!) as Site ?? incident.site() } catch { return incident.site() }
  })
  const [logs, setLogs] = useState<Record<string, string[]>>({})
  const [week, setWeek] = useState<SiteEvent[]>([])
  const [noWeek, setNoWeek] = useState(false)
  const [result, setResult] = useState<Graded[]>()
  const [ended, setEnded] = useState(false)
  const [full, setFull] = useState(false)
  const [readLog, setReadLog] = useState(false)
  const { prefs } = usePrefs()
  // The warehouse's records are the simulated site's own; the first incident's are the investigation's.
  useEffect(() => { if (!bay) void weekOf(attempt.id).then(setWeek, () => setNoWeek(true)) }, [attempt.id, bay])
  const records = bay ? site.events : week
  useEffect(() => { localStorage.setItem(siteKey, JSON.stringify(site)) }, [site, siteKey])
  useEffect(() => dev('site', { get: () => site, set: setSite, rules: () => import('../secops/incidents') }))
  useEffect(() => {
    room.setSite(site)
    room.setLive({ rows: ended && result ? result.map((c) => [`${c.ok ? '+' : '-'} ${c.name}`, c.ok]) : incident.live(site), night: ended })
  }, [site, ended, result, room, incident])
  // A change after a night means that night no longer describes the building.
  useEffect(() => { setEnded(false) }, [site])
  // Walking up to the rack room door is a badge read like any other.
  useEffect(() => { room.onDoor((opened) => {
    scene.current?.did(opened ? 'door' : 'refused', [3.5, 1.25, 1.5])
    setSite((s) => s.premises?.player ? swipe(s, 'rack', s.premises.player).site : s)
  }) }, [room])
  const pass = () => {
    const before = bay ? site : { ...site, events: [...week, ...site.events] }
    setResult(grade(incident, incident.night!(before)))
    setEnded(true)
    setFull(false)
    setOpen('night')
  }

  useEffect(() => {
    try {
      scene.current = createCaseScene(host.current!, room.place as unknown as Place, places as unknown as Evidence[], {
        aim: (item) => aim.set(item as unknown as Spot | undefined),
        use: (item) => setOpen(item as unknown as Spot),
        locked: setLocked,
      })
    } catch { setFailed(true) }
    return () => { scene.current?.dispose(); scene.current = undefined }
  }, [room, places])

  useEffect(() => {
    room.setPins(board.pins.map((p) => ({ when: stamp(p.time), host: p.host, summary: p.summary, shows: story.stages.find((s) => s.id === p.stage)?.text ?? '' })))
  }, [board.pins, story.stages, room])
  useEffect(() => {
    scene.current?.pause(!!open || searching)
    if (open && typeof open !== 'string' && open.tool === 'console') setReadLog(true)
    if (open && typeof open !== 'string') room.openUp(open.id)
    if (open && typeof open !== 'string' && !open.tool) setFound((had) => had.includes(open.id) ? had : [...had, open.id])
  }, [open, room, searching])
  useEffect(() => {
    localStorage.setItem(readKey, JSON.stringify(found))
  }, [found, readKey])
  const reading = !!open && typeof open !== 'string' && !open.tool
  useRoomKeys(!!open, reading, () => setOpen(undefined), () => { if (!searching) setOpen('notebook') })
  useEffect(() => {
    if (found.length || site.events.length > incident.site().events.length) reached(incident.id, result?.every((c) => c.ok) ? 'done' : 'started')
  }, [found, site, result, incident])

  // What the morning's report says, from the checks and what was typed at the consoles.
  const shift = ended && result ? {
    title: result.every((r) => r.ok) ? 'A quiet night' : 'Not everything held', job: incident.title, techniques: incident.techniques,
    results: result.map((r) => ({ ok: r.ok, name: r.name, detail: r.detail })),
    summary: [
      `${result.filter((r) => r.ok).length} of ${result.length} checks held overnight.`,
      'Graded on how you left the network, the accounts, the server and your rule. It is simulated and adds no XP.',
    ],
    timeline: [], stopped: [], commands: Object.values(logs).flat().filter((l) => /^\S+[>#$] \S/.test(l)),
  } : undefined
  const keptId = useKept(shift)
  const after = <>
    <Button size="sm" variant="secondary" onClick={() => setOpen(undefined)}>Change something</Button>
    <Button size="sm" variant="secondary" onClick={() => { setSite(incident.site()); setLogs({}); setResult(undefined); setOpen(undefined) }}>Reset the devices</Button>
  </>
  const close = <Button size="sm" variant="secondary" onClick={() => setOpen(undefined)}>Step back <kbd>Esc</kbd></Button>
  const tool = open && typeof open !== 'string' ? open.tool : undefined
  const untouched = !readLog && !found.length && site.events.length === incident.site().events.length
  const task = bay && !ended ? {
    goal: 'Find out how somebody got in, shut them out, and keep the loading bay working.',
    next: untouched ? 'Work out what happened. Start at the analyst console, which has the door and network records.' : bayStep(site),
    careful: 'Jo, the scanners and the staff still have to work tomorrow.',
  } : undefined
  const opened = tool ? incident.consoles[tool] : undefined
  return (<>
    {searching && (
      <Suspense fallback={<Loading />}>
        <BaySearch site={site} pull={() => setSite((s) => cable(s, 'box', 0))} back={() => setSearching(false)} />
      </Suspense>
    )}
    <main ref={main} id={searching ? undefined : 'main'} data-lenis-prevent className={searching ? 'hidden' : 'relative overflow-hidden bg-[#0d121b]'}>
      <div ref={host} data-room className="room-host absolute inset-0" />
      <Arrival id="security" />
      {failed && <NoRoom />}
      {noWeek && <p role="alert" className="absolute inset-x-5 bottom-24 z-10 border border-warn bg-surface p-3 text-sm">This week’s records did not load, so the night cannot run yet. Your work is kept. Reload the page.</p>}
      {/* Gone while the bay is walked, so that it hears no keys and cannot pause anything out of sight. */}
      {!searching && <Hud task={open === 'brief' ? undefined : task} title={incident.title} locked={locked} open={!!open} prompt={<Aimed at={aim}>{(aim) => <PromptLine>{aim && `${aim.tool ? 'Use' : 'Read'}: ${aim.name}`}</PromptLine>}</Aimed>} notebook={() => setOpen('notebook')} book={{ shown: open === 'notebook', close: () => setOpen(undefined), page: (
        <section aria-label="Notebook" className="flex max-w-xl flex-col gap-3">
          <h2 className="font-serif text-2xl font-semibold">Notebook</h2>
          {bay && <Help hints={bayHints} text={incident.brief} />}
          {found.length === 0 && <p className="text-muted">Nothing yet. What can be read is outlined when you look at it.</p>}
          <ul className="list-disc pl-5">{sheets.filter((s) => found.includes(s.id)).map((s) => <li key={s.id}>{s.clue}</li>)}</ul>
        </section>
      ) }} sound={(next) => scene.current?.sound(next)} 
        sub={<>{found.length} of {sheets.length} things read{bay ? '' : ` · ${board.pins.length} records pinned`}</>}
        actions={<>
          {bay && <Button size="sm" variant="secondary" onClick={() => setSearching(true)}>Look in the loading bay</Button>}
          <Button size="sm" disabled={!bay && !week.length} onClick={pass}>Let the night pass</Button>
        </>} />}
      {open === 'brief' && (
        <Sheet label="The call">
          <h2 className="font-serif text-xl font-semibold">{incident.title}</h2>
          {bay ? (
            <>
              <p>{incident.brief}</p>
              <p className="text-sm"><b>Work it out:</b> the door and network records are on the analyst console, the camera recordings and the badge console are on the desks, and the switch console is on the network rack. The wall shows every port.</p>
              <p className="text-sm"><b>Then stop it:</b> the badge, the switch, the stock server, the accounts and the firewall each need something. Keep people and the loading bay working, and write a rule that would have told you.</p>
              <p className="text-sm text-muted">When you think it is safe, let the night pass. Everything in this incident is simulated.</p>
            </>
          ) : (
            <>
              <p>{story.briefing}</p>
              <p className="text-sm">You are in {story.organization}’s security room. The logs on the console are UTC; the office is six hours behind.</p>
              <p className="text-sm"><b>First, find out what happened:</b> search the logs, check what people left, and file the report on the round table.</p>
              <p className="text-sm"><b>Then stop it:</b> the firewall and server consoles are in the rack room, the domain controller is on the IT desk, and detection rules are written at the left analyst desk. Keep people able to work.</p>
              <p className="text-sm text-muted">When you think it is safe, let the night pass. The logs are Veyra’s; the devices and the night are simulated.</p>
            </>
          )}
          <Button onClick={() => setOpen(undefined)}>Go in</Button>
          <Button variant="secondary" onClick={() => bay ? navigate('/secops') : choose('bay')}>Take the other call: {incidents[bay ? 'beacon' : 'bay'].title}</Button>
          <Button variant="secondary" onClick={() => navigate('/secops?job=access')}>A live job: Home by remote desktop</Button>
        </Sheet>
      )}
      {open && typeof open !== 'string' && !open.tool && (
        <Sheet label={open.title}>
          <h2 className="font-serif text-xl font-semibold">{open.title}</h2>
          {open.lines.length > 0 && (
            <div className="border border-line bg-[#f4f1e8] px-4 py-3 font-mono text-base leading-relaxed whitespace-pre-wrap text-[#1c211f]">{open.lines.join('\n')}</div>
          )}
          {open.text.map((line) => <p key={line}>{line}</p>)}
          <p className="text-sm text-muted">Added to your notebook.</p>
          <Button onClick={() => setOpen(undefined)}>Put it back <kbd>{keyName('e')}</kbd></Button>
        </Sheet>
      )}
      {tool === 'console' && (
        <Desktop covered={(yes) => scene.current?.cover(yes)} name="Analyst console" note={bay ? 'Simulated' : `${board.pins.length} pinned`} system="windows" close={() => setOpen(undefined)} programs={[{ id: 'log', title: bay ? 'Live log' : 'Log search', size: [1120, 610],
          body: bay ? <SiteLog events={site.events} /> : <div className="min-h-0 flex-1">
            <LogExplorer explain={{ attemptId: attempt.id }} url={`/api/investigations/${attempt.id}/logs`} sources={story.sources} hosts={story.hosts}
              actions={(event) => attempt.status === 'active' && (
                <Button size="sm" variant="secondary" className="mt-2" disabled={board.full && !board.has(event.id)} onClick={() => board.has(event.id) ? board.remove(event.id) : board.pin(event)}>
                  {board.has(event.id) ? 'Remove from board' : 'Add to board'}
                </Button>
              )} />
          </div> }]} />
      )}
      {opened && (
        <Desktop covered={(yes) => scene.current?.cover(yes)} name={consoles[opened].title} note="Simulated" close={() => setOpen(undefined)} programs={[{ id: 'log', title: 'Live log', size: [440, 560], body: <SiteLog events={site.events} /> }, { id: 'work', title: consoles[opened].title, dark: true, wide: true,
          body: <Terminal key={opened} device={opened} site={site} onSite={setSite} lines={logs[opened] ?? []} onLines={(lines) => setLogs((all) => ({ ...all, [opened]: lines }))} /> }]} />
      )}
      {tool === 'cameras' && (
        <Sheet label="Camera recordings" size="broad">
          <h2 className="font-serif text-xl font-semibold">Camera recordings</h2>
          <CameraReplay site={site} />
          {close}
        </Sheet>
      )}
      {tool === 'rule' && (
        <Sheet label="Detection rule">
          <h2 className="font-serif text-xl font-semibold">Detection rule</h2>
          <p className="text-sm text-muted">Catch the next attempt without flagging the people who work here.</p>
          <RuleEditor events={records} signals={incident.signals} saved={site.rules[0]} onSave={(rule) => setSite((s) => ({ ...s, rules: [rule] }))} />
          {close}
        </Sheet>
      )}
      {open === 'night' && shift && !full && (
        <Ending wait={prefs.reduceMotion ? 1500 : 4000} bad={!shift.results.every((r) => r.ok)} stamp="The night has passed" title={shift.title}
          sentence={shift.results.find((r) => !r.ok)?.detail ?? 'Every check held until morning.'}
          points={[...shift.results].sort((x, y) => Number(x.ok) - Number(y.ok)).slice(0, 3).map((r) => ({ ...r, detail: `${r.name}: ${r.detail}` }))}
          actions={<><Button size="sm" onClick={() => setFull(true)}>Read the report</Button>{after}</>} />
      )}
      {open === 'night' && shift && full && <ShiftReport {...shift} ai={<Told id={keptId} />} close={() => setFull(false)} actions={after} />}
      {tool === 'board' && (
        <Sheet label="Evidence board">
          <h2 className="font-serif text-xl font-semibold">Evidence board</h2>
          <p className="text-sm text-muted">Say what each record shows. Checked after you file the report.</p>
          <BoardEditor board={board} stages={story.stages} />
          {close}
        </Sheet>
      )}
      {tool === 'report' && (
        <Sheet label="Incident report" size="broad">
          <h2 className="font-serif text-xl font-semibold">Incident report</h2>
          <Report attempt={attempt} story={story} board={board} onChanged={onChanged} reload={reload} />
          <div className="flex flex-wrap gap-2">{close}{attempt.status !== 'active' && <Button size="sm" onClick={again}>Start the case over</Button>}</div>
        </Sheet>
      )}
    </main>
  </>
  )
}

function Report({ attempt, story, board, onChanged, reload }:
  { attempt: Attempt; story: Case; board: ReturnType<typeof useBoard>; onChanged: (next: Attempt) => void; reload: () => void }) {
  const draft = `veyralabs.investigation.${attempt.id}`
  const [answers, setAnswers] = useState<Record<string, string>>(() => {
    try { return JSON.parse(localStorage.getItem(draft) ?? '{}') } catch { return {} }
  })
  const [explanation, setExplanation] = useState(() => localStorage.getItem(`veyralabs.draft.${attempt.id}`) ?? '')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [fresh, setFresh] = useState(false)
  const free = !!attempt.writingOptional
  const answer = (id: string, value: string) => setAnswers((current) => {
    const next = { ...current, [id]: value }
    localStorage.setItem(draft, JSON.stringify(next))
    return next
  })
  const submit = async () => {
    setBusy(true)
    setFailure('')
    try {
      onChanged(await post<Attempt>(`/api/investigations/${attempt.id}/submit`, { answers, explanation }))
      setFresh(true)
    } catch (e) { setFailure((e as Error).message) }
    finally { setBusy(false) }
  }
  if (attempt.status !== 'active')
    return <CaseDebrief attempt={attempt} fresh={fresh} onChanged={onChanged} reload={reload} board={{ pins: board.pins, stages: story.stages }} />
  return (
    <>
      {story.questions.map((q, i) => (
        <label key={q.id} className="block font-semibold">{i + 1}. {q.prompt}
          {q.options.length > 0
            ? <select className="mt-1 block w-full font-normal" value={answers[q.id] ?? ''} onChange={(e) => answer(q.id, e.target.value)}>
              <option value="">Choose…</option>
              {q.options.map((o) => <option key={o.id} value={o.id}>{o.text}</option>)}
            </select>
            : <input className="mt-1 block w-full font-normal" maxLength={500} value={answers[q.id] ?? ''} onChange={(e) => answer(q.id, e.target.value)} />}
        </label>
      ))}
      <label className="block font-semibold">What happened, and which records show it?
        <textarea rows={4} className="mt-1 block w-full font-normal" value={explanation}
          onChange={(e) => { setExplanation(e.target.value); localStorage.setItem(`veyralabs.draft.${attempt.id}`, e.target.value) }} />
      </label>
      <p className="text-sm text-muted">{free ? 'Writing is optional.' : 'At least 20 characters.'} {board.pins.length} records on your board.</p>
      <Alert>{failure}</Alert>
      <Button disabled={busy || (!free && explanation.trim().length < 20)} onClick={submit}>{busy ? 'Grading…' : 'File the report'}</Button>
    </>
  )
}
