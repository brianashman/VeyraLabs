import { Aimed, useAim } from '../places/aim'
import { Help } from '../places/Help'
import { Phone } from '../places/Phone'
import { PhoneButton } from '../places/PhoneShell'
import { dev } from '../lib/dev'
import { HINTS } from '../cases/warehouse/story'
import { keyName, keyOf as pressed, everyBeat, roomKeys } from '../places/feel'
import { screen, useScreen } from '../places/screen'
import * as THREE from 'three'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import { interfaceTable, prompt as promptOf, run, type Mode } from '../cases/warehouse/cli'
import { device, devices, JOBS, type DeviceId, type Job } from '../cases/warehouse/site'
import type { Spot } from '../cases/warehouse/place'
import { prompt as handPrompt } from '../places/hands'
import { inHand, upsItems } from '../cases/warehouse/upsItems'
import { CallSheet, MorningBar, PersonSheet, MorningEnd, JobEnd } from '../cases/warehouse/MorningSheets'
import { keepBehind, moved, PEOPLE, RATE, report_in, restart, signOff, site as morningSite, start, tick, unlabelled, waitForLorry, departs, clock, type Morning, type Variation, type Who, call, callBack } from '../site/morning'
import { createWarehouse } from '../cases/warehouse/scene'
import { read, type ReadId } from '../cases/warehouse/story'
import { Button, NoRoom } from '../components/ui'
import { useFill } from '../lib/useFill'
import { addressFault, addressOf, cable, inPort, linked, reaches, setAddress, storm, vlanName, vlanOf, type Site, type Static } from '../site/model'
import { grade } from '../site/scenario'
import Computer from '../places/Computer'
import { Desktop } from '../screens/Desktop'
import { reached } from '../places/progress'
import { Hud, Sheet, useRoomKeys, PromptLine } from '../places/ui'
import Arrival from '../places/Arrival'

/** The cable tracer: in the hand or on the bench, and the socket its sender is clipped to. */
type Tool = { inHand: boolean; sender?: DeviceId }
/** `stayed` is the port a lead held by its panel end is still plugged into. */
type Saved = { site: Site; held?: DeviceId; stayed?: number; found: ReadId[]; traced: DeviceId[]; tool: Tool; morning?: Morning; spare?: boolean }
const keyOf = (job: Job) => `veyralabs.case.warehouse.v4.${job}`
const fresh = (job: Job, variation: Variation = 'original'): Saved => ({
  site: job === 'outage' ? morningSite(variation) : JOBS[job].site(), found: [], traced: [], tool: { inHand: false },
  morning: job === 'outage' ? start(variation) : undefined,
})
/** The panel sockets whose labels have worn off. */
const FADED = [3, 4, 5, 6]
const MORNINGS: [Variation, string, string][] = [
  ['original', 'The morning after the electrician', JOBS.outage.brief],
  ['double', 'The overnight double swap', 'Tuesday 07:40. Last night, two people on different shifts each found a loose network cable and plugged it back in without checking where it belonged. Three things now do not work, each for a different reason. Fix them before the lorry leaves at 08:30. Start at the network cabinet.'],
  ['uplink', 'The loose uplink', 'Tuesday 07:40. A cleaner mopped around the network cabinet. Now parcel labels will not print and the booking system will not load. People blame the internet provider, but check the cables and switch first. Fix it before the lorry leaves at 08:30.'],
]
function stored(job: Job): Saved {
  try {
    const saved = JSON.parse(localStorage.getItem(keyOf(job)) ?? 'null') as Saved | null
    const ids = Object.keys(JOBS[job].site().devices)
    return saved?.site?.switch?.running.ports.length === 12 && !!saved.tool && !!saved.morning === (job === 'outage') && !!saved.site.power === (job === 'power') && ids.every((id) => id in saved.site.devices && typeof saved.site.cables[id] === 'number') ? saved : fresh(job)
  } catch { return fresh(job) }
}

type Open = { sheet: 'brief' | 'job' | 'console' } | { sheet: 'call'; message?: string } | { sheet: 'phone' } | { sheet: 'person'; who: Who } | { sheet: 'reading'; id: ReadId } | { sheet: 'setup'; id: DeviceId } | { sheet: 'ups' } | { sheet: 'end' }
type Terminal = { mode: Mode; lines: string[] }
const newTerminal: Terminal = { mode: { at: 'exec' }, lines: ['sw-bay, a simulated switch. Type ? for the commands.'] }

const items = upsItems(new THREE.Scene(), { ups: [0, 0, 0], rocker: [0, 0, 0], server: [0, 0, 0], shelf: [0, 0, 0], tray: [0, 0, 0], setFlap: () => {} })

export default function WarehousePage() {
  const host = useRef<HTMLDivElement>(null)
  const main = useFill()
  const scene = useRef<ReturnType<typeof createWarehouse>>(undefined)
  const [asked] = useSearchParams()
  const wanted = asked.get('job') ?? ''
  const first: Job = Object.hasOwn(JOBS, wanted) ? wanted as Job : 'outage'
  const [job, setJob] = useState<Job>(first)
  const [state, setState] = useState(() => stored(first))
  const [open, setOpen] = useState<Open | undefined>({ sheet: 'brief' })
  const [terminal, setTerminal] = useState(newTerminal)
  useEffect(() => dev('morning', { get: () => state, set: setState, rules: () => import('../site/morning') }))
  const aim = useAim<Spot>()
  /** The panel socket under the eye while the probe can warble at it. */
  const [probed, setProbed] = useState<Spot>()
  const [locked, setLocked] = useState(false)
  const [failed, setFailed] = useState(false)
  const [said, setSaid] = useState('')
  const [checked, setChecked] = useState(false)
  const { site: net, held, found, traced, tool, morning } = state
  const stayed = held ? state.stayed : undefined
  /** The panel socket whose lead has just been tugged: using it again pulls it out from that end. */
  const tugged = useRef<number>(undefined)
  const setMorning = (next: Morning) => setState((s) => ({ ...s, morning: next }))

  /** Every change to the site goes through here, so old results are dropped. Says which ports security has just shut. */
  const change = (next: Site, more: Partial<Saved> = {}) => {
    setState((s) => ({ ...s, ...more, site: next }))
    setChecked(false)
    return next.switch!.tripped.filter((n) => !net.switch!.tripped.includes(n))
  }
  const take = (id: DeviceId, how: string, pulled = false, from?: number) => {
    const known = traced.includes(id) || !FADED.includes(device(id).panel!)
    change(cable(net, id, 0), { held: id, stayed: from, ...(morning && pulled ? { morning: moved(morning, net, id, known) } : {}) })
    scene.current?.made('createNetworkPlugOut', scene.current.jack('server').at)
    setSaid(how)
  }
  const click = () => scene.current?.made('createNetworkPlugIn', scene.current.jack('server').at)
  const lead = (id: DeviceId) => `lead A${device(id).panel}`

  // The scene is made once, so what a use does is read from the newest render.
  const use = useRef<(spot: Spot) => void>(() => {})
  useEffect(() => { use.current = (spot) => {
    // Only the security room's visit has one, and it has its own page.
    if (spot.kind === 'box') return
    // What was said about the last thing done does not stay over the next.
    setSaid('')
    const again = spot.kind === 'panel' && tugged.current === spot.n
    tugged.current = undefined
    // With the panel end in the hand, the only place for it is the socket it came out of.
    if (held && stayed && ((spot.kind === 'panel' && !tool.inHand) || spot.kind === 'port')) {
      const home = device(held).panel!
      if (spot.kind === 'panel' && spot.n === home) {
        const shut = change(cable(net, held, stayed), { held: undefined })
        click()
        return setSaid(shut.length ? `Click. Port security saw a different device and shut port ${stayed}.` : `Click. Lead A${home} is back in its socket.`)
      }
      return setSaid(`You are holding the panel end of lead A${home}. It goes back into socket A${home}.`)
    }
    if (spot.kind === 'read') {
      setState((s) => ({ ...s, found: s.found.includes(spot.id) ? s.found : [...s.found, spot.id] }))
      setOpen({ sheet: 'reading', id: spot.id })
    } else if (spot.kind === 'console') setOpen({ sheet: 'console' })
    else if (spot.kind === 'person') {
      if (!morning) return setSaid('Busy with the day’s work.')
      setMorning(report_in(morning, spot.who))
      setOpen({ sheet: 'person', who: spot.who })
    } else if (spot.kind === 'tracer') {
      if (tool.inHand && tool.sender) return setSaid('The sender is still clipped on a socket. Take it back first.')
      setState((s) => ({ ...s, tool: { inHand: !tool.inHand } }))
      scene.current?.heard('thud', spot.at)
      setSaid(tool.inHand ? 'You put the tracer back.' : 'The cable tracer. Clip the sender on a wall socket, then touch the probe to the panel sockets.')
    }
    else if (spot.kind === 'hand') {
      if (spot.id === 'ups-screen') return setOpen({ sheet: 'ups' })
      const { next, why } = scene.current!.use(spot.id)
      if (why) setSaid(why)
      else if (next) {
        const cutOff = (next.power?.lost.length ?? 0) > (net.power?.lost.length ?? 0)
        change(next)
        if (cutOff) setSaid('Power went while things were running. Anything the switch had not saved is gone. You can still finish the job, and the report will count this.')
      }
    }
    else if (spot.kind === 'setup') setOpen({ sheet: 'setup', id: spot.device })
    else if (spot.kind === 'jack') {
      const d = device(spot.device)
      if (!tool.inHand) return setSaid('A wall socket. To find where it comes out you need the cable tracer, on the table by the laptop.')
      const back = tool.sender === d.id
      setState((s) => ({ ...s, tool: { inHand: true, sender: back ? undefined : d.id } }))
      scene.current?.made('createNetworkPlugIn', spot.at)
      setSaid(back ? 'You unclip the sender.' : `The sender is clipped on the ${d.name.toLowerCase()} socket, warbling into the wall. Now find it at the patch panel.`)
    } else if (spot.kind === 'spare') {
      const ends = net.spare ?? []
      if (state.spare) change({ ...net, spare: undefined }, { spare: false })
      else if (ends.length) return setSaid('The spare lead is plugged into the switch. Unplug an end at its port first.')
      else if (held) return setSaid(`Put down ${lead(held)} first.`)
      else change(net, { spare: true })
      setSaid(state.spare ? 'You hang the spare lead back up.' : 'You take the spare lead. It has a plug at each end, and nothing on it says where it should go.')
    } else if (spot.kind === 'panel') {
      const d = devices.find((v) => v.panel === spot.n && v.id in net.devices)
      const id = d?.id as DeviceId | undefined
      // With the tracer in hand the socket is probed, as the prompt says, even if a lead hangs loose there.
      if (tool.inHand) {
        if (!tool.sender) return setSaid('Silence. The sender is not clipped on anything.')
        const off = Math.abs(spot.n - device(tool.sender).panel!)
        if (off) return setSaid(off === 1 ? `A${spot.n}: a faint warble. Close.` : `A${spot.n}: nothing but hiss.`)
        const to = tool.sender
        setState((s) => ({ ...s, traced: s.traced.includes(to) ? s.traced : [...s.traced, to] }))
        setSaid(`Loud and steady. The ${device(to).name.toLowerCase()} socket comes out at A${spot.n}.`)
      } else if (id && held === id) { setState((s) => ({ ...s, held: undefined })); setSaid(`You leave ${lead(id)} hanging.`) }
      else if (id && !held && !net.cables[id]) take(id, `You take the lead from socket A${spot.n}.`)
      else if (held) setSaid(`Put down ${lead(held)} first.`)
      else if (id && net.cables[id]) {
        if (again) return take(id, `You pull lead A${spot.n} out of the patch panel.`, true, net.cables[id])
        tugged.current = spot.n
        scene.current?.tug(id)
        setSaid(`You tug the lead at A${spot.n}. Its other end moves at port ${net.cables[id]}. Use it again to pull it out here.`)
      }
    } else if (net.spare?.includes(spot.port) && !held) {
      // Pulling one end leaves it in your hand, with the other still in.
      const rest = net.spare.filter((n) => n !== spot.port)
      change({ ...net, spare: rest.length ? rest : undefined }, { spare: true })
      click()
      setSaid(`You pull the spare lead out of port ${spot.port}.`)
    } else if (state.spare) {
      if (inPort(net, spot.port)) return setSaid(`Port ${spot.port} already has a lead in it.`)
      const ends = [...(net.spare ?? []), spot.port]
      const next = { ...net, spare: ends }
      change(next, { spare: ends.length < 2 })
      click()
      setSaid(ends.length < 2 ? `One end is in port ${spot.port}. The other is still in your hand.`
        : storm(next) !== undefined ? 'Every light on the switch starts flickering at once.' : `Both ends are in: ports ${ends[0]} and ${ends[1]}.`)
    } else if (held) {
      if (net.spare?.includes(spot.port)) return setSaid(`Port ${spot.port} already has a lead in it.`)
      const there = inPort(net, spot.port)
      if (there && there.id !== held) setSaid(`Port ${spot.port} already has a lead in it.`)
      else {
        const shut = change(cable(net, held, spot.port), { held: undefined })
        click()
        setSaid(shut.length ? `Click. Port security saw a different device and shut port ${spot.port}.` : `Click. Lead A${device(held).panel} is in port ${spot.port}.${net.switch!.running.ports[spot.port - 1].up ? '' : ' The port is shut down, so its light stays off.'}`)
      }
    } else {
      const there = inPort(net, spot.port)
      if (!there) setSaid(`Port ${spot.port} is empty.`)
      else take(there.id as DeviceId, `You pull ${lead(there.id as DeviceId)} out of port ${spot.port}.`, true)
    }
  } })

  useEffect(() => {
    try {
      scene.current = createWarehouse(host.current!, { aim: aim.set, use: (s) => use.current(s), locked: setLocked })
      // For the headless playthrough only; left out of a release build.
      if (import.meta.env.DEV || import.meta.env.VITE_HOOKS) (window as unknown as { __warehouse?: object }).__warehouse = scene.current
    } catch { setFailed(true) }
    return () => { scene.current?.dispose(); scene.current = undefined }
  }, [])
  useEffect(() => {
    scene.current?.refresh(net, traced, held, state.spare, stayed)
    localStorage.setItem(keyOf(job), JSON.stringify(state))
  }, [state, net, traced, held, stayed, found, job])
  const over = !!morning?.ended
  useEffect(() => {
    scene.current?.pause(!!open || over)
    scene.current?.converse(open?.sheet === 'person' ? open.who : undefined)
  }, [open, over])
  useEffect(() => dev('morning', { get: () => state, set: setState, rules: () => import('../site/morning') }))
  const onPhone = useRef(false)
  useEffect(() => { onPhone.current = open?.sheet === 'phone' || open?.sheet === 'call' }, [open])
  useScreen(!!open && ['console', 'setup', 'ups', 'job', 'phone', 'call'].includes(open.sheet))
  // The morning goes on while you read and talk. It waits only before you begin and once it is over.
  const running = !!morning && !morning.ended && open?.sheet !== 'brief'
  useEffect(() => {
    if (!running) return
    return everyBeat(() => setState((s) => s.morning ? { ...s, morning: tick(s.morning, s.site, RATE, screen.up, onPhone.current) } : s))
  }, [running])
  // For the headless playthrough only: lets minutes of the morning go by.
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __skip?: (s: number) => void }).__skip = (seconds) => setState((s) => { let m = s.morning; for (let i = 0; m && i < seconds; i += RATE) m = tick(m, s.site, RATE); return { ...s, morning: m } })
  }, [])
  const before = useRef<Morning>(undefined)
  const arrived = !!morning && !morning.gone && morning.t >= 40 * 60
  const left = !!morning?.gone
  const loading = arrived && morning.labelled - morning.loaded >= 0.5 && reaches(net, 'scanners', 'server')
  // With ten minutes left and the bay still stuck, Dana comes to find you.
  const fetching = !!morning && !morning.gone && morning.t >= 40 * 60 + 120 && !(reaches(net, 'printer', 'server') && reaches(net, 'scanners', 'server'))
  useEffect(() => {
    if (fetching) setSaid('Dana is coming over from the packing bench.')
  }, [fetching])
  useEffect(() => {
    const view = scene.current
    if (!view) return
    view.bay({ morning: !!morning, labelled: morning?.labelled ?? 0, loaded: morning?.gone?.loaded ?? morning?.loaded ?? 0, arrived: arrived || left, left, loading,
      clock: morning ? clock(morning.t) : '', leaves: morning ? clock(departs(morning)) : '', labels: reaches(net, 'printer', 'server'), scanners: reaches(net, 'scanners', 'server'),
      lastCall: !!morning?.lastCall, unlabelled: morning ? unlabelled(morning) : 0, fetching })
    const was = before.current
    before.current = morning
    const powered = !net.power || net.power.switchOn
    view.loop('belt', 'createConveyorBelt', [-5.6, 0.9, 6.6], powered && (!morning || loading))
    view.loop('lift', 'createForkliftDriving', [0.8, 0.8, 7.6], !!morning && !left && morning.labelled - morning.loaded >= 1)
    view.loop('lorry', 'createLorryIdle', [-6.8, 1, 6.2], running && arrived)
    if (!morning || !was || was === morning) return
    const passed = (a: number, b: number) => Math.floor(b / 6) > Math.floor(a / 6)
    if (passed(was.labelled, morning.labelled)) view.made('createLabelPrinter', [6.05, 1.1, 3.45])
    if (passed(was.loaded, morning.loaded)) view.made('createBarcodeAccepted', [-4.8, 1.1, 6.6])
    if (morning.ringing && morning.ringing !== was.ringing) view.made('createDeskPhoneRing', [-4.05, 0.9, -3.75], 1.5)
    if (was.t < 40 * 60 && morning.t >= 40 * 60) { view.made('createLorryArrive', [-6.8, 1, 6.2], 1.5); view.made('createRollerDoorOpen', [-6.7, 1.5, 6.2]) }
    if (!was.gone && morning.gone) { view.made('createRollerDoorClose', [-6.7, 1.5, 6.2]); view.made('createLorryLeave', [-6.8, 1, 6.2], 1.5) }
  }, [morning, net, arrived, left, loading, running, fetching])
  useEffect(() => { if (morning?.ended) keepBehind(morning, net) }, [morning, net])
  // The probe warbles as it comes near the socket the sender is on.
  const probing = tool.inHand && !!tool.sender
  useEffect(() => {
    const hear = () => { const at = aim.get(); setProbed(probing && at?.kind === 'panel' ? at : undefined) }
    hear()
    return aim.listen(hear)
  }, [aim, probing])
  const near = tool.inHand && tool.sender && probed?.kind === 'panel' ? Math.abs(probed.n - device(tool.sender).panel!) : 9
  useEffect(() => {
    const view = scene.current
    if (!view) return
    const jack = tool.sender ? view.jack(tool.sender) : undefined
    view.trace({ inHand: tool.inHand, sender: jack?.at, turn: jack?.turn, signal: near === 0 ? 2 : near === 1 ? 1 : 0 })
  }, [tool, near])
  useEffect(() => {
    if (near > 1 || probed?.kind !== 'panel') return
    const at = probed.at, sound = near ? 'createMouseClick' : 'createBarcodeAccepted'
    scene.current?.made(sound, at)
    const beat = setInterval(() => scene.current?.made(sound, at), near ? 700 : 300)
    return () => clearInterval(beat)
  }, [near, probed])
  useEffect(() => {
    if (!said) return
    const gone = setTimeout(() => setSaid(''), 5000)
    return () => clearTimeout(gone)
  }, [said])
  useRoomKeys(!!open, open?.sheet === 'reading', () => setOpen(undefined), () => setOpen({ sheet: 'job' }))
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || pressed(e) !== 'p' || open) return
      e.stopImmediatePropagation()
      setOpen({ sheet: morning?.ringing ? 'call' : 'phone' })
    }
    return roomKeys(press, true)
  }, [open, morning?.ringing])

  const choose = (next: Job, again = false, variation: Variation = 'original') => {
    const kept = stored(next)
    setJob(next)
    before.current = undefined
    setState(again || (kept.morning && kept.morning.variation !== variation) ? fresh(next, variation) : kept)
    setTerminal(newTerminal)
    setChecked(false)
    setSaid('')
    setOpen(undefined)
  }
  const results = grade(JOBS[job], net)
  const variation = morning?.variation
  const brief = (job === 'outage' && MORNINGS.find(([v]) => v === variation)?.[2]) || JOBS[job].brief
  const hints = HINTS[job === 'outage' && variation && variation !== 'original' ? variation : job]
  const promptFor = (aim: Spot | undefined) => !aim ? '' : aim.kind === 'read' ? `Look: ${read(aim.id, net).name}` : aim.kind === 'console' ? 'Use the switch console' : aim.kind === 'box' ? ''
    : aim.kind === 'hand' ? (net.power ? handPrompt(items.find((i) => i.id === aim.id)!, net) : '')
    : aim.kind === 'setup' ? `Set up and test the ${device(aim.device).name.toLowerCase()}`
    : aim.kind === 'jack' ? (!tool.inHand ? `The ${device(aim.device).name.toLowerCase()} wall socket` : tool.sender === aim.device ? 'Take the sender back' : `Clip the sender on the ${device(aim.device).name.toLowerCase()} socket`)
    : aim.kind === 'person' ? (morning ? `Talk to ${PEOPLE[aim.who].name}` : 'Busy')
    : aim.kind === 'tracer' ? (tool.inHand ? 'Put the tracer down' : 'Take the cable tracer')
    : aim.kind === 'panel' ? (tool.inHand ? `Probe socket A${aim.n}${near === 0 ? ': loud warble' : near === 1 ? ': faint warble' : ''}`
      : !held && Object.values(net.devices).some((d) => d.panel === aim.n && net.cables[d.id]) ? `Tug the lead at A${aim.n}` : `Patch panel socket A${aim.n}`)
    : held && stayed && aim.kind !== 'spare' ? `The panel end goes into socket A${device(held).panel}`
    : aim.kind === 'spare' ? (state.spare ? 'Hang the spare lead back up' : net.spare?.length ? 'The spare lead’s hook' : 'Take the spare lead')
    : net.spare?.includes(aim.port) && !held ? `Unplug the spare lead from port ${aim.port}`
    : state.spare ? (inPort(net, aim.port) ? `Port ${aim.port} is taken` : `Plug the spare lead into port ${aim.port}`)
    : held ? (inPort(net, aim.port) ? `Port ${aim.port} is taken` : `Plug ${lead(held)} into port ${aim.port}`)
    : inPort(net, aim.port) ? `Unplug the lead in port ${aim.port}` : `Port ${aim.port}: empty`

  const reading = open?.sheet === 'reading' ? read(open.id, net) : undefined
  const done = results.filter((r) => r.ok).length
  useEffect(() => {
    if (checked || found.length || net.events.length) reached(JOBS[job].id, checked && done === results.length ? 'done' : 'started')
  }, [found, net, checked, done, results.length, job])

  /** The notebook's page of the menu: what was found, one thing to do, and starting over kept out of the way. */
  function notebook() {
    const passed = done === results.length
    const sign = morning?.gone && !morning.ended
    const test = <Button variant={sign ? 'secondary' : 'primary'} onClick={() => setChecked(true)}>Test the network</Button>
    return (
      <section aria-label="Notebook" className="flex max-w-xl flex-col gap-4">
        <h2 className="font-serif text-2xl font-semibold">Notebook</h2>
        <Help key={`${job} ${variation}`} hints={hints} text={brief} />
        {found.length > 0 && <ul className="list-disc pl-5">{found.map((id) => <li key={id}>{read(id, net).note}</li>)}</ul>}
        {traced.length > 0 && <p className="text-muted">Traced: {devices.filter((d) => traced.includes(d.id as DeviceId)).map((d) => `A${d.panel} ${d.name.toLowerCase()}`).join(', ')}.</p>}
        {checked && (
          <>
            <p className="font-semibold">{done} of {results.length} pass</p>
            <ul className="flex flex-col gap-1">
              {results.map((c) => <li key={c.name} className={c.ok ? 'text-good' : 'text-warn'}><strong>{c.ok ? 'Pass' : 'Fail'}</strong> · {c.name}: {c.seen ?? c.detail}</li>)}
            </ul>
            {passed && <p role="status" className="border-t border-line pt-3 font-semibold text-good">Job done. {{ outage: 'Labels print, the scanners sync, and visitors are off the stock network.', bench: 'Bench 2 is in service, secured and saved.', power: 'The comms room stays up through a short power cut again, and nothing lost power while it was running.' }[job]}</p>}
          </>
        )}
        <div className="flex flex-wrap gap-2">
          {sign && <Button onClick={() => { setMorning(signOff(morning)); setOpen(undefined) }}>Sign off the morning</Button>}
          {!checked && test}
          {checked && !morning && <Button onClick={() => setOpen({ sheet: 'end' })}>{passed ? 'Finish the job' : 'Give up and see why'}</Button>}
          {checked && passed && morning && !morning.gone && <Button onClick={() => { setMorning(waitForLorry(morning, net)); setOpen(undefined) }}>Wait for the lorry</Button>}
        </div>
        <p className="mt-4 flex flex-wrap gap-x-6 gap-y-1 border-t border-line pt-3 text-sm">
          <button type="button" className="link cursor-pointer" onClick={() => setOpen({ sheet: 'brief' })}>Other job</button>
          <button type="button" className="link cursor-pointer" onClick={() => choose(job, true, morning?.variation)}>Start this job again</button>
        </p>
      </section>
    )
  }

  return (
    <main ref={main} id="main" data-lenis-prevent className="relative overflow-hidden bg-[#0d121b]">
      <div ref={host} data-room className="room-host absolute inset-0" />
      <Arrival id="warehouse" />
      {failed && <NoRoom what="3D warehouse" />}
      {/* A tug is watched at the switch ports, so its message goes to the top, out of the way. */}
      {said && <p role="status" className={`pointer-events-none absolute ${said.startsWith('You tug') ? 'top-16' : 'bottom-24'} left-1/2 w-max max-w-[92%] -translate-x-1/2 border border-line bg-surface/92 px-3 py-1.5 text-sm`}>{said}</p>}
      <Hud task={open?.sheet === 'brief' || morning?.ended ? undefined : {
        goal: brief,
        next: morning?.gone ? `The lorry has gone. ${checked && done === results.length ? 'Sign off' : 'Finish the repair, or sign off,'} in the notebook (Tab).`
          : checked && done === results.length ? (morning ? 'Everything passes. In the notebook (Tab), wait for the lorry, then sign off the morning.' : 'Everything passes. The job is done.')
            : checked ? results.some((r) => !r.ok && /lost power|before its power/.test(r.name)) ? 'Something running lost power, and that cannot be undone. Repair the rest, or start this job again in the notebook (Tab).'
              : 'Some tests still fail. Read them in the notebook (Tab) and find out why.'
              : found.length === 0 && (morning ? !morning.moves : net.events.length === 0) ? job === 'bench' ? 'Read the work order and the address plan at the network cabinet.' : 'Find out what is not working. Start at the network cabinet and the benches.'
                : job === 'bench' ? 'Cable, address and secure the new devices, then test the network from the notebook (Tab).' : 'Fix the fault, then test the network from the notebook (Tab).',
        careful: `People are working on this network. Change only what ${job === 'bench' ? 'bench 2' : 'the fault'} needs.`,
        items: checked ? results : undefined,
        missed: morning?.missed?.map((id) => ({ from: PEOPLE[call(id).person].name, why: call(id).text, back: () => { setMorning(callBack(morning, id)); setOpen({ sheet: 'call' }) } })),
      }} notices={morning && open?.sheet !== 'brief' && !morning.ended && <MorningBar m={morning} answerPhone={() => setOpen({ sheet: 'call' })} read={(message) => setOpen({ sheet: 'call', message })} />} sound={(next) => scene.current?.sound(next)} title={JOBS[job].title} locked={locked} open={!!open} prompt={<Aimed at={aim}>{(aim) => <PromptLine>{promptFor(aim)}</PromptLine>}</Aimed>} notebook={() => setOpen({ sheet: 'job' })}
        book={{ shown: open?.sheet === 'job', close: () => setOpen(undefined), page: notebook() }}
        sub={<>Simulated network · {net.power && !net.power.switchOn ? 'switch has no power' : storm(net) !== undefined ? 'every port light is flickering' : net.switch!.tripped.length ? `port ${net.switch!.tripped.join(', ')} shut by security` : 'switch up'}{held && <p className="font-semibold text-warn">In your hand: {lead(held)} ({device(held).lead})</p>}{state.spare && <p className="font-semibold text-warn">In your hand: the spare lead</p>}{tool.inHand && <p className="font-semibold text-warn">Cable tracer{tool.sender ? `: sender on the ${device(tool.sender).name.toLowerCase()} socket` : ''}</p>}{inHand(net) && <p className="font-semibold text-warn">In your hand: {inHand(net)!.name}</p>}</>} />
      {open?.sheet === 'brief' && (
        <Sheet label="Choose a job" title="Kestrel Freight">
          <p className="text-sm text-muted">The morning jobs run against the clock. Fifty minutes in the warehouse take about twelve minutes of your time, and the lorry leaves even if you are not done.</p>
          {MORNINGS.map(([v, title, brief]) => (
            <div key={v} className="flex flex-col gap-2 border-t border-line pt-3">
              <p><strong>{title}.</strong> {brief}</p>
              <Button onClick={() => choose('outage', false, v)}>{title}</Button>
            </div>
          ))}
          {(Object.keys(JOBS) as Job[]).filter((j) => j !== 'outage').map((j) => (
            <div key={j} className="flex flex-col gap-2 border-t border-line pt-3">
              <p><strong>{JOBS[j].title}.</strong> {JOBS[j].brief}</p>
              <Button onClick={() => choose(j)}>{JOBS[j].title}</Button>
            </div>
          ))}
          <p className="text-sm text-muted">You move patch leads at the cabinet and configure the switch on the laptop beside it. The network and switch are simulated.</p>
        </Sheet>
      )}
      {reading && (
        <Sheet label={reading.title} title={reading.title}>
          {reading.text.map((line) => <p key={line}>{line}</p>)}
          {morning && open?.sheet === 'reading' && open.id === 'sticky' && !morning.restarted && !morning.ended && (
            <Button variant="secondary" onClick={() => { setMorning(restart(morning)); setSaid(morning.got.serverSafe ? 'Priya has told everyone to leave it alone.' : 'You restart the server and wait six minutes. Nothing has changed, so the server was not the cause.') }}>Do what it says: restart the server</Button>
          )}
          <Button onClick={() => setOpen(undefined)}>Back <kbd>{keyName('e')}</kbd></Button>
        </Sheet>
      )}
      {open?.sheet === 'console' && <Console time={clock(morning?.t ?? 0)} covered={(yes) => scene.current?.cover(yes)} net={net} terminal={terminal} close={() => setOpen(undefined)} send={(line) => {
        const out = net.power && !net.power.switchOn ? { site: net, mode: terminal.mode, out: ['(no response: the switch has no power)'] } : run(net, terminal.mode, line)
        change(out.site)
        setTerminal({ mode: out.mode, lines: [...terminal.lines, `${promptOf(terminal.mode)} ${line}`, ...out.out].slice(-300) })
      }} />}
      {open?.sheet === 'person' && morning && <PersonSheet key={open.who} who={open.who} m={morning} net={net} set={setMorning} close={() => setOpen(undefined)} />}
      {!open && <PhoneButton unread={!!morning && !morning.ended && !!(morning.ringing || morning.unread?.length)} raise={() => setOpen({ sheet: morning?.ringing ? 'call' : 'phone' })} />}
      {(open?.sheet === 'phone' || open?.sheet === 'call') && (
        <Phone key={open.sheet === 'call' ? open.message ?? 'ringing' : 'phone'} title={JOBS[job].title} task={brief} hints={hints} first={open.sheet === 'call' ? 'call' : 'ticket'}
          messages={(morning?.unread ?? []).map((id) => ({ from: PEOPLE[call(id).person].name, text: call(id).text, replies: [{ text: 'Reply', pick: () => setOpen({ sheet: 'call', message: id }) }] }))}
          sound={(next) => scene.current?.sound(next)} close={() => setOpen(undefined)} answer={open.sheet === 'phone' && morning?.ringing ? () => setOpen({ sheet: 'call' }) : undefined}
          people={open.sheet === 'call' && morning ? <CallSheet m={morning} set={setMorning} message={open.message} close={() => setOpen(undefined)} /> : undefined}
          check={() => <ul aria-label="The job now" className="flex flex-col gap-1">{results.map((r) => <li key={r.name} className={r.ok ? 'text-good' : 'text-warn'}>{r.ok ? '✓' : '✗'} {r.name}</li>)}</ul>} />
      )}
      {morning?.ended && open?.sheet !== 'brief' && <MorningEnd key={morning.variation} m={morning} net={net} again={() => choose('outage', true, morning.variation)} other={() => setOpen({ sheet: 'brief' })} />}
      {open?.sheet === 'end' && <JobEnd job={JOBS[job]} net={net} back={() => setOpen(undefined)} again={() => choose(job, true)} other={() => setOpen({ sheet: 'brief' })} />}
      {open?.sheet === 'setup' && <Setup key={open.id} net={net} id={open.id} close={() => setOpen(undefined)} apply={(a) => change(setAddress(net, open.id, a))} />}
      {open?.sheet === 'ups' && net.power && <UpsSheet net={net} close={() => setOpen(undefined)} />}
    </main>
  )
}

/** What the battery backup's screen and label say. */
function UpsSheet({ net, close }: { net: Site; close: () => void }) {
  const p = net.power!
  const lines = [p.ups === 'on' ? (p.battery === 'worn' ? 'REPLACE BATTERY · runtime 0 min' : p.battery === 'new' ? 'ON LINE · battery good' : 'NO BATTERY') : 'OUTPUT OFF',
    ...(p.battery === 'worn' ? ['Log: mon 06:12, wed 14:03, thu 08:51: mains dipped, battery failed, output dropped.'] : []),
    'Label: feeds the switch and the stock server. Output must be off to change the battery.']
  return (
    <section aria-label="Battery backup" className="absolute top-1/2 left-1/2 flex w-[min(30rem,92%)] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 border border-line bg-surface p-5">
      <h2 className="font-serif text-xl font-semibold">Battery backup</h2>
      {lines.map((line) => <p key={line} className="text-sm">{line}</p>)}
      <div><Button variant="secondary" onClick={close}>Close</Button></div>
    </section>
  )
}

function Setup({ net, id, apply, close }: { net: Site; id: DeviceId; apply: (a: Static) => void; close: () => void }) {
  const [a, setA] = useState<Static>(() => net.devices[id].address as Static)
  const [tested, setTested] = useState(false)
  const up = linked(net, id), camera = id === 'bcam'
  const fault = addressFault(net, id)
  const ok = camera ? vlanOf(net, id) === 30 && !fault : reaches(net, id, 'server')
  return (
    <form aria-label={device(id).name} className="absolute top-1/2 left-1/2 flex w-[min(28rem,92%)] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 border border-line bg-surface p-5"
      onSubmit={(e: FormEvent) => { e.preventDefault(); apply({ ip: a.ip.trim(), mask: a.mask.trim(), gateway: a.gateway.trim() }); setTested(true) }}>
      <h2 className="font-serif text-xl font-semibold">{device(id).name}</h2>
      <p className="text-sm text-muted">{up ? `Link up, on ${vlanName(net, vlanOf(net, id))}.` : 'No link.'} Address now: {addressOf(net, id)}. Simulated device.</p>
      {([['ip', 'IP address'], ['mask', 'Subnet mask'], ['gateway', 'Gateway']] as const).map(([field, label]) => (
        <label key={field} className="flex items-center justify-between gap-3 text-sm whitespace-nowrap">{label}
          <input autoFocus={field === 'ip'} value={a[field]} spellCheck={false} onChange={(e) => { setA({ ...a, [field]: e.target.value }); setTested(false) }} className="w-44 border border-line bg-transparent px-2 py-1 font-mono" />
        </label>
      ))}
      {tested && <p role="status" className={ok ? 'text-sm font-semibold text-good' : 'text-sm font-semibold text-warn'}>
        {ok ? (camera ? 'Picture is coming through on the camera network.' : 'ping 192.168.10.11: reply from the stock server.') : `No reply: ${!up ? 'no link' : fault ?? `this port is on ${vlanName(net, vlanOf(net, id))}`}.`}
      </p>}
      <div className="flex gap-2">
        <Button type="submit">Apply and test</Button>
        <Button variant="secondary" type="button" onClick={close}>Close</Button>
      </div>
    </form>
  )
}

function Console({ net, terminal, send, close, covered, time }: { time: string; covered: (yes: boolean) => void; net: Site; terminal: Terminal; send: (line: string) => void; close: () => void }) {
  const side = ['Ports now', ...interfaceTable(net).map((l) => l.slice(0, 30))].join('\n')
  return (
    <Desktop name="Switch console" note="Simulated switch" clock={time} covered={covered} close={close}
      programs={[{ id: 'work', title: 'sw-bay', dark: true, wide: true, body: <Computer book="switch" prompt={promptOf(terminal.mode)} lines={terminal.lines} send={send} side={side} /> }]} />
  )
}
