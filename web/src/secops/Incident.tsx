import { Aimed, useAim } from '../places/aim'
import { Ending, ShiftReport } from '../places/Ending'
import { useKept } from '../places/reports'
import { Told } from '../places/Told'
import { usePrefs } from '../lib/prefs'
/**
 * "The server that calls out": the security room with somebody already inside. The rules are in world/beacon.ts; this
 * shows them and passes on what is typed, handled, pinned and said.
 */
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
import type { Gear, SiteEvent } from '../site/model'
import { beaconCalls } from '../world/beaconCalls'
import { aftermath, answer, arrived, book, techniques, carrying, ending, ring, failed, finish, goals, judge, papers, report, restoreStep, say as sayIt, start, statements, stillWeak, talkLine, tick } from '../world/beacon'
import { people, type Reply } from '../world/dialogue'
import { outside, type World } from '../world/engine'
import { keep, leftBehind } from '../world/legacy'
import { learned, met, isCall, onTheLine, ringing, tell, trustIn, missedCalls } from '../world/people'
import { beaconSpots, papersAt } from './beaconStory'
import { makeGear } from './gear'
import { plain, raw } from '../world/plain'
import { clock, Talk, useRing, Wire } from './live'
import { makeRoom } from './room'
import { asking, consoles, run, type Console } from './sim'
import type { Spot } from './story'
import { SiteLog } from './Tools'

const KEY = 'veyralabs.secops.calls-out'
type Saved = { world: World; calm: World; logs: Record<string, string[]>; pins: SiteEvent[]; found: string[] }

const fresh = (): Saved => {
  const world = start(Math.floor(Math.random() * 1e6))
  return { world, calm: world, logs: {}, pins: [], found: [] }
}
const load = (): Saved => {
  try { return (JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null) ?? fresh() } catch { return fresh() }
}
const same = (a: SiteEvent, b: SiteEvent) => a.time === b.time && a.computer === b.computer && a.kind === b.kind && a.source === b.source && a.user === b.user
const when = (ms: number) => `${new Date(ms).toISOString().slice(5, 10)} ${clock(ms)}`

const hints = [
  "Where to look: the analyst console, which has this week’s log. Look for a sign-in on Saturday from an address nobody here uses.",
  "Check the papers on the desks and Ibrahim’s own address, so you know which sign-ins are normal.",
  "Do not stop one thing at a time, or the intruder notices and acts. Cut the server off first. At the firewall type: isolate STO-RDS01",
  "Keep the proof before cleaning. On the server type: wevtutil epl Security evidence.evtx   Then copy the disk with the blank disk on the trolley and put that copy in the evidence locker.",
  "Close the way in. At the firewall type: forward 3389 only <Ibrahim’s home address>   The account on Saturday’s strange sign-in is the one that was used. At the domain controller type: Set-ADAccountPassword <name> -Reset   (or Disable-ADAccount <name> if nobody needs it). Type Get-ADUser -Filter * and also disable any account made this week.",
  "Look for what was left behind. On the server type: Get-Service, Get-Process and Get-ScheduledTask. Remove what nobody here installed with sc.exe delete <name>, Stop-Process -Name <name> and Unregister-ScheduledTask <name>.",
  "Restore from a clean backup. Put a backup disk into the server and type: Test-Backup   If it finds nothing, cut the server off and type: Restore-Backup   If it finds something, try the other disk.",
  "Finish: at the firewall type: restore STO-RDS01   Then, for each thing you tell the partners, pin a log record that proves it. The report is on the round table.",
]
/** What the hands just did, as the report will tell it. */
const did = (item: Spot, before: Gear, after: Gear) =>
  item.id === 'lead' ? (after.lead === 'out' ? 'pulled the server’s network lead' : 'plugged the server’s network lead back in')
    : item.id === 'locker' ? 'sealed the disk copy in the evidence locker'
      : carrying(before) && !carrying(after) ? `put ${names[carrying(before)!]} ${item.id === 'bay' ? 'into the server' : 'back on the trolley'}` : `took ${item.name}`
/** The next step while the disk copy is being made, by where the blank disk is. */
const evidenceStep = {
  shelf: 'Keep evidence before you change the server: copy its disk with the blank disk on the trolley.',
  hand: 'Put the blank disk in STO-RDS01’s front drive socket, in the rack room.',
  server: 'Wait while the disk copies, about a minute.',
  copied: 'The copy is done. Take the disk out of STO-RDS01.',
  full: 'Put your disk copy in the evidence locker.',
  locker: '',
}
const names = { imager: 'the blank disk', friday: 'the Friday backup', sunday: 'the Sunday backup' }
/** The things that could be said, under the question each one answers. */
const questions = [
  { ask: 'How did they get in?', ids: [1, 3, 6, 7, 11, 12, 19, 21, 22] },
  { ask: 'Why was it possible?', ids: [2, 5, 9, 13, 17, 18] },
  { ask: 'What shuts them out?', ids: [4, 8, 10, 14, 20, 23, 24] },
  { ask: 'Are the server and files safe?', ids: [15, 16] },
].map((q) => ({ ask: q.ask, ids: q.ids.map((n) => `stmt_${String(n).padStart(2, '0')}`) }))
const byPhone = ['marcus', 'devon', 'ibrahim']

export default function Incident() {
  const host = useRef<HTMLDivElement>(null)
  const main = useFill()
  const navigate = useNavigate()
  const [{ world, calm, logs, pins, found }, setSaved] = useState(load)
  const [room] = useState(() => makeRoom(false))
  const [gear] = useState(makeGear)
  const scene = useRef<ReturnType<typeof createCaseScene>>(undefined)
  const aim = useAim<Spot>()
  const [locked, setLocked] = useState(false)
  const [open, setOpen] = useState<Spot | 'notebook' | 'phone' | 'end' | 'talk' | 'call'>()
  const [talking, setTalking] = useState<{ who: string; words: string; replies?: Reply[] }>()
  // What they answered back, until the player hangs up.
  const [heard, setHeard] = useState<string>()
  const [back, setBack] = useState<{ name: string; words: string }>()
  const [failedDraw, setFailedDraw] = useState(false)
  const [ended, setEnded] = useState<{ world: World; said: string[] }>()
  const [opened, setReading] = useState(false)
  const { prefs } = usePrefs()
  const [said, setSaid] = useState<string[]>([])
  const [refused, setRefused] = useState<string>()
  const [filter, setFilter] = useState('')
  const [asLogged, setAsLogged] = useState(false)
  const [question, setQuestion] = useState(0)
  // Time starts when the ringing phone is first picked up.
  const [picked, setPicked] = useState(() => world.at > 0)
  // Somebody rung from the phone is talked to on it; somebody standing there is not.
  const onLine = open === 'talk' && !!talking && byPhone.includes(talking.who)
  const over = failed(world) || !!ended
  const after = ended?.world ?? world
  const change = (next: (w: World) => World) => setSaved((had) => ({ ...had, world: next(had.world) }))

  useEffect(() => { localStorage.setItem(KEY, JSON.stringify({ world, calm, logs, pins, found } satisfies Saved)) }, [world, calm, logs, pins, found])

  useScreen(!!open)
  const waiting = !picked || over
  useEffect(() => {
    if (waiting) return
    return everyBeat(() => {
      setSaved((had) => {
        const next = tick(had.world, screen.up)
        return { ...had, world: next, calm: next.tally.noticed ? had.calm : next }
      })
    })
  }, [waiting])

  useEffect(() => {
    try {
      scene.current = createCaseScene(host.current!, room.place as unknown as Place, beaconSpots as unknown as Evidence[], {
        aim: (item) => aim.set(item as unknown as Spot | undefined),
        use: (item) => setOpen(item as unknown as Spot),
        locked: setLocked,
      }, gear.attach)
    } catch { setFailedDraw(true) }
    return () => { scene.current?.dispose(); scene.current = undefined }
  }, [room, gear])

  // The room shows the world: the wall, the monitor, the pins, the lamp and the things on the trolley.
  const s = world.site, rds = s.devices.rds, forward = s.firewall.forwards[0].from
  const alarm = world.holds.inside || (world.holds.copied && world.holds.hasFoothold) ? 2 : 0
  useEffect(() => {
    gear.set(world.site)
    room.setQuiet(arrived)
    room.setSite(world.site)
    room.setAlarm(alarm && (world.at % 2 ? 26 : 9))
    const session = world.site.devices.rds.sessions ?? []
    room.setLive({ night: false, rows: [
      [`3389: ${forward === 'any' ? 'open to anyone' : forward === 'off' ? 'closed' : forward.join(', ')}`, forward !== 'any'],
      [`server: ${world.site.devices.rds.isolated ? 'cut off' : 'on the network'}`, true],
      [session.length ? `signed in: ${session.map((x) => x.user).join(', ')}` : 'nobody signed in', !world.holds.inside],
      [world.tally.copied ? `client files sent out: ${world.tally.copied}%` : 'nothing sent out', !world.tally.copied],
    ] })
  }, [world, room, gear, forward, alarm])
  useEffect(() => { room.setPins(pins.map((e) => ({ when: when(e.time), host: e.computer, summary: plain(e), shows: '' }))) }, [pins, room])

  const waitingCalls = ringing(world)
  const [thread, setThread] = useState<string>()
  const [seen, setSeen] = useState(() => world.record.length)
  const line = onTheLine(world)
  useRing(!over && (!picked && open !== 'call' ? 'start' : open !== 'phone' && open !== 'call' && line[0]?.call.id), room, scene)
  // The call being listened to stays put, whatever rings after it.
  const call = beaconCalls.find((c) => c.id === (open === 'call' ? heard : line[0]?.call.id))
  const answerPhone = () => {
    let next = world
    // The first pickup is the first call itself, so nobody starts on a silent line.
    if (!picked) for (let n = 0; n < 15 && !ringing(next).length; n++) next = tick(next)
    if (next !== world) change(() => next)
    const id = ringing(next)[0]?.call.id
    setPicked(true)
    setBack(undefined)
    setHeard(id)
    setOpen(id ? 'call' : 'phone')
  }
  const answering = useRef(answerPhone)
  useEffect(() => { answering.current = answerPhone })

  const atDoor = !!world.tally.atDoor
  useEffect(() => {
    room.setManager(atDoor)
    // Elena is at the desk or at the door, and only that place lights up.
    scene.current?.without(atDoor ? 'elena' : 'elena_door')
  }, [room, atDoor])
  const talkTo = (who: string) => {
    const at = room.converse(who)
    scene.current?.attend(at?.face, at?.eye)
    const line = talkLine(world, who)
    setTalking({ who, words: line.text, replies: line.replies })
    change((w) => met(w, who))
    setOpen('talk')
  }
  const spot = open && typeof open !== 'string' ? open : undefined
  const tool = spot?.tool

  /** Looking, picking up and speaking, as soon as the thing is used. */
  const used = useRef<(item: Spot) => void>(undefined)
  useEffect(() => {
    used.current = (item) => {
      // Elena is at the desk or at the door, never both.
      if (item.id === (atDoor ? 'elena' : 'elena_door')) setOpen(undefined)
      else if (item.tool === 'talk') talkTo(item.id === 'elena_door' ? 'elena' : item.id)
      else if (item.tool === 'phone') { setOpen(undefined); answering.current() }
      else if (item.tool === 'hand' || item.id === 'locker' && world.site.gear!.imager === 'full') {
        setOpen(undefined)
        const done = item.id === 'locker'
          ? { next: { ...world.site, gear: { ...world.site.gear!, imager: 'locker' as const } }, why: undefined }
          : gear.use(item.id)
        setRefused(done.why)
        if (done.next) change((w) => outside(w, book, done.next!, did(item, w.site.gear!, done.next!.gear!)))
        if (item.id === 'locker') { setSaved((had) => ({ ...had, found: [...new Set([...had.found, 'locker-disk'])] })); scene.current?.did('card', item.at) }
      } else {
        room.openUp(item.id)
        if (!item.tool) setSaved((had) => had.found.includes(item.id) ? had : { ...had, found: [...had.found, item.id, ...papersAt(item.id).map((x) => x.id)] })
      }
    }
  })
  useEffect(() => { if (spot) used.current?.(spot) }, [spot])
  useEffect(() => {
    if (!refused) return
    const gone = setTimeout(() => setRefused(undefined), 3500)
    return () => clearTimeout(gone)
  }, [refused])

  const handled = tool === 'hand' || tool === 'talk' || tool === 'phone'
  useEffect(() => { scene.current?.pause(!!open && !handled || over) }, [open, handled, over])
  // Reading the log is looking into it, so the next step moves on.
  useEffect(() => { if (tool === 'console' && picked && !world.tally.looked) change((w) => ({ ...w, tally: { ...w.tally, looked: 1 } })) }, [tool, picked])
  useEffect(() => { if (open !== 'talk' && !(typeof open === 'object' && open.tool === 'talk')) { room.converse(); scene.current?.attend() } }, [open])
  const reading = !!spot && !spot.tool
  useRoomKeys(!!open, reading, () => setOpen(undefined), () => setOpen('notebook'))
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (!open && !e.ctrlKey && !e.metaKey && !e.repeat && keyOf(e) === 'p') answering.current()
    }
    return roomKeys(press)
  }, [open])

  const now = goals(world)
  const holding = now.filter((g) => g.ok).length
  const worked = ended ? goals(ended.world).every((g) => g.ok) : false
  useEffect(() => { if (picked) reached('secops-beacon', worked ? 'done' : 'started') }, [picked, worked])

  /** One line at a console: the console answers, and the world takes note of anything it changed. */
  const type = (at: Console, line: string) => setSaved((had) => {
    const asked = asking(at, had.logs[at] ?? [])
    const result = run(at, line, had.world.site, asked)
    let next = result.site === had.world.site ? had.world : outside(had.world, book, result.site, `${consoles[at].title}: ${asked ? `${asked} -Identity ${line}` : line}`)
    if (at === 'rds' || at === 'dc' || at === 'fw') next = { ...next, tally: { ...next.tally, looked: 1 } }
    return { ...had, world: next, logs: { ...had.logs, [at]: [...(had.logs[at] ?? []), `${asked ? 'Identity:' : consoles[at].prompt} ${line}`, ...result.out].slice(-300) } }
  })
  const pin = (e: SiteEvent) => setSaved((had) => ({
    ...had, pins: had.pins.some((p) => same(p, e)) ? had.pins.filter((p) => !same(p, e)) : [...had.pins, e],
    world: { ...had.world, tally: { ...had.world.tally, looked: 1 } },
  }))

  const present = () => {
    const done = finish(world)
    setEnded({ world: done, said })
    setOpen('end')
    const open = goals(done).filter((g) => !g.ok).map((g) => `${g.name}: ${g.detail}`)
    keep('stonebridge', leftBehind('calls-out', done, report(done).outcome, [...open, ...stillWeak(done)], aftermath(done)))
  }
  const restart = (from: Saved) => {
    setSaved(from)
    setPicked(from.world.at > 0)
    setEnded(undefined)
    setReading(false)
    setSaid([])
    setOpen(undefined)
  }

  const at = tool === 'fw' || tool === 'dc' || tool === 'rds' ? tool : undefined
  const missed = missedCalls(world)
  // What has come in since the phone was last looked at, apart from calls, which announce themselves.
  const news = world.record.slice(seen).filter((e) => e.from && !e.answer && !line.some((c) => c.call.id === e.rule))
  const latest = news[news.length - 1]
  useEffect(() => { if (open === 'phone') setSeen(world.record.length) }, [open, world.record.length])
  const messages = world.record.filter((e) => e.from || e.to).map((e) => {
    const open = e.from && !e.answer ? waitingCalls.find((c) => c.call.id === e.rule)?.call ?? missed.find((c) => c.id === e.rule) : undefined
    const call = beaconCalls.find((c) => c.id === e.rule)
    return {
      from: e.from ?? e.to!, text: e.text, mine: !!e.to,
      note: call && e.from && isCall(call) ? world.tally[`missed:${call.id}`] ? 'Missed call' : 'Call' : undefined,
      replies: open?.replies.map((r, n) => ({ text: r.text, pick: () => change((w) => answer(w, open.id, n)) })),
    }
  })
  const task: Task = {
    goal: 'Find out what is wrong with the server STO-RDS01, stop it, and put the server back in service.',
    next: !picked ? 'Answer the ringing phone (P).'
      : !world.tally.looked ? 'Find the internet domain STO-RDS01 keeps contacting. Read the video wall and the analyst console.'
        : !pins.length ? 'Find out how somebody got in. At the analyst console, pin the log lines that show it.'
          : !now[6].ok ? evidenceStep[world.site.gear!.imager as keyof typeof evidenceStep]
            : !now[0].ok ? 'Cut the intruder off. Somebody from outside is on the server now.'
              : !now[1].ok ? 'Remove what the intruder left on STO-RDS01.'
              : !now[2].ok ? `Shut the way in. ${now[2].detail}`
              : !now[3].ok ? restoreStep(world.site)
                : !now[4].ok ? (world.site.gear!.lead === 'out' ? 'Plug STO-RDS01’s network lead back in.' : 'Put STO-RDS01 back on the network. At the firewall, type: restore STO-RDS01')
                : !now[5].ok ? 'Let Ibrahim in from home. Check the port forward with: show rules'
                  : 'Tell the partners what happened. The report is on the round table.',
    happened: 'Since Saturday, STO-RDS01 (the remote desktop server) has kept contacting an internet domain nobody here recognizes. About every ten minutes it makes a DNS lookup (asking for the address behind a domain name). This is called beaconing: a hidden program calling its owner.',
    careful: 'Staff are using the server, so find out what is wrong before you isolate it (cut it off from the network). If you close only one way in, the intruder notices and acts.',
    items: now,
    missed: missed.map((c) => ({ from: people[c.who].name, why: c.text, back: () => { setHeard(c.id); setOpen('call') } })),
  }
  const last = over ? report(after) : undefined
  const judged = over ? judge(after, ended?.said ?? [], { pins, found }) : []
  const how = over ? ending(after, judged) : undefined
  const again = last ? <>
    {!worked && <Button size="sm" variant="secondary" onClick={() => restart({ world: calm, calm, logs, pins, found })}>Go back to before they noticed</Button>}
    <Button size="sm" variant="secondary" onClick={() => restart(fresh())}>Start over</Button>
    <Button size="sm" variant="secondary" onClick={() => navigate('/places')}>All places</Button>
  </> : undefined
  // What the report says, put together as the ending begins.
  const trust = over ? trustIn(after, 'marcus') : 0
  const shift = last ? {
    title: how!.title, job: 'The server that calls out', results: goals(after),
    summary: [
      `${goals(after).filter((g) => g.ok).length} of ${goals(after).length} goals held.`,
      judged.length ? `You told the partners three things, and had proof for ${judged.filter((x) => x.right).length} of them.` : 'You did not report to the partners.',
      ...last.advice.slice(0, 1).map((a) => `Next time: ${a}`),
    ],
    said: [
      ...judged.map((x) => `You said: “${x.text}” ${x.right ? 'You had proof.' : x.blames ? 'Nothing shows that. Marcus will remember who said it.' : x.honest ? `That is true, but you had no proof. It needs ${x.needs}.` : 'That is not what happened here.'}`),
      trust >= 55 ? 'Marcus trusts you, and offers to list every other old shortcut in the network.' : trust < 25 ? 'Marcus has stopped answering your calls, so you will not hear what else Marcus knows.' : 'Marcus does not quite trust you, and only answers what you ask.',
      ...aftermath(after), ...stillWeak(after).map((x) => `Still a risk: ${x}`),
    ],
    timeline: last.story.map((e) => ({ at: e.at, text: e.kind === 'you' ? e.text : e.from ? `${e.from}: ${e.text}` : e.text, tone: e.kind === 'you' ? 'you' as const : undefined })),
    stopped: last.advice, commands: after.record.filter((e) => e.kind === 'you' && !e.to).map((e) => e.text),
    techniques: techniques(after),
  } : undefined
  const keptId = useKept(shift)
  const shown = [...s.events].reverse().filter((e) => `${when(e.time)} ${raw(e)} ${plain(e)}`.toLowerCase().includes(filter.toLowerCase())).slice(0, 200)
  return (
    <main ref={main} id="main" data-lenis-prevent className="relative overflow-hidden bg-[#0d121b]">
      <div ref={host} className="room-host absolute inset-0" />
      {failedDraw && <p className="absolute inset-x-5 top-5 border border-warn bg-surface p-4">This computer could not draw the 3D room.</p>}
      {latest && open !== 'phone' && open !== 'talk' && !over && <Notice key={latest.id} from={latest.from!} text={latest.text} open={() => { setThread(latest.from); setOpen('phone') }} />}
      <Hud task={over ? undefined : task} notices={<>
          {!!world.tally.held && !open && <LastWarning />}
          {world.site.gear!.imager === 'server' && !open && <p role="status" className="border-l-3 border-line bg-surface/95 px-3 py-2 text-sm">Copying the server’s disk. Leave the blank disk in for about a minute.</p>}
          {world.site.gear!.imager === 'copied' && !open && <p role="status" className="border-l-3 border-good bg-surface/95 px-3 py-2 text-sm">The copy is ready. Take the disk out and put it in the evidence locker.</p>}
          {picked && !open && line[1] && <p role="status" className="border-l-3 border-line bg-surface/95 px-3 py-2 text-sm">{people[line[1].call.who].name} is waiting on the line.</p>}
          {!picked && !open && <p role="status" className="border-l-3 border-warn bg-surface/95 px-3 py-2 text-sm"><strong className="block">The duty phone is ringing</strong>Press <kbd>{keyName('p')}</kbd> to answer it.</p>}
              {picked && call && open !== 'call' && !over && <p role="status" className="max-w-80 border-l-3 border-warn bg-surface/95 px-3 py-2 text-sm"><strong className="block">{people[call.who].name} is ringing</strong>Press <kbd>{keyName('p')}</kbd> to answer.</p>}
        </>}
        title="The server that calls out" locked={locked} open={!!open && !handled || over} prompt={<Aimed at={aim}>{(aim) => <PromptLine>{aim && aim.id !== (atDoor ? 'elena' : 'elena_door') ? `${aim.tool ? 'Use: ' : 'Read: '}${aim.name}` : undefined}</PromptLine>}</Aimed>}
        notebook={() => setOpen('notebook')} book={{ shown: open === 'notebook', close: () => setOpen(undefined), page: (
          <section aria-label="Notebook" className="flex max-w-xl flex-col gap-3">
          <h2 className="font-serif text-2xl font-semibold">Notebook</h2>
          {found.length === 0 && <p className="text-muted">Nothing yet. What can be read is outlined when you look at it.</p>}
          <ul className="list-disc pl-5">{beaconSpots.filter((x) => found.includes(x.id) && x.clue).map((x) => <li key={x.id}>{x.clue}</li>)}{papers.filter((x) => found.includes(x.id)).map((x) => <li key={x.id}><b>{x.place}:</b> {x.text}</li>)}</ul>
          {learned(world).length > 0 && (
            <>
              <h3 className="font-serif font-semibold">What people told you</h3>
              <ul className="list-disc pl-5">{learned(world).map((x) => <li key={x}>{x}</li>)}</ul>
            </>
          )}
          </section>
        ) }} sound={(next) => scene.current?.sound(next)}
        sub={<>{clock(s.clock).slice(0, 5)} UTC · job: {holding} of {now.length} hold{world.holds.inside ? <b className="text-warn"> · someone is inside</b> : ''}{rds.isolated ? ' · server cut off' : ''}{s.gear!.imager === 'server' ? ' · copying the disk' : ''}</>}
        />
      {!open && !over && <PhoneButton raise={answerPhone} />}
      {refused && <p role="alert" className="absolute bottom-24 left-1/2 -translate-x-1/2 border border-warn bg-surface/95 px-3 py-1.5 text-sm">{refused}</p>}
      {spot?.id.startsWith('p_') && (
        <Sheet label={spot.title} size="broad">
          <h2 className="font-serif text-xl font-semibold">{spot.title}</h2>
          <ul className="flex flex-col gap-2">{papersAt(spot.id).map((x) => <li key={x.id} className="border border-line bg-[#f4f1e8] px-4 py-2 text-[#1c211f]"><span className="block text-xs font-semibold uppercase opacity-70">{x.kind} · {x.place}</span>{x.text}</li>)}</ul>
          <Button onClick={() => setOpen(undefined)}>Put them back <kbd>{keyName('e')}</kbd></Button>
        </Sheet>
      )}
      {spot && !spot.tool && spot.id !== 'locker' && !spot.id.startsWith('p_') && (
        <Sheet label={spot.title}>
          <h2 className="font-serif text-xl font-semibold">{spot.title}</h2>
          {spot.lines.length > 0 && <div className="border border-line bg-[#f4f1e8] px-4 py-3 font-mono text-base leading-relaxed whitespace-pre-wrap text-[#1c211f]">{spot.lines.join('\n')}</div>}
          {spot.text.map((line) => <p key={line}>{line}</p>)}
          <Button onClick={() => setOpen(undefined)}>Put it back <kbd>{keyName('e')}</kbd></Button>
        </Sheet>
      )}
      {spot?.id === 'locker' && world.site.gear!.imager !== 'full' && (
        <Sheet label={spot.title}>
          <h2 className="font-serif text-xl font-semibold">{spot.title}</h2>
          {spot.text.map((line) => <p key={line}>{line}</p>)}
          <p>{world.site.gear!.imager === 'locker' ? 'One sealed disk: the copy of STO-RDS01.' : 'It is empty.'}</p>
          <Button onClick={() => setOpen(undefined)}>Close it <kbd>{keyName('e')}</kbd></Button>
        </Sheet>
      )}
      {(open === 'phone' || open === 'call' || onLine) && !over && (
        <Phone key={open} from={thread} title="The server that calls out" task="STO-RDS01 keeps contacting an internet domain nobody here recognizes. Find out how somebody got in, cut them off, restore the server from a clean backup, and keep proof of what happened." hints={hints} messages={messages}
          first={open === 'call' || onLine ? 'call' : waitingCalls.length || missed.length ? 'messages' : 'ticket'} sound={(next) => scene.current?.sound(next)} answer={open === 'phone' && call ? answerPhone : undefined} close={() => { setBack(undefined); setOpen(undefined) }}
          people={onLine ? (
            <Talk world={world} who={talking.who} words={talking.words} replies={talking.replies} close={() => setOpen(undefined)} tell={(fact) => change((w) => tell(w, fact))}
            phone say={(words, replies) => setTalking({ ...talking, words, replies })}
            answer={(r) => { setTalking({ who: talking.who, words: r.followUp ?? talking.words }); change((w) => sayIt(w, talking.who, r)) }} />
          ) : open === 'call' && back ? (
            <PhoneCall name={back.name} text={back.words}><Button size="sm" variant="secondary" onClick={() => { setBack(undefined); setOpen(undefined) }}>Hang up</Button></PhoneCall>
          ) : open === 'call' && call ? (
            <PhoneCall name={people[call.who].name} text={call.text}>
              {call.replies.map((r, i) => <Button key={r.text} size="sm" variant="secondary" onClick={() => { change((w) => answer(w, call.id, i)); const after = (r as Reply).followUp; if (after) setBack({ name: people[call.who].name, words: after }); else setOpen(undefined) }}>{r.text}</Button>)}
              <Button size="sm" variant="secondary" onClick={() => setOpen(undefined)}>Let it ring</Button>
            </PhoneCall>
          ) : <ul className="flex flex-col gap-2">
            <li><Button size="sm" variant="secondary" onClick={() => change((w) => ring(w, 'elena'))}>Warn Elena you are about to cut it off</Button></li>
            <li><Button size="sm" variant="secondary" onClick={() => change((w) => ring(w, 'ibrahim'))}>Tell Ibrahim it is safe to sign in</Button></li>
            {byPhone.map((who) => <li key={who}><button type="button" onClick={() => talkTo(who)} className="w-full cursor-pointer border border-line px-2 py-1.5 text-left hover:text-accent">{people[who].name}<span className="block text-xs text-muted">{people[who].role}</span></button></li>)}</ul>}
          check={() => <ul aria-label="The job now" className="flex flex-col gap-1">{now.map((g) => <li key={g.name} className={g.ok ? 'text-good' : 'text-warn'}>{g.ok ? '✓' : '✗'} {g.name}<span className="block text-muted">{g.detail}</span></li>)}</ul>} />
      )}
      {open === 'talk' && talking && !onLine && !over && (
        <Talk world={world} who={talking.who} words={talking.words} replies={talking.replies} close={() => setOpen(undefined)} tell={(fact) => change((w) => tell(w, fact))}
          say={(words, replies) => setTalking({ ...talking, words, replies })}
          answer={(r) => { setTalking({ who: talking.who, words: r.followUp ?? talking.words }); change((w) => sayIt(w, talking.who, r)) }} />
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
        <Desktop covered={(yes) => scene.current?.cover(yes)} clock={`${clock(s.clock).slice(0, 5)} UTC`} name="Analyst console" note="Simulated" system="windows" close={() => setOpen(undefined)} programs={[
          { id: 'log', title: 'The week’s log', size: [1040, 600], body: <>
          <label className="flex items-center gap-2 text-sm font-semibold">Show only <input className="flex-1 font-mono font-normal" value={filter} placeholder="for example apex, outbound, 03-07" onChange={(e) => setFilter(e.target.value)} /></label>
          <p className="text-sm text-muted">{pins.length} pinned to the evidence board. Pin what you could show somebody. Newest first.</p>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={asLogged} onChange={() => setAsLogged(!asLogged)} />Show the raw lines, as the machines wrote them</label>
          <ul className="min-h-0 flex-1 overflow-y-auto text-sm" data-lenis-prevent tabIndex={0} aria-label="Records">
            {shown.map((e, i) => {
              const on = pins.some((p) => same(p, e))
              return (
                <li key={i} className="flex items-baseline gap-3 border-b border-line py-0.5">
                  <button type="button" aria-pressed={on} onClick={() => pin(e)} className="w-16 shrink-0 cursor-pointer text-left font-semibold text-accent">{on ? 'Pinned' : 'Pin'}</button>
                  <span className="shrink-0 text-muted">{when(e.time)}</span><span title={raw(e)}>{asLogged ? raw(e) : plain(e)}</span>
                </li>
              )
            })}
          </ul>
          </> },
          { id: 'messages', title: 'Messages', closed: true, body: <div className="night-hud flex h-full min-h-80 flex-col gap-3 overflow-y-auto bg-surface p-3" data-lenis-prevent><Inbox messages={messages} /></div> },
        ]} />
      )}
      {tool === 'report' && !over && (
        <Sheet label="Report to the partners" size="wide">
          <h2 className="font-serif text-xl font-semibold">What will you tell the partners?</h2>
          <p className="text-sm">Choose three things to say. Each has to be true, and you need proof for it: a paper you have read and a log record you have pinned. Records pinned: {pins.length}. Papers read: {papers.filter((x) => found.includes(x.id)).length}. Goals that hold now: {holding} of {now.length}.</p>
          <div role="group" aria-label="Questions" className="flex flex-wrap gap-2">
            {questions.map((q, i) => {
              const chosen = q.ids.filter((id) => said.includes(id)).length
              return <Button key={q.ask} size="sm" variant={question === i ? 'primary' : 'secondary'} aria-pressed={question === i} onClick={() => setQuestion(i)}>{q.ask}{chosen ? ` (${chosen})` : ''}</Button>
            })}
          </div>
          <ul className="flex min-h-0 flex-col gap-1 overflow-y-auto text-sm" data-lenis-prevent tabIndex={0} aria-label="What you could say">
            {statements.filter((x) => questions[question].ids.includes(x.id)).map((x) => (
              <li key={x.id}><label className="flex cursor-pointer items-baseline gap-2"><input type="checkbox" checked={said.includes(x.id)} disabled={said.length >= 3 && !said.includes(x.id)}
                onChange={() => setSaid(said.includes(x.id) ? said.filter((i) => i !== x.id) : [...said, x.id])} />{x.text}</label></li>
            ))}
          </ul>
          <div aria-label="What you will say" className="border-t border-line pt-2 text-sm">
            <p className="font-semibold">You will say ({said.length} of 3):</p>
            {said.length ? <ul className="list-disc pl-5">{said.map((id) => <li key={id}>{statements.find((x) => x.id === id)!.text} <button type="button" onClick={() => setSaid(said.filter((i) => i !== id))} className="link cursor-pointer">Remove</button></li>)}</ul> : <p className="text-muted">Nothing yet.</p>}
          </div>
          <div className="flex gap-2">
            <Button size="sm" disabled={said.length !== 3} onClick={present}>Tell them</Button>
            <Button size="sm" variant="secondary" onClick={() => setOpen(undefined)}>Not yet</Button>
          </div>
          <p className="text-sm text-muted">Telling them ends the job. If something is still open, the intruder has ten more minutes to use it.</p>
        </Sheet>
      )}
      {last && !opened && (
        <Ending wait={prefs.reduceMotion ? 1500 : 4000} bad={goals(after).slice(0, 3).some((g) => !g.ok)} stamp="Shift over" title={how!.title} sentence={how!.text}
          points={goals(after).filter((g) => !g.ok).concat(goals(after).filter((g) => g.ok)).slice(0, 3).map((g) => ({ ...g, detail: `${g.name}: ${g.detail}` }))}
          actions={<><Button size="sm" onClick={() => setReading(true)}>Read the report</Button>{again}</>} />
      )}
      {last && opened && <ShiftReport {...shift!} ai={<Told id={keptId} />} close={() => setReading(false)} actions={again} />}
    </main>
  )
}
