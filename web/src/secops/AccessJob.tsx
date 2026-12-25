/**
 * The remote access job: the security room, with a world that goes on while you work. The rules are in world/remote.ts;
 * this only shows them and passes on what is typed.
 */
import { Aimed, useAim } from '../places/aim'
import { keyName, keyOf, everyBeat, roomKeys } from '../places/feel'
import { screen, useScreen } from '../places/screen'
import { LastWarning } from './LastWarning'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { createCaseScene } from '../cases/scene'
import type { Evidence, Place } from '../cases/types'
import { Button } from '../components/ui'
import { useFill } from '../lib/useFill'
import Computer from '../places/Computer'
import { Notice, Phone } from '../places/Phone'
import { PhoneButton } from '../places/PhoneShell'
import { PhoneCall } from '../places/PhoneCall'
import { Inbox } from '../places/Inbox'
import { reached } from '../places/progress'
import { Hud, Sheet, useRoomKeys, type Task, PromptLine } from '../places/ui'
import { Desktop } from '../screens/Desktop'
import { Ending, ShiftReport } from '../places/Ending'
import { EventNote } from '../places/EventNote'
import { useKept } from '../places/reports'
import { Told } from '../places/Told'
import { lines, summary, turningPoints } from './told'
import { usePrefs } from '../lib/prefs'
import { calls as allCalls, people, type Reply } from '../world/dialogue'
import { outside, type World } from '../world/engine'
import { answerCall, greeting, learned, met, missedCalls, isCall, onTheLine, reply, ringing, tell } from '../world/people'
import { book, failed, goals, home, overnight, report, start, techniques, tick } from '../world/remote'
import { makeRoom } from './room'
import { asking, consoles, run, type Console } from './sim'
import { clock, faces, Talk, useRing, Wire } from './live'
import { accessSpots, type Spot } from './story'
import { SiteLog } from './Tools'

const KEY = 'veyralabs.secops.access'
type Saved = { world: World; calm: World; logs: Record<string, string[]> }

const fresh = (): Saved => {
  const world = start(Math.floor(Math.random() * 1e6))
  return { world, calm: world, logs: {} }
}
const load = (): Saved => {
  try { return (JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null) ?? fresh() } catch { return fresh() }
}
/** A moment worth going back to: no stranger can get in, none has, and nobody has their password. */
const calm = (w: World) => !w.holds.reachable && !w.holds.inside && !w.tally.stolen

const hints = [
  "Where to look: the help slip and the form on the manager’s desk. Look for who needs to get in, and the address they connect from.",
  "The firewall console is in the rack room. To see which connections are allowed now, type: show rules",
  "Let only that address through. At the firewall type: forward 3389 only <home address>   Do not use “any”: it lets the whole internet try to sign in.",
  "The it.admin password is old, so it could be guessed. At the domain controller type: Set-ADAccountPassword it.admin -Reset   Or lock accounts after wrong guesses: Set-ADDefaultDomainPasswordPolicy -Identity corp.example -LockoutThreshold 5",
  "Only if a stranger is already signed in: keep the server’s log (wevtutil epl Security evidence.evtx on the server), then cut it off at the firewall (isolate STO-RDS01). Change the password, then type: restore STO-RDS01",
]
const byPhone = ['ibrahim', 'marcus', 'devon']

/** What a note says when the room changes: where to look, what it is, and one sentence. */
const notes: Record<string, [string, string, string]> = {
  guess: ['On the video wall', 'Somebody is guessing a password', 'Wrong passwords for the account it.admin keep coming from one address outside.'],
  breakIn: ['On the server’s screen', 'A stranger got in', 'Somebody outside guessed the password and is signed in to STO-RDS01 as it.admin.'],
  firstCopy: ['On the video wall', 'Files are being copied', 'The stranger is copying the firm’s records out of the server.'],
  rename: ['On the server’s screen', 'Files are being locked', 'File names on the server change one after another, and staff cannot open those files.'],
  screens: ['On the floor', 'Screens are going dark', 'Staff computers stop working, one after another.'],
}

export default function AccessJob() {
  const host = useRef<HTMLDivElement>(null)
  const main = useFill()
  const navigate = useNavigate()
  const [{ world, calm: kept, logs }, setSaved] = useState(load)
  const [room] = useState(() => makeRoom(false))
  const scene = useRef<ReturnType<typeof createCaseScene>>(undefined)
  const aim = useAim<Spot>()
  const [locked, setLocked] = useState(false)
  const [open, setOpen] = useState<Spot | 'notebook' | 'brief' | 'phone' | 'end' | 'talk' | undefined>()
  // The job starts when the ringing phone is picked up.
  const [picked, setPicked] = useState(() => world.at > 0)
  const [found, setFound] = useState<string[]>([])
  const [thread, setThread] = useState<string>()
  const [talking, setTalking] = useState<{ who: string; words: string; replies?: Reply[] }>()
  const [failedDraw, setFailedDraw] = useState(false)
  const [ended, setEnded] = useState<World>()
  const [seen, setSeen] = useState(() => world.record.length)
  // Somebody rung from the phone is talked to on it; somebody standing there is not.
  const onLine = open === 'talk' && !!talking && byPhone.includes(talking.who)
  const over = failed(world) || !!ended
  const after = ended ?? world

  useEffect(() => { localStorage.setItem(KEY, JSON.stringify({ world, calm: kept, logs } satisfies Saved)) }, [world, kept, logs])

  const { prefs } = usePrefs()
  const practice = useRef(false)
  useEffect(() => { practice.current = prefs.jobEnds === false }, [prefs.jobEnds])
  const [reading_, setReading] = useState(false)
  // The world goes on once a second, except before the job starts, on the last page, and in a tab nobody is looking at.
  useScreen(!!open)
  const waiting = !picked || over
  useEffect(() => {
    if (waiting) return
    return everyBeat(() => {
      setSaved((had) => {
        const next = tick({ ...had.world, tally: { ...had.world.tally, noEnd: practice.current ? 1 : 0 } }, screen.up)
        return { ...had, world: next, calm: calm(next) ? next : had.calm }
      })
    })
  }, [waiting])

  useEffect(() => {
    try {
      scene.current = createCaseScene(host.current!, room.place as unknown as Place, accessSpots as unknown as Evidence[], {
        aim: (item) => aim.set(item as unknown as Spot | undefined),
        use: (item) => setOpen(item as unknown as Spot),
        locked: setLocked,
      })
    } catch { setFailedDraw(true) }
    return () => { scene.current?.dispose(); scene.current = undefined }
  }, [room])

  // The room shows the world: the wall, the monitor and the lamp.
  const s = world.site, forward = s.firewall.forwards[0].from
  const alarm = world.holds.inside ? 2 : 0
  useEffect(() => {
    room.setSite(world.site)
    room.setTrouble({ tries: world.tally.tries ?? 0, inside: world.holds.inside ? (world.site.devices.rds.sessions ?? []).find((x) => x.source && x.source !== home)?.source : undefined, renamed: !!world.tally.renamed && !!world.holds.inside, note: !!world.tally.note && !!world.holds.inside, dark: !!world.tally.dark && !!world.holds.inside, lost: failed(world), thrown: !!world.tally.thrown })
    room.setAlarm(alarm && (world.at % 2 ? 26 : 9))
    const signedIn = world.site.devices.rds.sessions ?? []
    room.setLive({ night: false, rows: [
      [`3389: ${forward === 'any' ? 'open to anyone' : forward === 'off' ? 'closed' : forward.join(', ')}`, forward !== 'any'],
      [`wrong passwords: ${world.tally.tries ?? 0}`, !world.holds.busy],
      [signedIn.length ? `signed in: ${signedIn.map((x) => x.user).join(', ')}` : 'nobody signed in', !world.holds.inside],
      [world.tally.copied ? `records sent out: ${world.tally.copied}%` : 'nothing sent out', !world.tally.copied],
    ] })
  }, [world, room, forward, alarm])

  // People are heard when they get in touch, and so is real harm.
  const news = world.record.slice(seen).filter((e) => e.kind === 'people' && !e.answer || e.harm)
  const latest = news[news.length - 1]
  useEffect(() => { if (latest) scene.current?.did(latest.harm ? 'refused' : 'card', [-4.8, 1.2, 6.75]) }, [latest?.id])
  const message = [...news].reverse().find((e) => e.from)
  // What the room shows, once each, the first time it happens.
  const happened = [...world.record.slice(seen)].reverse().find((e) => e.rule && notes[e.rule] && world.record.find((x) => x.rule === e.rule) === e)
  const happening = happened && { key: happened.rule!, where: `${clock(world.site.clock).slice(0, 5)} · ${notes[happened.rule!][0]}`, title: notes[happened.rule!][1], text: notes[happened.rule!][2] }
  const readPhone = open === 'phone'
  useEffect(() => { if (readPhone) setSeen(world.record.length) }, [readPhone, world.record.length])

  useEffect(() => {
    scene.current?.pause(!!open || over)
    // The room plays the ending: the player is turned to the wall, or to the person who speaks.
    if (over) scene.current?.attend(failed(world) ? [0, 1.9, -4.38] : faces.elena)
    if (open && typeof open !== 'string') {
      room.openUp(open.id)
      if (!open.tool) setFound((had) => had.includes(open.id) ? had : [...had, open.id])
    }
  }, [open, over, room])
  const reading = !!open && typeof open !== 'string' && !open.tool
  useRoomKeys(!!open, reading, () => setOpen(undefined), () => setOpen('notebook'))
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (!open && !e.ctrlKey && !e.metaKey && !e.repeat && keyOf(e) === 'p') answering.current()
    }
    return roomKeys(press)
  }, [open])

  const now = goals(world)
  const holding = now.filter((g) => g.ok).length
  const worked = ended ? goals(ended).every((g) => g.ok) && report(ended).outcome !== 'failed' : false
  useEffect(() => { if (world.record.length > 1) reached('secops-access', worked ? 'done' : 'started') }, [world.record.length, worked])

  /** One line at a console: the console answers, and the world takes note of anything it changed. */
  const type = (at: Console, line: string) => setSaved((had) => {
    const asked = asking(at, had.logs[at] ?? [])
    const result = run(at, line, had.world.site, asked)
    const next = result.site === had.world.site ? had.world : outside(had.world, book, result.site, `${consoles[at].title}: ${asked ? `${asked} -Identity ${line}` : line}`)
    const lines = [...(had.logs[at] ?? []), `${asked ? 'Identity:' : consoles[at].prompt} ${line}`, ...result.out].slice(-300)
    return { world: next, calm: calm(next) ? next : had.calm, logs: { ...had.logs, [at]: lines } }
  })

  const answerPhone = () => { setThread(line[0] && people[line[0].call.who].name); setOpen(picked ? 'phone' : 'brief') }
  const answering = useRef(answerPhone)
  useEffect(() => { answering.current = answerPhone })

  const restart = (from: Saved) => {
    setPicked(from.world.at > 0)
    setSaved(from)
    setSeen(from.world.record.length)
    setEnded(undefined)
    setReading(false)
    setOpen(undefined)
  }

  const tool = open && typeof open !== 'string' ? open.tool : undefined
  const change = (next: (w: World) => World) => setSaved((had) => ({ ...had, world: next(had.world) }))
  /** Starts a talk: what they say is settled now, so it does not change while it is read. */
  const talkTo = (who: string) => {
    const at = room.converse(who)
    scene.current?.attend(at?.face, at?.eye)
    const line = greeting(world, who)
    setTalking({ who, words: line.text, replies: line.replies })
    change((w) => met(w, who))
    setOpen('talk')
  }
  // Walking up to somebody is the same as ringing them.
  const person = tool === 'talk' && open && typeof open !== 'string' ? open.id : undefined
  useEffect(() => { if (person) talkTo(person) }, [person])
  const at = tool === 'fw' || tool === 'dc' || tool === 'rds' ? tool : undefined
  const waitingCalls = ringing(world)
  const line = onTheLine(world)
  useRing(!over && (!picked && open !== 'brief' ? 'start' : open !== 'phone' && line[0]?.call.id), room, scene)
  const unread = world.record.slice(seen).filter((e) => e.from).length
  const spot = tool === 'phone'
  useEffect(() => { if (spot) answering.current() }, [spot])
  // Not while walking up to somebody, which is about to start a talk, and not while the room plays an ending.
  useEffect(() => { if (open !== 'talk' && !person) { room.converse(); if (!over) scene.current?.attend() } }, [open])
  const missed = missedCalls(world)
  const task: Task = {
    goal: 'Let Ibrahim, and nobody else, reach the server STO-RDS01 by remote desktop from home.',
    next: !picked ? 'Answer the ringing phone (P).'
      : world.holds.inside ? 'Somebody from outside is on STO-RDS01. Get them off and stop them coming back.'
        : world.site.firewall.forwards[0].from === 'any' ? 'Remote desktop is open to everyone. At the firewall, let only Ibrahim’s home address in.'
        : !now[0].ok || !now[1].ok ? 'Find Ibrahim’s home address, then let only that address in at the firewall in the rack room.'
          : !now[4].ok ? 'Stop the it.admin password from being guessed, at the domain controller.'
            : world.site.accounts['elena.vance']?.locked ? 'Elena is still locked out. At the domain controller, type: Unlock-ADAccount elena.vance'
            : now.every((g) => g.ok) ? 'Every goal holds. Press End the shift.' : 'Some goals do not hold yet. Press J to see which.',
    happened: 'Ibrahim needs remote desktop (port 3389, the door remote desktop uses) to STO-RDS01 from home tonight. The firewall lets nobody in from outside now.',
    careful: 'Do not open it to everyone: strangers would guess passwords until one works. Keep the server in service.',
    items: now,
    missed: missed.map((c) => ({ from: people[c.who].name, why: c.text, back: () => setOpen('phone') })),
  }
  const messages = world.record.filter((e) => e.from || e.to).map((e) => {
    const open = e.from && !e.answer ? waitingCalls.find((c) => c.call.id === e.rule)?.call ?? missed.find((c) => c.id === e.rule) : undefined
    const call = allCalls.find((c) => c.id === e.rule)
    return {
      from: e.from ?? e.to!, text: e.text, mine: !!e.to,
      note: call && e.from && isCall(call) ? world.tally[`missed:${call.id}`] ? 'Missed call' : 'Call' : undefined,
      replies: open?.replies.map((r) => ({ text: r.text, pick: () => change((w) => answerCall(w, open.id, r)) })),
    }
  })
  const last = over ? report(after) : undefined
  const worst = !!last && (last.outcome === 'failed' || last.outcome === 'incident' && !last.contained)
  const headline = !last ? '' : last.contained ? 'Contained' : { safe: worked ? 'A quiet night' : 'Nothing happened, this time', setback: 'A setback', incident: 'An incident', failed: 'The records are gone' }[last.outcome]
  // What somebody says as the shift ends.
  const spoken = !last ? '' : last.outcome === 'failed' ? '“The records are out of the building. Step away from the keyboard. Somebody else is taking this over.”'
    : worst ? '“This is not over. Tomorrow we go through what happened, step by step.”'
      : worked ? '“Ibrahim is in and nobody else is. That is what I asked for. Go home.”' : '“It could have been worse. Before you go, look at which goals did not hold.”'
  // The summary is put together from the record itself, so it is there at once and needs no AI.
  const told = last ? summary(after, worked, last.advice[0]) : []
  const shift = last ? {
    title: headline, job: 'Home by remote desktop', results: goals(after), summary: told, timeline: turningPoints(after),
    stopped: last.advice, commands: after.record.filter((e) => e.kind === 'you' && !e.to).map((e) => e.text), techniques: techniques(after),
  } : undefined
  const keptId = useKept(shift)
  return (
    <main ref={main} id="main" data-lenis-prevent className="relative overflow-hidden bg-[#0d121b]">
      <div ref={host} className="room-host absolute inset-0" />
      {failedDraw && <p className="absolute inset-x-5 top-5 border border-warn bg-surface p-4">This computer could not draw the 3D room.</p>}
      {message && open !== 'phone' && open !== 'talk' && !over && <Notice key={message.id} from={message.from!} text={message.text} open={() => { setThread(message.from); setOpen('phone') }} />}
      {happening && !over && !open && <EventNote key={happening.key} event={happening} />}
      <Hud task={over ? undefined : task} notices={<>
              {!!world.tally.held && !open && <LastWarning />}
              {picked && !open && line[1] && <p role="status" className="border-l-3 border-line bg-surface/95 px-3 py-2 text-sm">{people[line[1].call.who].name} is waiting on the line.</p>}
              {!picked && !open && <p role="status" className="border-l-3 border-warn bg-surface/95 px-3 py-2 text-sm"><strong className="block">The duty phone is ringing</strong>Press <kbd>{keyName('p')}</kbd> to answer it.</p>}
        </>}
        title="Home by remote desktop" locked={locked} open={!!open || over} prompt={<Aimed at={aim}>{(aim) => <PromptLine>{aim && `${aim.tool ? 'Use' : 'Read'}: ${aim.name}`}</PromptLine>}</Aimed>}
        notebook={() => setOpen('notebook')} book={{ shown: open === 'notebook', close: () => setOpen(undefined), page: (
          <section aria-label="Notebook" className="flex max-w-xl flex-col gap-3">
          <h2 className="font-serif text-2xl font-semibold">Notebook</h2>
          {found.length === 0 && <p className="text-muted">Nothing yet. What can be read is outlined when you look at it.</p>}
          <ul className="list-disc pl-5">{accessSpots.filter((x) => found.includes(x.id)).map((x) => <li key={x.id}>{x.clue}</li>)}</ul>
          {learned(world).length > 0 && (
            <>
              <h3 className="font-serif font-semibold">What people told you</h3>
              <ul className="list-disc pl-5">{learned(world).map((x) => <li key={x}>{x}</li>)}</ul>
            </>
          )}
          </section>
        ) }} sound={(next) => scene.current?.sound(next)}
        sub={<>{clock(s.clock).slice(0, 5)} UTC · job: {holding} of {now.length} hold{world.holds.inside ? <b className="text-warn"> · someone is inside</b> : ''}</>}
        actions={<>
          <Button size="sm" onClick={() => { setEnded(overnight(world)); setOpen('end') }}>End the shift</Button>
        </>} />
      {!open && !over && <PhoneButton unread={unread > 0} raise={answerPhone} />}
      {open && typeof open !== 'string' && !open.tool && (
        <Sheet label={open.title}>
          <h2 className="font-serif text-xl font-semibold">{open.title}</h2>
          {open.lines.length > 0 && <div className="border border-line bg-[#f4f1e8] px-4 py-3 font-mono text-base leading-relaxed whitespace-pre-wrap text-[#1c211f]">{open.lines.join('\n')}</div>}
          {open.text.map((line) => <p key={line}>{line}</p>)}
          <Button onClick={() => setOpen(undefined)}>Put it back <kbd>{keyName('e')}</kbd></Button>
        </Sheet>
      )}
      {(open === 'phone' || open === 'brief' || onLine) && !over && (
        <Phone key={open as string} from={open === 'brief' ? undefined : thread} title="Home by remote desktop" task="Let Ibrahim, and nobody else, reach the server STO-RDS01 by remote desktop from home." hints={hints} messages={messages}
          first={open === 'brief' || onLine ? 'call' : waitingCalls.length || missed.length ? 'messages' : 'ticket'} sound={(next) => scene.current?.sound(next)} close={() => setOpen(undefined)}
          people={open === 'brief' ? (
            <PhoneCall name="Ibrahim Lindqvist" hint="The rack room is behind the glass wall. Time starts when you hang up." text="I need to use remote desktop from home tonight, to the server STO-RDS01. Please let in my home connection and nobody else. My home address is on the form on Elena’s desk. Start with that form, then use the firewall laptop in the rack room.">
              <Button size="sm" onClick={() => { setPicked(true); setOpen(undefined) }}>I am on it</Button>
            </PhoneCall>
          ) : onLine && talking ? (
            <Talk world={world} who={talking.who} words={talking.words} replies={talking.replies} close={() => setOpen(undefined)} tell={(fact) => change((w) => tell(w, fact))}
            phone say={(words, replies) => setTalking({ ...talking, words, replies })}
            answer={(r) => { setTalking({ who: talking.who, words: r.followUp ?? talking.words }); change((w) => reply(w, talking.who, r)) }} />
          ) : <ul className="flex flex-col gap-2">{byPhone.map((who) => <li key={who}><button type="button" onClick={() => talkTo(who)} className="w-full cursor-pointer border border-line px-2 py-1.5 text-left hover:text-accent">{people[who].name}<span className="block text-xs text-muted">{people[who].role}</span></button></li>)}</ul>}
          check={() => <ul aria-label="The job now" className="flex flex-col gap-1">{now.map((g) => <li key={g.name} className={g.ok ? 'text-good' : 'text-warn'}>{g.ok ? '✓' : '✗'} {g.name}<span className="block text-muted">{g.detail}</span></li>)}</ul>} />
      )}
      {open === 'talk' && talking && !onLine && !over && (
        <Talk world={world} who={talking.who} words={talking.words} replies={talking.replies} close={() => setOpen(undefined)} tell={(fact) => change((w) => tell(w, fact))}
          say={(words, replies) => setTalking({ ...talking, words, replies })}
          answer={(r) => { setTalking({ who: talking.who, words: r.followUp ?? talking.words }); change((w) => reply(w, talking.who, r)) }} />
      )}
      {at && !over && (
        <Desktop covered={(yes) => scene.current?.cover(yes)} clock={`${clock(s.clock).slice(0, 5)} UTC`} name={consoles[at].title} note="Simulated" close={() => setOpen(undefined)} programs={[
          { id: 'work', title: consoles[at].title, dark: true, wide: true, size: [880, 600],
            body: (
              <div className="flex min-h-0 flex-col gap-2">
                <Computer key={at} prompt={asking(at, logs[at] ?? []) ? 'Identity:' : consoles[at].prompt} book={at === 'dc' ? 'domain' : undefined} lines={logs[at] ?? ['Type help for the commands. Simulated.']} send={(line) => type(at, line)} />
                <Wire world={world} holding={`${holding} of ${now.length}`} />
              </div>
            ) },
          { id: 'log', title: 'Live log', closed: true, body: <SiteLog events={s.events} /> },
          { id: 'messages', title: 'Messages', closed: true, body: <div className="night-hud flex h-full min-h-80 flex-col gap-3 overflow-y-auto bg-surface p-3" data-lenis-prevent><Inbox messages={messages} /></div> },
        ]} />
      )}
      {tool === 'console' && !over && (
        <Desktop covered={(yes) => scene.current?.cover(yes)} clock={`${clock(s.clock).slice(0, 5)} UTC`} name="Your computer" note="Simulated" close={() => setOpen(undefined)} programs={[
          { id: 'log', title: 'Live log', wide: true, body: <SiteLog events={s.events} /> },
          { id: 'messages', title: 'Messages', body: <div className="night-hud flex h-full min-h-80 flex-col gap-3 overflow-y-auto bg-surface p-3" data-lenis-prevent><Inbox messages={messages} /></div> },
        ]} />
      )}
      {last && !reading_ && (
        <Ending wait={prefs.reduceMotion ? 1500 : worst ? 9000 : 4000} bad={last.outcome !== 'safe' && !last.contained} stamp={`${clock(after.site.clock).slice(0, 5)} · Shift over`} title={headline}
          sentence={spoken} points={lines(after)}
          actions={<>
            {!worked && <Button size="sm" onClick={() => restart({ world: kept, calm: kept, logs })}>Go back to the last calm moment</Button>}
            <Button size="sm" variant={worked ? 'primary' : 'secondary'} onClick={() => setReading(true)}>Read the report</Button>
            <Button size="sm" variant="secondary" onClick={() => restart(fresh())}>Start over</Button>
            <Button size="sm" variant="secondary" onClick={() => navigate('/places')}>All places</Button>
          </>} />
      )}
      {last && reading_ && (
        <ShiftReport {...shift!} ai={<Told id={keptId} />} close={() => setReading(false)}
          actions={<>
            {!worked && <Button size="sm" onClick={() => restart({ world: kept, calm: kept, logs })}>Go back to the last calm moment</Button>}
            <Button size="sm" variant="secondary" onClick={() => restart(fresh())}>Start over</Button>
            <Button size="sm" variant="secondary" onClick={() => navigate('/places')}>All places</Button>
          </>} />
      )}
    </main>
  )
}
