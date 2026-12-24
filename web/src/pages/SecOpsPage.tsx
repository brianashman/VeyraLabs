import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { createCaseScene } from '../cases/scene'
import type { Evidence, Place } from '../cases/types'
import CaseDebrief from '../components/CaseDebrief'
import { BoardEditor, useBoard } from '../components/EvidenceBoard'
import LogExplorer from '../components/LogExplorer'
import { Alert, Button, Loading } from '../components/ui'
import { post, useApi, type Attempt } from '../lib/api'
import { stamp, type Case, type LogPage } from '../lib/investigation'
import { useFill } from '../lib/useFill'
import { makeRoom } from '../secops/room'
import { incidents, type IncidentKey } from '../secops/incidents'
import { consoles } from '../secops/sim'
import { baySpots, investigation, seed, spots, unknownName, type Spot } from '../secops/story'
import { CameraReplay, RuleEditor, SiteLog, Terminal, weekOf } from '../secops/Tools'
import type { Site, SiteEvent } from '../site/model'
import { swipe } from '../site/physical'
import { grade, type Graded } from '../site/scenario'

const key = 'veyralabs.secops'
let starting: Promise<string> | undefined

/** The attempt this room works on: the one kept in this browser, or a new one of the same incident. */
function open(fresh: boolean): Promise<string> {
  return starting ??= (async () => {
    const kept = localStorage.getItem(`${key}.attempt`)
    if (kept && !fresh) {
      const had = await fetch(`/api/attempts/${kept}`)
      if (had.ok && ((await had.json()) as Attempt).status !== 'abandoned') return kept
    }
    const next = await post<Attempt>('/api/investigations', { id: investigation, seed })
    localStorage.setItem(`${key}.attempt`, next.id)
    localStorage.removeItem(`${key}.read`)
    localStorage.removeItem(`${key}.site.beacon`)
    return next.id
  })().finally(() => { starting = undefined })
}

export default function SecOpsPage() {
  const [id, setId] = useState('')
  const [which, setWhich] = useState<IncidentKey>(() => localStorage.getItem(`${key}.incident`) === 'bay' ? 'bay' : 'beacon')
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
  const [aim, setAim] = useState<Spot>()
  const [locked, setLocked] = useState(false)
  const [open, setOpen] = useState<Spot | 'notebook' | 'brief' | 'night' | undefined>('brief')
  const readKey = bay ? `${key}.read.bay` : `${key}.read`
  const [found, setFound] = useState(() => stored(readKey))
  const [failed, setFailed] = useState(false)
  const board = useBoard(attempt.id)
  const navigate = useNavigate()
  const sheets = places.filter((s) => !s.tool)
  const siteKey = `${key}.site.${which}`
  const [site, setSite] = useState<Site>(() => {
    try { return JSON.parse(localStorage.getItem(siteKey)!) as Site ?? incident.site() } catch { return incident.site() }
  })
  const [logs, setLogs] = useState<Record<string, string[]>>({})
  const [week, setWeek] = useState<SiteEvent[]>([])
  const [result, setResult] = useState<Graded[]>()
  const [ended, setEnded] = useState(false)
  // The warehouse's records are the simulated site's own; the first incident's are the investigation's.
  useEffect(() => { if (!bay) void weekOf(attempt.id).then(setWeek).catch(() => {}) }, [attempt.id, bay])
  const records = bay ? site.events : week
  useEffect(() => { localStorage.setItem(siteKey, JSON.stringify(site)) }, [site, siteKey])
  useEffect(() => {
    room.setSite(site)
    room.setLive({ rows: ended && result ? result.map((c) => [`${c.ok ? '+' : '-'} ${c.name}`, c.ok]) : incident.live(site), night: ended })
  }, [site, ended, result, room, incident])
  // A change after a night means that night no longer describes the building.
  useEffect(() => { setEnded(false) }, [site])
  // Walking up to the rack room door is a badge read like any other.
  useEffect(() => { room.onDoor(() => setSite((s) => s.premises?.player ? swipe(s, 'rack', s.premises.player).site : s)) }, [room])
  const pass = () => {
    const before = bay ? site : { ...site, events: [...week, ...site.events] }
    setResult(grade(incident, incident.night!(before)))
    setEnded(true)
    setOpen('night')
  }

  useEffect(() => {
    try {
      scene.current = createCaseScene(host.current!, room.place as unknown as Place, places as unknown as Evidence[], {
        aim: (item) => setAim(item as unknown as Spot | undefined),
        use: (item) => setOpen(item as unknown as Spot),
        locked: setLocked,
      })
    } catch { setFailed(true) }
    return () => { scene.current?.dispose(); scene.current = undefined }
  }, [room, places])

  // The video wall shows what the records really hold.
  useEffect(() => {
    if (bay) return
    const ask = (q: string) => fetch(`/api/investigations/${attempt.id}/logs?${q}`).then((r) => r.json() as Promise<LogPage>)
    void Promise.all([ask('source=dns.zeek&groupBy=query'), ask(`source=dns.zeek&text=${unknownName}`)]).then(([all, odd]) => {
      // The records fit on one page, so each day is counted from them.
      const days = ['Mon 2', 'Tue 3', 'Wed 4', 'Thu 5', 'Fri 6', 'Sat 7', 'Sun 8'].map((name, i): [string, number] =>
        [name, odd.events.filter((e) => e.time.startsWith(`2026-03-0${i + 2}`)).length])
      room.setWatch({ names: all.groups.slice(0, 7).map((g) => [g.value, g.count]), days, total: odd.total })
    }).catch(() => {})
  }, [attempt.id, room, bay])

  useEffect(() => {
    room.setPins(board.pins.map((p) => ({ when: stamp(p.time), host: p.host, summary: p.summary, shows: story.stages.find((s) => s.id === p.stage)?.text ?? '' })))
  }, [board.pins, story.stages, room])
  useEffect(() => {
    scene.current?.pause(!!open)
    if (open && typeof open !== 'string' && !open.tool) setFound((had) => had.includes(open.id) ? had : [...had, open.id])
  }, [open])
  useEffect(() => {
    localStorage.setItem(readKey, JSON.stringify(found))
    for (const f of found) scene.current?.read(f as Evidence['id'])
  }, [found, readKey])
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement
      if (e.key === 'Escape') setOpen(undefined)
      else if (e.key === 'Tab' && !open) { e.preventDefault(); setOpen('notebook') }
      else if (e.key.toLowerCase() === 'e' && !typing && open && typeof open !== 'string' && !open.tool) { e.stopImmediatePropagation(); setOpen(undefined) }
    }
    window.addEventListener('keydown', press, true)
    return () => window.removeEventListener('keydown', press, true)
  }, [open])

  const sheet = 'absolute top-1/2 left-1/2 flex max-h-[88%] w-[min(34rem,92%)] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 overflow-y-auto border border-line bg-surface p-5'
  const wide = 'absolute inset-4 flex flex-col gap-3 overflow-hidden border border-line bg-surface p-4'
  const close = <Button size="sm" variant="secondary" onClick={() => setOpen(undefined)}>Step back <kbd>Esc</kbd></Button>
  const tool = open && typeof open !== 'string' ? open.tool : undefined
  const opened = tool ? incident.consoles[tool] : undefined
  return (
    <main ref={main} id="main" data-lenis-prevent className="relative overflow-hidden bg-[#0d121b]">
      <div ref={host} className="absolute inset-0" />
      {failed && <p className="absolute inset-x-5 top-5 border border-warn bg-surface p-4">This computer could not draw the 3D room.</p>}
      <header className="pointer-events-none absolute top-4 left-4 border-l-3 border-warn bg-surface/85 py-2 pr-4 pl-3">
        <h1 className="font-serif text-lg font-semibold">{incident.title}</h1>
        <p className="text-sm text-muted">{found.length} of {sheets.length} things read{bay ? '' : ` · ${board.pins.length} records pinned`}</p>
      </header>
      {!open && (
        <>
          <span aria-hidden className="pointer-events-none absolute top-1/2 left-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80" />
          {aim && <p className="pointer-events-none absolute bottom-12 left-1/2 -translate-x-1/2 border border-line bg-surface/92 px-3 py-1.5 text-sm font-semibold whitespace-nowrap"><kbd>E</kbd> {aim.tool ? 'Use' : 'Read'}: {aim.name}</p>}
          <p className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 bg-surface/80 px-3 py-1 text-sm whitespace-nowrap text-muted">
            {locked ? 'W A S D walk · E use · Tab notebook · Esc free the mouse' : 'Click to look around · Tab opens the notebook'}
          </p>
          <div className="absolute top-4 right-4 flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => navigate('/building')}>Leave the room</Button>
            <Button size="sm" variant="secondary" onClick={() => setOpen('notebook')}>Notebook</Button>
            <Button size="sm" disabled={!bay && !week.length} onClick={pass}>Let the night pass</Button>
          </div>
        </>
      )}
      {open === 'brief' && (
        <section aria-label="The call" className={sheet}>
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
          <Button variant="secondary" onClick={() => choose(bay ? 'beacon' : 'bay')}>Take the other call: {incidents[bay ? 'beacon' : 'bay'].title}</Button>
        </section>
      )}
      {open && typeof open !== 'string' && !open.tool && (
        <section aria-label={open.title} className={sheet}>
          <h2 className="font-serif text-xl font-semibold">{open.title}</h2>
          {open.lines.length > 0 && (
            <div className="border border-line bg-[#f4f1e8] px-4 py-3 font-mono text-base leading-relaxed whitespace-pre-wrap text-[#1c211f]">{open.lines.join('\n')}</div>
          )}
          {open.text.map((line) => <p key={line}>{line}</p>)}
          <p className="text-sm text-muted">Added to your notebook.</p>
          <Button onClick={() => setOpen(undefined)}>Put it back <kbd>E</kbd></Button>
        </section>
      )}
      {open === 'notebook' && (
        <section aria-label="Notebook" className={sheet}>
          <h2 className="font-serif text-xl font-semibold">Notebook</h2>
          {found.length === 0 && <p className="text-muted">Nothing yet. Look for amber dots.</p>}
          <ul className="list-disc pl-5 text-sm">{sheets.filter((s) => found.includes(s.id)).map((s) => <li key={s.id}>{s.clue}</li>)}</ul>
          <Button variant="secondary" onClick={() => setOpen(undefined)}>Close</Button>
        </section>
      )}
      {tool === 'console' && (
        <section aria-label="Analyst console" className={wide}>
          <div className="flex items-center justify-between gap-3"><h2 className="font-serif text-xl font-semibold">Analyst console{bay ? '' : ` · ${board.pins.length} pinned`}</h2>{close}</div>
          {bay ? <SiteLog events={site.events} /> : <div className="min-h-0 flex-1">
            <LogExplorer explain={{ attemptId: attempt.id }} url={`/api/investigations/${attempt.id}/logs`} sources={story.sources} hosts={story.hosts}
              actions={(event) => attempt.status === 'active' && (
                <Button size="sm" variant="secondary" className="mt-2" disabled={board.full && !board.has(event.id)} onClick={() => board.has(event.id) ? board.remove(event.id) : board.pin(event)}>
                  {board.has(event.id) ? 'Remove from board' : 'Add to board'}
                </Button>
              )} />
          </div>}
        </section>
      )}
      {opened && (
        <section aria-label={consoles[opened].title} className={`${sheet} w-[min(46rem,94%)]`}>
          <h2 className="font-serif text-xl font-semibold">{consoles[opened].title}</h2>
          <Terminal key={opened} device={opened} site={site} onSite={setSite} lines={logs[opened] ?? []} onLines={(lines) => setLogs((all) => ({ ...all, [opened]: lines }))} />
          {close}
        </section>
      )}
      {tool === 'cameras' && (
        <section aria-label="Camera recordings" className={`${sheet} w-[min(44rem,94%)]`}>
          <h2 className="font-serif text-xl font-semibold">Camera recordings</h2>
          <CameraReplay site={site} />
          {close}
        </section>
      )}
      {tool === 'rule' && (
        <section aria-label="Detection rule" className={sheet}>
          <h2 className="font-serif text-xl font-semibold">Detection rule</h2>
          <p className="text-sm text-muted">Catch the next attempt without flagging the people who work here.</p>
          <RuleEditor events={records} signals={incident.signals} saved={site.rules[0]} onSave={(rule) => setSite((s) => ({ ...s, rules: [rule] }))} />
          {close}
        </section>
      )}
      {open === 'night' && result && (
        <section aria-label="The morning after" className={`${sheet} w-[min(46rem,94%)]`}>
          <h2 className="font-serif text-xl font-semibold">{result.every((c) => c.ok) ? 'A quiet night' : 'The morning after'} · {result.filter((c) => c.ok).length} of {result.length}</h2>
          <ul className="flex flex-col gap-2">
            {result.map((c) => (
              <li key={c.name} className="border-b border-line pb-2">
                <p className={c.ok ? 'font-semibold text-good' : 'font-semibold text-warn'}>{c.ok ? '✓' : '✗'} {c.name}</p>
                <p className="text-sm">{c.detail}</p>
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted">Graded on how you left the network, the accounts, the server and your rule. Simulated; it adds no XP. Change anything and let another night pass.</p>
          <div className="flex gap-2">{close}<Button size="sm" variant="secondary" onClick={() => { setSite(incident.site()); setLogs({}); setResult(undefined); setOpen(undefined) }}>Reset the devices</Button></div>
        </section>
      )}
      {tool === 'board' && (
        <section aria-label="Evidence board" className={sheet}>
          <h2 className="font-serif text-xl font-semibold">Evidence board</h2>
          <p className="text-sm text-muted">Say what each record shows. Checked after you file the report.</p>
          <BoardEditor board={board} stages={story.stages} />
          {close}
        </section>
      )}
      {tool === 'report' && (
        <section aria-label="Incident report" className={`${sheet} w-[min(46rem,94%)]`}>
          <h2 className="font-serif text-xl font-semibold">Incident report</h2>
          <Report attempt={attempt} story={story} board={board} onChanged={onChanged} reload={reload} />
          <div className="flex flex-wrap gap-2">{close}{attempt.status !== 'active' && <Button size="sm" onClick={again}>Start the case over</Button>}</div>
        </section>
      )}
    </main>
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
