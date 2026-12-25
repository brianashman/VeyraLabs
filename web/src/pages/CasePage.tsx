import { Aimed as Shown, useAim } from '../places/aim'
import { keyName, keyOf, walkNames, roomKeys } from '../places/feel'
import { dev } from '../lib/dev'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { cases, evidenceOf, fromTicket, place } from '../cases/problems'
import { jobs, load, titles, verdict } from '../cases/clinicSite'
import { createCaseScene, type Aimed } from '../cases/scene'
import { cannotSaveTalk } from '../cases/talk/cannotSave'
import { accountTalk, reports, starterTalk } from '../cases/talk/others'
import { moments } from '../cases/talk/moments'
import { Talk } from '../places/TalkPanel'
import { Ending, ShiftReport } from '../places/Ending'
import { useKept } from '../places/reports'
import { Told } from '../places/Told'
import { bothWays, changed, newLog, note, results, summary, type Log } from '../cases/told'
import { done as stepsBetween } from '../cases/powershell'
import { beats, canSignIn, LAST, leftOpen, screenNow, slow, waiting } from '../cases/later'
import { Notice, type Message } from '../places/Phone'
import { heard, pending, stranger, type PeopleState } from '../places/talk'
import { KeyHelp, Phone } from '../places/Phone'
import { PhoneButton } from '../places/PhoneShell'
import { SoundControls, SoundLevels } from '../places/SoundLevels'
import type { Case, Evidence } from '../cases/types'
import type { Site } from '../site/model'
import { Button, Loading, Page } from '../components/ui'
import { useApi, type Exercise } from '../lib/api'
import { usePrefs } from '../lib/prefs'
import { useFill } from '../lib/useFill'
import { reached } from '../places/progress'
import { Sheet, Corner, TaskCard } from '../places/ui'
import { Desktop, type Program } from '../screens/Desktop'
import { Graded, PowerShell, ServerScreen, TryIt, type Terminal } from './CaseMachine'

// Only the computer in the clinic needs it, so it is fetched when someone sits down there.
const ServerDesktop = lazy(() => import('../cases/ServerDesktop').then((m) => ({ default: m.ServerDesktop })))

export default function CasePage() {
  const { id = 'win-share-cannot-save' } = useParams()
  const { data, error } = useApi<Exercise[]>('/api/exercises')
  if (cases[id]) return <Room key={id} story={cases[id]} />
  if (!data) return <Loading error={error} />
  // Only Windows Server problems belong in this building.
  const exercise = data.find((e) => e.id === id && (e.id.startsWith('win-')))
  return exercise ? <Room key={id} story={fromTicket(exercise)} /> : <Page title="No such case">There is no case by that name.</Page>
}

const stored = (key: string): Evidence['id'][] => { try { return JSON.parse(localStorage.getItem(key) ?? '[]') as Evidence['id'][] } catch { return [] } }

function Room({ story }: { story: Case }) {
  const host = useRef<HTMLDivElement>(null)
  const main = useFill()
  const [items] = useState(() => evidenceOf(story))
  const scene = useRef<ReturnType<typeof createCaseScene>>(undefined)
  const aim = useAim<Aimed>()
  // The line a used thing gave, and what has reached the phone.
  const [said, setSaid] = useState('')
  // What has reached the phone, in the order it came.
  const [messages, setMessages] = useState<Message[]>([])
  const [seen, setSeen] = useState(0)
  const [locked, setLocked] = useState(false)
  const [open, setOpen] = useState<Evidence | 'notebook' | 'brief' | 'phone' | 'keys' | { talk: string } | undefined>('brief')
  const talk = typeof open === 'object' && 'talk' in open ? open.talk : undefined
  const sheetOpen = typeof open === 'object' && !('talk' in open) ? open : undefined
  const key = `veyralabs.case.${story.exercise?.id ?? story.id}`
  const [found, setFound] = useState(() => stored(key))
  // Which choice was made for each question.
  const [picked, setPicked] = useState<number[]>(() => { try { return JSON.parse(localStorage.getItem(`${key}.picked`) ?? '[]') as number[] } catch { return [] } })
  const [failed, setFailed] = useState(false)
  const job = story.machine
  const [site, setSite] = useState<Site | undefined>(() => job && load(job, localStorage.getItem(`${key}.site`)))
  const [tried, setTried] = useState(false)
  const [terminal, setTerminal] = useState<Terminal>({ lines: [] })
  useEffect(() => { if (site) localStorage.setItem(`${key}.site`, JSON.stringify(site)) }, [site, key])
  useEffect(() => dev('site', { get: () => site, set: setSite }))
  useEffect(() => dev('found', { get: () => found, set: setFound }))
  // What the people remember, kept with the case.
  const [people, setPeople] = useState<PeopleState>(() => { try { return JSON.parse(localStorage.getItem(`${key}.people`) ?? '{}') as PeopleState } catch { return {} } })
  useEffect(() => { localStorage.setItem(`${key}.people`, JSON.stringify(people)) }, [people, key])
  const characters = job === 'account' ? accountTalk : job === 'starter' ? starterTalk : cannotSaveTalk
  const { set } = usePrefs()
  const navigate = useNavigate()

  useEffect(() => {
    try {
      scene.current = createCaseScene(host.current!, place, items, { aim: aim.set, use: setOpen, talk: (id) => setOpen({ talk: id }), said: setSaid, locked: setLocked })
    } catch { setFailed(true) }
    return () => { scene.current?.dispose(); scene.current = undefined }
  }, [items])
  useEffect(() => {
    scene.current?.pause(!!open)
    scene.current?.talk(typeof open === 'object' && 'talk' in open ? open.talk : undefined)
    if (typeof open === 'object' && 'id' in open && open.id !== 'console') setFound((had) => had.includes(open.id) ? had : [...had, open.id])
  }, [open])
  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(found))
  }, [found, key])
  useEffect(() => {
    if (!said) return
    const gone = window.setTimeout(() => setSaid(''), 4000)
    return () => window.clearTimeout(gone)
  }, [said])
  const finished = useRef(false)
  // Only what others wrote is news.
  const incoming = messages.filter((m) => !m.mine)
  if (open === 'phone' && seen !== incoming.length) setSeen(incoming.length)
  const [tested, setTested] = useState(site)
  const now = useRef(site)
  const reported = useRef('')
  useEffect(() => { now.current = site }, [site])
  // What somebody sends while the job is still broken. Nobody complains about a thing that already works.
  useEffect(() => {
    const due = (story.messages ?? []).map((m) => window.setTimeout(() => {
      if (finished.current || job && now.current && verdict(job, now.current) !== 'broken') return
      setMessages((had) => [...had, m])
      scene.current?.message()
    }, m.after * 1000))
    return () => { for (const t of due) window.clearTimeout(t) }
  }, [story, job])
  useEffect(() => {
    const report = reports[story.exercise?.id ?? story.id ?? '']
    const desk = job === 'account' && sheetOpen?.id === 'console'
    if (!report || !site || site === tested || !desk && (sheetOpen?.id === 'console' || sheetOpen?.id === 'screen')) return
    const due = window.setTimeout(() => {
      if (report.say({ site, read: [] }) === reported.current) return setTested(site)
      if (desk) {
        reported.current = report.say({ site, read: [] })
        setMessages((had) => [...had, { from: report.from, text: reported.current }])
        return setTested(site)
      }
      // Ana gets up and goes to try it. What is said is what is true when she gets there.
      const sent = scene.current?.send(() => {
        const at = now.current!
        setTested(at)
        const text = report.say({ site: at, read: [] })
        reported.current = text
        setMessages((had) => [...had, { from: report.from, text }])
        setSaid(`${report.from}, at the laptop: “${text}”`)
        scene.current?.message()
      })
      if (sent) setTested(site)
    }, desk ? 7000 : 1500)
    return () => window.clearTimeout(due)
  }, [site, tested, sheetOpen, story, job])
  // What somebody there would come out with, sent to the desktop as a message that can be answered.
  const atDesktop = job === 'account' && sheetOpen?.id === 'console'
  useEffect(() => {
    if (!atDesktop || !site) return
    const due = window.setTimeout(() => {
      for (const [id, list] of Object.entries(moments.account)) {
        const memory = people[id] ?? stranger
        const moment = pending({ ...accountTalk[id], moments: list }, { site, read: found, waiting: 0 }, memory)
        if (!moment) continue
        const from = id === 'ana' ? 'Ana' : id === 'okafor' ? 'Dr. Okafor' : accountTalk[id].name
        const message: Message = { from, text: moment.say }
        message.replies = moment.replies.map(([ask, answer, mood]) => ({ text: ask, pick: () => {
          setMessages((had) => [...had.map((m) => m === message ? { from, text: m.text } : m), { from, text: ask, mine: true }, { from, text: answer }])
          setPeople((all) => ({ ...all, [id]: heard(moment, all[id] ?? stranger, mood) }))
        } }))
        setMessages((had) => [...had, message])
        setPeople((all) => ({ ...all, [id]: heard(moment, all[id] ?? stranger) }))
        return
      }
    }, 4000)
    return () => window.clearTimeout(due)
  }, [atDesktop, site, people, found])
  // The server and the user's computer are used full size; everything else is a sheet to read.
  const sheet = 'absolute top-1/2 left-1/2 flex max-h-[85%] w-[min(36rem,92%)] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 overflow-y-auto border border-line bg-surface p-5'
  const computer = !!job && (sheetOpen?.id === 'console' || sheetOpen?.id === 'screen')
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      // Letters typed into a field are not commands.
      if (e.key !== 'Escape' && (e.target instanceof HTMLSelectElement || (e.target instanceof HTMLInputElement && e.target.type === 'text'))) return
      if (e.key === 'Escape') setOpen(undefined)
      else if (e.key === 'Tab' && !open) { e.preventDefault(); setOpen('notebook') }
      else if (keyOf(e) === 'p' && !open) { e.stopImmediatePropagation(); setOpen('phone') }
      else if (e.key === '?' && !open) setOpen('keys')
      else if (keyOf(e) === 'e' && sheetOpen && !computer) { e.stopImmediatePropagation(); setOpen(undefined) }
    }
    return roomKeys(press, true)
  }, [open, computer, sheetOpen])

  const clues = items.filter((i) => i.id !== 'console').length
  const solved = story.questions.every((q, i) => q.choices[picked[i]]?.right)
  // A job fixed by hand is done when its checks pass; one that only asks for a theory, when the theory is right.
  const done = job && site ? verdict(job, site) === 'fixed' : story.questions.length > 0 && solved
  useEffect(() => { finished.current = done }, [done])
  // What happens is noted as it goes, so the report is there the moment the job is done.
  const [log, setLog] = useState<Log>(() => { try { return (JSON.parse(localStorage.getItem(`${key}.log`) ?? 'null') as Log | null) ?? newLog(job, site) } catch { return newLog(job, site) } })
  useEffect(() => { localStorage.setItem(`${key}.log`, JSON.stringify(log)) }, [log, key])
  useEffect(() => { if (job && site) setLog((had) => changed(had, job, site)) }, [job, site])
  useEffect(() => { setLog((had) => items.filter((i) => found.includes(i.id) && i.clue).reduce((all, i) => note(all, `You found out: ${i.clue}`), had)) }, [found, items])
  useEffect(() => { setLog((had) => messages.reduce((all, m) => note(all, `${m.mine ? 'You to ' : ''}${m.from}: ${m.text}`), had)) }, [messages])
  // The ending comes once, when the job is done and the player has stepped back from whatever they were doing.
  const [ending, setEnding] = useState<'shown' | 'report'>()
  const [left, setLeft] = useState(false)
  useEffect(() => {
    if (done && !open && !log.ended) { setLeft(false); setEnding('shown'); setLog((had) => ({ ...had, ended: true })) }
  }, [done, open, log.ended])
  const outcome = results(job, site, story.questions.map((q) => q.ask))
  // Time passes while the player is in the room, and stands still while they are at a computer: nobody is hurried there.
  const wrong = job && site ? leftOpen(job, site) : undefined
  const [clock, setClock] = useState({ all: 0, open: 0, wrong })
  useEffect(() => dev('clock', { get: () => clock, set: setClock }))
  const busy = computer || !!ending || open === 'brief'
  useEffect(() => {
    if (busy) return
    const each = window.setInterval(() => setClock((c) => ({ all: c.all + 1, open: c.wrong === wrong ? c.open + 1 : 0, wrong })), 1000)
    return () => window.clearInterval(each)
  }, [busy, wrong])
  const since = clock.wrong === wrong ? clock.open : 0
  // What a person here has noticed: two warnings, then a last chance.
  const noticed = useRef(new Set<string>())
  const [seeing, setSeeing] = useState<{ wrong: string; screen?: string[] }>()
  useEffect(() => {
    if (!job) return
    const tell = (from: string, text: string, key: string, walk?: 'sam', screen?: string[]) => {
      if (noticed.current.has(key)) return
      noticed.current.add(key)
      const arrive = () => {
        if (screen && wrong) setSeeing({ wrong, screen })
        setMessages((had) => [...had, { from, text }])
        setSaid(`${from}: “${text}”`)
        scene.current?.message()
      }
      if (!walk || !scene.current?.send(arrive, walk)) arrive()
    }
    if (wrong) for (const b of beats(wrong, job)) if (since >= b.at) tell(b.from, b.text, `${wrong}:${b.at}`, b.walk, b.screen)
    if (!done && !wrong && clock.all >= slow[job].at) tell(slow[job].from, slow[job].text, 'slow')
  }, [job, wrong, since, clock.all, done])
  // Left open past the last chance: the day goes on with it.
  if (wrong && since >= LAST && !left && !open && !ending) { setLeft(true); setEnding('shown') }
  if (!wrong && left) setLeft(false)
  // Said over the ending: the last warning when it was left open, and otherwise how it stands now, never an old warning.
  const word = left ? messages.findLast((m) => !m.mine)?.text : job && site ? reports[story.exercise?.id ?? story.id ?? '']?.say({ site, read: [] }) : undefined
  // The room shows how things stand.
  useEffect(() => {
    if (!job || !site) return
    scene.current?.set({
      waiting: done ? 0 : waiting(clock.all),
      morgan: job === 'account' ? (canSignIn(site) ? 'laptop' : 'desk') : undefined,
      grace: job === 'starter' ? (done || (site.devices.grace.vlan && Object.keys(site.accounts).length > 3) ? 'laptop' : 'chair') : undefined,
    })
    // The server's monitor says so while one of its services is down.
    scene.current?.write('console', Object.values(site.devices.server.services ?? {}).some((s) => s.state !== 'running') ? ['Server Manager', '1 service', 'stopped'] : undefined)
    scene.current?.write('screen', seeing && seeing.wrong === wrong ? seeing.screen : screenNow(job, site))
  }, [job, site, done, clock.all, seeing, wrong])
  useEffect(() => {
    localStorage.setItem(`${key}.picked`, JSON.stringify(picked))
    if (found.length || tried) reached(story.exercise?.id ?? story.id!, done ? 'done' : 'started')
  }, [picked, found, tried, done, key, story])
  /** The one thing to do now. */
  const next = () => {
    if (done) return 'Done. Nothing else is needed here.'
    const how = job && site ? verdict(job, site) : undefined
    if (how === 'unsafe') return 'It works, but it is not safe yet. Check your fix on the phone (P) to see why.'
    if (log.steps?.length) return 'Not done yet. Try it from the laptop in the consulting room, or check your fix on the phone (P) to see what is missing.'
    if (job === 'starter') return 'Read the form at the front desk, make the account at the server, then set up the laptop.'
    if (!story.questions.length) return 'Find the fault, fix it, then check your work on the phone (P).'
    if (found.length < story.enough && !solved) return 'Find out what is wrong. Read the notes, screens and printouts in the rooms, and talk to people.'
    if (!solved) return 'Say what you think is wrong, in the notebook (Tab).'
    return 'Fix it at the server in the records room, then try it from the laptop in the consulting room.'
  }
  const report = ending ? { title: story.title, job: place.name, results: outcome, summary: summary(log, found.length, clues, job), timeline: log.facts, stopped: [], commands: bothWays(log), commandsTitle: 'What you changed, both ways' } : undefined
  const kept = useKept(report)
  return (
    <main ref={main} id="main" data-lenis-prevent className="relative overflow-hidden bg-[#0d121b]">
      <div ref={host} className="room-host absolute inset-0" />
      {failed && <p className="absolute inset-x-5 top-5 border border-warn bg-surface p-4">This computer could not draw the 3D room.</p>}
      <Corner notices={<>{open !== 'brief' && <TaskCard task={{
        goal: story.brief,
        next: next(),
        careful: 'People are working here. Change only what the fault needs.',
      }} />}</>}>
        <h1 className="font-serif text-lg font-semibold">{story.title}</h1>
        {done
          ? <p className="text-sm font-semibold text-good">Job done, and it is safe.</p>
          : <p className="text-sm text-muted">{story.questions.length ? `${found.length} of ${clues} clues read` : 'P shows the job on your phone'}</p>}
      </Corner>
      {!open && !ending && incoming.length > seen && <Notice key={incoming.length} from={incoming[incoming.length - 1].from} text={incoming[incoming.length - 1].text} open={() => setOpen('phone')} />}
      {ending === 'shown' && !open && (
        <Ending wait={5000} bad={left} stamp={left ? 'Not safe' : 'Job done'} title={left ? 'It works, but it was not left safe' : job ? 'Fixed, and safe' : 'You found the fault'}
          sentence={word ? `“${word}”` : job ? 'Every check passes. The people here can get on with their work.' : 'You were right about the cause, and you found what shows it.'}
          points={(left ? outcome.filter((r) => !r.ok) : outcome.slice(0, 3)).map((r) => ({ ...r, detail: left ? r.detail : r.name }))}
          actions={<>
            <Button size="sm" onClick={() => setEnding('report')}>Read the report</Button>
            <Button size="sm" variant="secondary" onClick={() => setEnding(undefined)}>{left ? 'Go back and put it right' : 'Keep looking around'}</Button>
            <Button size="sm" variant="secondary" onClick={() => navigate('/places')}>All places</Button>
          </>} />
      )}
      {ending === 'report' && (
        <ShiftReport {...report!} ai={<Told id={kept} />} close={() => setEnding(undefined)}
          actions={<>
            <Button size="sm" onClick={() => setEnding(undefined)}>Keep looking around</Button>
            <Button size="sm" variant="secondary" onClick={() => navigate('/places')}>All places</Button>
          </>} />
      )}
      {!open && !ending && <PhoneButton unread={messages.length > seen} raise={() => setOpen('phone')} />}
      {!open && !ending && (
        <>
          <span aria-hidden className="crosshair pointer-events-none absolute top-1/2 left-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80" />
          <Shown at={aim}>{(aim) => aim && <p className="pointer-events-none absolute top-[calc(50%+11rem)] left-1/2 -translate-x-1/2 border border-line bg-surface/92 px-3 py-1.5 text-sm font-semibold whitespace-nowrap"><kbd>{keyName('e')}</kbd> {'deed' in aim || 'who' in aim ? aim.name : `Read: ${aim.name}`}</p>}</Shown>
          {said && <p role="status" className="pointer-events-none absolute top-[calc(50%+8rem)] left-1/2 w-max max-w-[92%] -translate-x-1/2 bg-surface/92 px-3 py-1.5 text-sm">{said}</p>}
          <p className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 bg-surface/80 px-3 py-1 text-sm whitespace-nowrap text-muted">
            {locked ? walkNames() + ' walk' + ' · ' + keyName('e') + ' use · ' + keyName('p') + ' phone · Tab notebook · ? keys' : 'Click to look around · ' + keyName('p') + ' phone · ? keys'}
          </p>
          <div className="absolute top-4 right-4 flex max-w-[48%] flex-wrap justify-end gap-2">
            <Button size="sm" variant="secondary" className="bg-surface" onClick={() => navigate('/building')}>Leave the clinic</Button>
            <Button size="sm" onClick={() => setOpen('notebook')}>Notebook</Button>
            <SoundLevels change={(next) => scene.current?.sound(next)} />
          </div>
        </>
      )}
      {open === 'brief' && (
        <Sheet label="The call" title={story.title}>
          <p>{story.brief}</p>
          <p className="text-sm">{Object.values(cases).filter((c) => c !== story).map((c) => <Link key={c.title} to={`/case/${c.exercise?.id ?? c.id}`} className="link block">Also at {place.name.toLowerCase()}: {c.title}</Link>)}</p>
          <p className="text-sm text-muted">If something gets an outline when you look at it, you can read or use it. You can talk to people too, and P opens your phone. {story.questions.length ? `Read at least ${story.enough} things, then say what you think is wrong in the notebook.` : 'The work is done at the server and on the laptop.'}</p>
          <Button onClick={() => setOpen(undefined)}>Go in</Button>
        </Sheet>
      )}
      {open === 'phone' && (
        <Phone title={story.title} task={story.brief} hints={story.hints ?? []} messages={messages} sound={(next) => scene.current?.sound(next)} close={() => setOpen(undefined)}
          check={() => job && site ? <Graded job={job} site={site} />
            : <p role="status">{solved ? 'Your theory holds.' : 'Read more, then give your theory.'} <button type="button" className="link cursor-pointer" onClick={() => setOpen('notebook')}>Open the notebook</button></p>} />
      )}
      {open === 'keys' && <KeyHelp close={() => setOpen(undefined)} />}
      {talk && site && characters[talk] && (
        <Talk key={talk} character={{ ...characters[talk], moments: job ? moments[job][talk] : undefined }} world={{ site, read: found, waiting: done ? 0 : waiting(clock.all) }} memory={people[talk]} remember={(memory) => setPeople((had) => ({ ...had, [talk]: memory }))} close={() => setOpen(undefined)} />
      )}
      {computer && job && site && (() => {
        const open = sheetOpen!
        const serving = open.id === 'console'
        // Each change is noted with how it was made, for the report.
        const change = (typed: boolean) => (to: Site) => {
          setLog((had) => ({ ...had, steps: [...(had.steps ?? []), ...stepsBetween(site, to).map((s) => ({ ...s, typed }))] }))
          setSite(to)
        }
        const restart = () => { const fresh = jobs[job].site(); setSite(fresh); setLog(newLog(job, fresh)); setTerminal({ lines: [] }); setEnding(undefined); setLeft(false) }
        // The first job whose server has a whole desktop.
        if (serving && job === 'account') return <Suspense><ServerDesktop covered={(yes) => scene.current?.cover(yes)} sound={<SoundControls change={(next) => scene.current?.sound(next)} />} job={job} messages={messages} brief={story.brief} asks={['J. Morgan can sign in.', 'J. Morgan can open the stock list on the server.', 'Nobody is given more than they need.']}
          tried={tried} restart={restart} site={site} change={change(false)} typed={change(true)} terminal={terminal} show={setTerminal} close={() => setOpen(undefined)} /></Suspense>
        // The shell comes first, so that on opening it is at the top, with its command line in view.
        const programs: Program[] = [
          ...(serving ? [{ id: 'shell', title: 'Windows PowerShell', dark: true, wide: true, closed: true, body: <PowerShell site={site} change={change(true)} terminal={terminal} show={setTerminal} /> }] : []),
          serving
            ? { id: 'work', title: titles[job].server, body: <ServerScreen job={job} site={site} change={change(false)} /> }
            : { id: 'work', title: titles[job].user, body: <div className="contents" onClick={() => setTried(true)}><TryIt job={job} site={site} change={change(false)} /></div> },
          { id: 'about', title: open.title, dark: true, body: (
            <>
              {open.text.map((line) => <p key={line} className="text-sm">{line}</p>)}
              {serving && <p className="text-sm text-muted">Work in the window, or type in Windows PowerShell (on the taskbar). Then try it from the computer in the consulting room. <button type="button" className="link cursor-pointer" onClick={restart}>Start the job again</button></p>}
              {tried && <Graded job={job} site={site} />}
            </>
          ) },
        ]
        return <Desktop system="windows" covered={(yes) => scene.current?.cover(yes)} name={serving ? 'File server' : open.title} note="Simulated computer" programs={programs} close={() => setOpen(undefined)} />
      })()}
      {sheetOpen && !computer && (
        <section aria-label={sheetOpen.title} className={sheet}>
          <h2 className="font-serif text-xl font-semibold">{sheetOpen.title}</h2>
          {sheetOpen.text.map((line) => <p key={line} className={line.includes('\\') && line.length < 60 ? 'font-mono text-sm' : ''}>{line}</p>)}
          <p className="text-sm text-muted">Added to your notebook.</p>
          <Button onClick={() => setOpen(undefined)}>Put it back <kbd>{keyName('e')}</kbd></Button>
        </section>
      )}
      {open === 'notebook' && (
        <section aria-label="Notebook" className={sheet}>
          <h2 className="font-serif text-xl font-semibold">Notebook</h2>
          {found.length === 0 && <p className="text-muted">Nothing yet. Look around and ask around.</p>}
          <ul className="list-disc pl-5 text-sm">{items.filter((e) => found.includes(e.id)).map((e) => <li key={e.id}>{e.clue}</li>)}</ul>
          {found.length < story.enough ? <p className="text-sm text-muted">Read {story.enough - found.length} more, then say here what you think is wrong.</p> : story.questions.map((q, i) => {
            if (i > 0 && !story.questions[i - 1].choices[picked[i - 1]]?.right) return null
            const choice = q.choices[picked[i]]
            return (
              <fieldset key={q.ask} className="flex flex-col gap-1.5">
                <legend className="mb-1 font-semibold">{q.ask}</legend>
                {q.choices.map((c, j) => (
                  <label key={c.text} className="flex cursor-pointer items-center gap-2 text-sm">
                    <input type="radio" name={q.ask} checked={picked[i] === j} onChange={() => setPicked([...picked.slice(0, i), j])} /> {c.text}
                  </label>
                ))}
                {choice && <p role="status" className={choice.right ? 'text-sm font-semibold text-good' : 'text-sm font-semibold text-warn'}>{choice.right ? 'Yes. ' : 'No. '}{choice.why}</p>}
              </fieldset>
            )
          })}
          {job && site && (tried || done) && <Graded job={job} site={site} />}
          {story.exercise && (solved || (job && site && verdict(job, site) === 'fixed')) && (
            <div className="flex flex-col gap-2 border-t border-line pt-3">
              <p className="text-sm">Now prove it on a real machine. “{story.exercise!.name}” breaks a server the same way; it needs your own lab VM.</p>
              <Button onClick={() => { set({ system: story.exercise!.system }); navigate(`/problems?open=${story.exercise!.id}`) }}>Fix it on a server</Button>
            </div>
          )}
          <Button variant="secondary" onClick={() => setOpen(undefined)}>Close</Button>
        </section>
      )}
    </main>
  )
}
