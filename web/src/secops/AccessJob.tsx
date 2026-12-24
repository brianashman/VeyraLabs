/**
 * The remote access job: the security room, with a world that goes on while you work. The rules are in world/remote.ts;
 * this only shows them and passes on what is typed.
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { createCaseScene } from '../cases/scene'
import type { Evidence, Place } from '../cases/types'
import { Button } from '../components/ui'
import { useFill } from '../lib/useFill'
import Computer from '../places/Computer'
import { Phone } from '../places/Phone'
import { reached } from '../places/progress'
import { Hud, Sheet, useRoomKeys } from '../places/ui'
import { Desktop } from '../screens/Desktop'
import { lines, people, type Reply } from '../world/dialogue'
import { outside, type World } from '../world/engine'
import { answerCall, asked, greeting, learned, met, reply, ringing, secret, tell, trustIn } from '../world/people'
import { book, failed, goals, overnight, report, start, tick } from '../world/remote'
import { makeRoom } from './room'
import { consoles, run, type Console } from './sim'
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
const clock = (ms: number) => new Date(ms).toISOString().slice(11, 19)

const hints = [
  'The job slip and the form on the manager’s desk say who needs to get in, and from where. The firewall console is in the rack room.',
  'At the firewall, show rules and then forward 3389 only <home address>. “any” lets the whole internet knock.',
  'The administrator password is old. At the domain controller, set a new one, or have wrong guesses lock the account.',
  'If somebody is already in: keep a copy of the server’s log, isolate the server at the firewall, and change the password before restoring it.',
]
const byPhone = ['ibrahim', 'marcus', 'devon']

export default function AccessJob() {
  const host = useRef<HTMLDivElement>(null)
  const main = useFill()
  const navigate = useNavigate()
  const [{ world, calm: kept, logs }, setSaved] = useState(load)
  const [room] = useState(() => makeRoom(false))
  const scene = useRef<ReturnType<typeof createCaseScene>>(undefined)
  const [aim, setAim] = useState<Spot>()
  const [locked, setLocked] = useState(false)
  const [open, setOpen] = useState<Spot | 'notebook' | 'brief' | 'phone' | 'end' | 'talk' | undefined>('brief')
  const [found, setFound] = useState<string[]>([])
  const [talking, setTalking] = useState<{ who: string; line?: string; said?: boolean }>()
  const [failedDraw, setFailedDraw] = useState(false)
  const [ended, setEnded] = useState<World>()
  const [seen, setSeen] = useState(() => world.record.length)
  const over = failed(world) || !!ended
  const after = ended ?? world

  useEffect(() => { localStorage.setItem(KEY, JSON.stringify({ world, calm: kept, logs } satisfies Saved)) }, [world, kept, logs])

  // The world goes on once a second, except before the job starts, on the last page, and in a tab nobody is looking at.
  const waiting = open === 'brief' || over
  useEffect(() => {
    if (waiting) return
    const beat = setInterval(() => {
      if (document.hidden) return
      setSaved((had) => {
        const next = tick(had.world)
        return { ...had, world: next, calm: calm(next) ? next : had.calm }
      })
    }, 1000)
    return () => clearInterval(beat)
  }, [waiting])

  useEffect(() => {
    try {
      scene.current = createCaseScene(host.current!, room.place as unknown as Place, accessSpots as unknown as Evidence[], {
        aim: (item) => setAim(item as unknown as Spot | undefined),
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
    room.setAlarm(alarm && (world.at % 2 ? 26 : 9))
    room.setFeed(world.site.events.slice(-8).map((e) => [
      `${clock(e.time)}  ${e.computer.padEnd(9)} ${e.kind.padEnd(12)} ${e.source ?? ''} ${e.user ?? ''}`, !['failed', 'outbound', 'log-cleared', 'account-locked'].includes(e.kind)]))
    const signedIn = world.site.devices.rds.sessions ?? []
    room.setLive({ night: false, rows: [
      [`3389: ${forward === 'any' ? 'open to anyone' : forward === 'off' ? 'closed' : forward.join(', ')}`, forward !== 'any'],
      [`wrong passwords: ${world.tally.tries ?? 0}`, !world.holds.busy],
      [signedIn.length ? `signed in: ${signedIn.map((x) => x.user).join(', ')}` : 'nobody signed in', !world.holds.inside],
      [world.tally.copied ? `records sent out: ${world.tally.copied}%` : 'nothing sent out', !world.tally.copied],
    ] })
  }, [world, room, forward, alarm])

  // People are heard when they get in touch, and so is real harm.
  const news = world.record.slice(seen).filter((e) => e.kind === 'people' || e.harm)
  const latest = news[news.length - 1]
  useEffect(() => { if (latest) scene.current?.did(latest.harm ? 'refused' : 'card', [-4.8, 1.2, 6.75]) }, [latest?.id])
  const readPhone = open === 'phone'
  useEffect(() => { if (readPhone) setSeen(world.record.length) }, [readPhone, world.record.length])

  useEffect(() => {
    scene.current?.pause(!!open || over)
    if (open && typeof open !== 'string') {
      room.openUp(open.id)
      if (!open.tool) setFound((had) => had.includes(open.id) ? had : [...had, open.id])
    }
  }, [open, over, room])
  useEffect(() => { for (const f of found) scene.current?.read(f as Evidence['id']) }, [found])
  const reading = !!open && typeof open !== 'string' && !open.tool
  useRoomKeys(!!open, reading, () => setOpen(undefined), () => setOpen('notebook'))
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (!open && !e.ctrlKey && !e.metaKey && !e.repeat && e.key.toLowerCase() === 'p') setOpen('phone')
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [open])

  const now = goals(world)
  const holding = now.filter((g) => g.ok).length
  const worked = ended ? goals(ended).every((g) => g.ok) && report(ended).outcome !== 'failed' : false
  useEffect(() => { if (world.record.length > 1) reached('secops-access', worked ? 'done' : 'started') }, [world.record.length, worked])

  /** One line at a console: the console answers, and the world takes note of anything it changed. */
  const type = (at: Console, line: string) => setSaved((had) => {
    const result = run(at, line, had.world.site)
    const next = result.site === had.world.site ? had.world : outside(had.world, book, result.site, `${consoles[at].title}: ${line}`)
    const lines = [...(had.logs[at] ?? []), `${consoles[at].prompt} ${line}`, ...result.out].slice(-300)
    return { world: next, calm: calm(next) ? next : had.calm, logs: { ...had.logs, [at]: lines } }
  })

  const restart = (from: Saved) => {
    setSaved(from)
    setSeen(from.world.record.length)
    setEnded(undefined)
    setOpen(undefined)
  }

  const tool = open && typeof open !== 'string' ? open.tool : undefined
  const change = (next: (w: World) => World) => setSaved((had) => ({ ...had, world: next(had.world) }))
  /** Starts a talk: what they say is settled now, so it does not change while it is read. */
  const talkTo = (who: string) => {
    setTalking({ who, line: greeting(world, who).id })
    change((w) => met(w, who))
    setOpen('talk')
  }
  // Walking up to somebody is the same as ringing them.
  const person = tool === 'talk' && open && typeof open !== 'string' ? open.id : undefined
  useEffect(() => { if (person) talkTo(person) }, [person])
  const at = tool === 'fw' || tool === 'dc' || tool === 'rds' ? tool : undefined
  const close = <Button size="sm" variant="secondary" onClick={() => setOpen(undefined)}>Step back <kbd>Esc</kbd></Button>
  const waitingCalls = ringing(world)
  const messages = world.record.filter((e) => e.from).map((e) => {
    const call = waitingCalls.find((c) => c.call.id === e.rule)?.call
    return { from: e.from!, text: e.text, replies: call?.replies.map((r) => ({ text: r.text, pick: () => change((w) => answerCall(w, call.id, r)) })) }
  }).reverse()
  const last = over ? report(after) : undefined
  return (
    <main ref={main} id="main" data-lenis-prevent className="relative overflow-hidden bg-[#0d121b]">
      <div ref={host} className="absolute inset-0" />
      {failedDraw && <p className="absolute inset-x-5 top-5 border border-warn bg-surface p-4">This computer could not draw the 3D room.</p>}
      <Hud title="Home by remote desktop" locked={locked} open={!!open || over} prompt={aim && `${aim.tool ? 'Use' : 'Read'}: ${aim.name}`}
        notebook={() => setOpen('notebook')} sound={(next) => scene.current?.sound(next)}
        sub={<>{clock(s.clock).slice(0, 5)} UTC · job: {holding} of {now.length} hold{world.holds.inside ? <b className="text-warn"> · someone is inside</b> : ''}</>}
        actions={<>
          <Button size="sm" variant="secondary" onClick={() => setOpen('phone')}>Phone <kbd>P</kbd></Button>
          <Button size="sm" onClick={() => { setEnded(overnight(world)); setOpen('end') }}>End the shift</Button>
        </>} />
      {latest && open !== 'phone' && !over && (
        <button type="button" role="status" onClick={() => setOpen('phone')} className="absolute top-20 right-4 max-w-80 cursor-pointer border-l-3 border-warn bg-surface/95 px-3 py-2 text-left text-sm">
          <strong className="block">{latest.from ?? 'Alert'}</strong>{latest.text}
        </button>
      )}
      {open === 'brief' && !over && (
        <Sheet label="The job">
          <h2 className="font-serif text-xl font-semibold">{world.at ? 'Home by remote desktop' : 'Ibrahim Lindqvist is ringing'}</h2>
          <p className="font-serif text-lg">“I need remote desktop to STO-RDS01 from home tonight. Just me, nobody else. My address is on the form on Elena’s desk.”</p>
          <p className="text-sm"><b>First:</b> the firewall console, in the rack room behind the glass. <kbd>P</kbd> is your phone.</p>
          <p className="text-sm text-muted">Time goes on while you work. Everything here is made up and simulated in this page.</p>
          <Button onClick={() => setOpen(undefined)}>{world.at ? 'Carry on' : 'On it'}</Button>
          {world.at > 0 && <Button variant="secondary" onClick={() => restart(fresh())}>Start over</Button>}
          <Button variant="secondary" onClick={() => navigate('/secops?job=beacon')}>Take another call</Button>
        </Sheet>
      )}
      {open && typeof open !== 'string' && !open.tool && (
        <Sheet label={open.title}>
          <h2 className="font-serif text-xl font-semibold">{open.title}</h2>
          {open.lines.length > 0 && <div className="border border-line bg-[#f4f1e8] px-4 py-3 font-mono text-base leading-relaxed whitespace-pre-wrap text-[#1c211f]">{open.lines.join('\n')}</div>}
          {open.text.map((line) => <p key={line}>{line}</p>)}
          <Button onClick={() => setOpen(undefined)}>Put it back <kbd>E</kbd></Button>
        </Sheet>
      )}
      {open === 'notebook' && (
        <Sheet label="Notebook">
          <h2 className="font-serif text-xl font-semibold">Notebook</h2>
          {found.length === 0 && <p className="text-muted">Nothing yet. Look for amber dots.</p>}
          <ul className="list-disc pl-5 text-sm">{accessSpots.filter((x) => found.includes(x.id)).map((x) => <li key={x.id}>{x.clue}</li>)}</ul>
          {learned(world).length > 0 && (
            <>
              <h3 className="font-serif font-semibold">What people told you</h3>
              <ul className="list-disc pl-5 text-sm">{learned(world).map((x) => <li key={x}>{x}</li>)}</ul>
            </>
          )}
          <Button variant="secondary" onClick={() => setOpen(undefined)}>Close</Button>
        </Sheet>
      )}
      {open === 'phone' && !over && (
        <Phone title="Home by remote desktop" task="Ibrahim, and nobody else, reaches STO-RDS01 by remote desktop from home." hints={hints} messages={messages}
          first={messages.length ? 'messages' : 'job'} close={() => setOpen(undefined)}
          people={<ul className="flex flex-col gap-2">{byPhone.map((who) => <li key={who}><button type="button" onClick={() => talkTo(who)} className="w-full cursor-pointer border border-line px-2 py-1.5 text-left hover:text-accent">{people[who].name}<span className="block text-xs text-muted">{people[who].role}</span></button></li>)}</ul>}
          check={() => <ul aria-label="The job now" className="flex flex-col gap-1">{now.map((g) => <li key={g.name} className={g.ok ? 'text-good' : 'text-warn'}>{g.ok ? '✓' : '✗'} {g.name}<span className="block text-muted">{g.detail}</span></li>)}</ul>} />
      )}
      {open === 'talk' && talking && !over && (
        <Talk world={world} who={talking.who} line={talking.line} said={talking.said} close={() => setOpen(undefined)}
          say={(text, next) => { setTalking({ ...talking, line: text, said: false }); change(next ?? ((w) => w)) }}
          answer={(r) => { setTalking({ ...talking, said: true }); change((w) => reply(w, talking.who, r)) }} />
      )}
      {at && !over && (
        <Desktop name={consoles[at].title} note="Simulated" close={() => setOpen(undefined)} programs={[
          { id: 'work', title: consoles[at].title, dark: true, wide: true,
            body: (
              <div className="flex min-h-0 flex-col gap-2">
                <Computer key={at} prompt={consoles[at].prompt} lines={logs[at] ?? ['Type help for the commands. Simulated.']} send={(line) => type(at, line)} />
                <Wire world={world} holding={`${holding} of ${now.length}`} />
              </div>
            ) },
          { id: 'log', title: 'Live log', closed: true, body: <SiteLog events={s.events} /> },
        ]} />
      )}
      {tool === 'console' && !over && (
        <Sheet label="Analyst console" size="wide">
          <div className="flex items-center justify-between gap-3"><h2 className="font-serif text-xl font-semibold">Live log</h2>{close}</div>
          <SiteLog events={s.events} />
        </Sheet>
      )}
      {last && (
        <Sheet label="How it went" size="wide">
          <h2 className="font-serif text-xl font-semibold">
            {last.contained ? 'Contained' : { safe: worked ? 'A quiet night' : 'Nothing happened, this time', setback: 'A setback', incident: 'An incident', failed: 'The records are gone' }[last.outcome]}
          </h2>
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto" data-lenis-prevent tabIndex={0} aria-label="The report">
          <ul className="flex flex-col gap-1 text-sm">{goals(after).map((g) => <li key={g.name} className={g.ok ? 'text-good' : 'text-warn'}>{g.ok ? '✓' : '✗'} <b>{g.name}.</b> {g.detail}</li>)}</ul>
          {last.story.length > 0 && (
            <>
              <h3 className="font-serif font-semibold">How it came about</h3>
              <ol aria-label="How it came about" className="flex flex-col gap-1 border-l-2 border-line pl-3 text-sm">
                {last.story.map((e) => <li key={e.id}><span className="font-mono text-muted">+{Math.floor(e.at / 60)}:{String(e.at % 60).padStart(2, '0')}</span> {e.kind === 'you' ? <b>You: {e.text}</b> : e.from ? `${e.from}: ${e.text}` : e.text}</li>)}
              </ol>
              {last.warned !== undefined && <p className="text-sm">The first warning came {last.warned} seconds before the harm.</p>}
            </>
          )}
          {last.advice.length > 0 && (
            <>
              <h3 className="font-serif font-semibold">What would have prevented it</h3>
              <ul className="list-disc pl-5 text-sm">{last.advice.map((a) => <li key={a}>{a}</li>)}</ul>
            </>
          )}
          </div>
          <div className="flex flex-wrap gap-2">
            {(!worked) && <Button size="sm" onClick={() => restart({ world: kept, calm: kept, logs })}>Go back to the last calm moment</Button>}
            <Button size="sm" variant="secondary" onClick={() => restart(fresh())}>Start over</Button>
            <Button size="sm" variant="secondary" onClick={() => navigate('/places')}>All places</Button>
          </div>
        </Sheet>
      )}
    </main>
  )
}

/** Somebody, in person or on the phone: what they say, what to answer, and what else to ask. */
function Talk({ world, who, line, said, say, answer, close }: {
  world: World; who: string; line?: string; said?: boolean; say: (line: string, next?: (w: World) => World) => void; answer: (r: Reply) => void; close: () => void
}) {
  const person = people[who]
  // A line is either one of theirs by its id, or something they are telling the player.
  const known = lines.find((l) => l.id === line)
  const hidden = secret(world, who)
  const ask = (when: 'askAboutServer' | 'askAboutPast', label: string) => {
    const found = asked(world, who, when)
    return found && <Button size="sm" variant="secondary" onClick={() => say(found.id)}>{label}</Button>
  }
  return (
    <Sheet label={`Talking with ${person.name}`}>
      <h2 className="font-serif text-xl font-semibold">{person.name}</h2>
      <p className="text-xs text-muted">{person.role} · trusts you {trustIn(world, who) >= 65 ? 'well' : trustIn(world, who) >= 45 ? 'a fair amount' : 'very little'}</p>
      <p role="status" className="font-serif text-lg">{known?.text ?? line}</p>
      {!said && known?.replies.map((r) => <Button key={r.text} size="sm" onClick={() => answer(r)}>{r.text}</Button>)}
      <div className="flex flex-wrap gap-2 border-t border-line pt-2">
        {ask('askAboutServer', 'About the server')}
        {ask('askAboutPast', 'About how it was done before')}
        {hidden && <Button size="sm" variant="secondary" onClick={() => say(person.facts[hidden], (w) => tell(w, hidden))}>Anything you have not told me?</Button>}
        <Button size="sm" variant="secondary" onClick={close}>Leave it there</Button>
      </div>
    </Sheet>
  )
}

/** What is happening while the console is in front: the newest records, the newest word, and how the job stands. */
function Wire({ world, holding }: { world: World; holding: string }) {
  const said = [...world.record].reverse().find((e) => e.from || e.harm)
  return (
    <section aria-label="Happening now" className="border-t border-line pt-2 font-mono text-xs">
      <p className="font-semibold">Job: {holding} hold{world.holds.inside ? ' · SOMEONE IS INSIDE' : ''}</p>
      <ol className="opacity-80">{world.site.events.slice(-6).map((e, i) => <li key={i}>{clock(e.time)} {e.computer} {e.kind} {e.source ?? ''} {e.user ?? ''}</li>)}</ol>
      {!world.site.events.length && <p className="opacity-80">Nothing on the wire yet.</p>}
      {said && <p role="status" className="text-warn">{said.from ? `${said.from}: ` : ''}{said.text}</p>}
    </section>
  )
}
