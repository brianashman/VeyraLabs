import { useEffect, useRef, useState, type FormEvent } from 'react'
import { interfaceTable, prompt as promptOf, run, type Mode } from '../cases/warehouse/cli'
import { device, devices, JOBS, type DeviceId, type Job } from '../cases/warehouse/site'
import { SoundLevels } from '../places/SoundLevels'
import type { PowerPart, Spot } from '../cases/warehouse/place'
import { batteryDoor, fitBattery, serverPower, switchPower, takeBattery, takeSpare, upsOutput } from '../site/power'
import { createWarehouse } from '../cases/warehouse/scene'
import { read, type ReadId } from '../cases/warehouse/story'
import { Button } from '../components/ui'
import { useFill } from '../lib/useFill'
import { addressFault, addressOf, cable, inPort, linked, reaches, setAddress, vlanName, vlanOf, type Site, type Static } from '../site/model'
import { grade } from '../site/scenario'

type Saved = { site: Site; held?: DeviceId; found: ReadId[]; traced: DeviceId[] }
const keyOf = (job: Job) => `veyralabs.case.warehouse.v3.${job}`
const fresh = (job: Job): Saved => ({ site: JOBS[job].site(), found: [], traced: [] })
function stored(job: Job): Saved {
  try {
    const saved = JSON.parse(localStorage.getItem(keyOf(job)) ?? 'null') as Saved | null
    const ids = Object.keys(JOBS[job].site().devices)
    return saved?.site?.switch?.running.ports.length === 12 && !!saved.site.power === (job === 'power') && ids.every((id) => id in saved.site.devices && typeof saved.site.cables[id] === 'number') ? saved : fresh(job)
  } catch { return fresh(job) }
}

type Open = { sheet: 'brief' | 'job' | 'console' } | { sheet: 'reading'; id: ReadId } | { sheet: 'setup'; id: DeviceId } | { sheet: 'power'; part: PowerPart }
type Terminal = { mode: Mode; lines: string[] }
const newTerminal: Terminal = { mode: { at: 'exec' }, lines: ['sw-bay, a simulated switch. Type ? for the commands.'] }

export default function WarehousePage() {
  const host = useRef<HTMLDivElement>(null)
  const main = useFill()
  const scene = useRef<ReturnType<typeof createWarehouse>>(undefined)
  const [job, setJob] = useState<Job>('outage')
  const [state, setState] = useState(() => stored('outage'))
  const [open, setOpen] = useState<Open | undefined>({ sheet: 'brief' })
  const [terminal, setTerminal] = useState(newTerminal)
  const [aim, setAim] = useState<Spot>()
  const [locked, setLocked] = useState(false)
  const [failed, setFailed] = useState(false)
  const [said, setSaid] = useState('')
  const [checked, setChecked] = useState(false)
  const { site: net, held, found, traced } = state

  /** Every change to the site goes through here, so old results are dropped. Says which ports security has just shut. */
  const change = (next: Site, more: Partial<Saved> = {}) => {
    setState((s) => ({ ...s, ...more, site: next }))
    setChecked(false)
    return next.switch!.tripped.filter((n) => !net.switch!.tripped.includes(n))
  }
  const take = (id: DeviceId, how: string) => { change(cable(net, id, 0), { held: id }); setSaid(how) }
  const lead = (id: DeviceId) => `lead A${device(id).panel}`

  // The scene is made once, so what a use does is read from the newest render.
  const use = useRef<(spot: Spot) => void>(() => {})
  useEffect(() => { use.current = (spot) => {
    if (spot.kind === 'read') {
      setState((s) => ({ ...s, found: s.found.includes(spot.id) ? s.found : [...s.found, spot.id] }))
      setOpen({ sheet: 'reading', id: spot.id })
    } else if (spot.kind === 'console') setOpen({ sheet: 'console' })
    else if (spot.kind === 'power') {
      if (spot.part === 'spare') { change(takeSpare(net)); setSaid('You take the spare battery. It is heavier than it looks.') }
      else setOpen({ sheet: 'power', part: spot.part })
    }
    else if (spot.kind === 'setup') setOpen({ sheet: 'setup', id: spot.device })
    else if (spot.kind === 'jack') {
      const d = device(spot.device)
      setState((s) => ({ ...s, traced: s.traced.includes(d.id) ? s.traced : [...s.traced, d.id] }))
      setSaid(`Beep. The ${d.name.toLowerCase()} comes out at panel socket A${d.panel}, lit blue in the comms room.`)
    } else if (spot.kind === 'socket') {
      const d = device(spot.device)
      if (held === d.id) { setState((s) => ({ ...s, held: undefined })); setSaid(`You leave ${lead(d.id)} hanging.`) }
      else if (held) setSaid(`Put down ${lead(held)} first.`)
      else if (net.cables[d.id]) setSaid(`${lead(spot.device)} is already in port ${net.cables[d.id]}.`)
      else take(spot.device, `You take the lead from socket A${d.panel} (${d.name.toLowerCase()}).`)
    } else if (held) {
      const there = inPort(net, spot.port)
      if (there && there.id !== held) setSaid(`Port ${spot.port} already has a lead in it.`)
      else {
        const shut = change(cable(net, held, spot.port), { held: undefined })
        setSaid(shut.length ? `Click. Port security saw a different device and shut port ${spot.port}.` : `Click. Lead A${device(held).panel} is in port ${spot.port}.`)
      }
    } else {
      const there = inPort(net, spot.port)
      if (!there) setSaid(`Port ${spot.port} is empty.`)
      else take(there.id as DeviceId, `You pull ${lead(there.id as DeviceId)} out of port ${spot.port}.`)
    }
  } })

  useEffect(() => {
    try {
      scene.current = createWarehouse(host.current!, { aim: setAim, use: (s) => use.current(s), locked: setLocked })
      // For the headless playthrough only; left out of a release build.
      if (import.meta.env.DEV) (window as unknown as { __warehouse?: object }).__warehouse = scene.current
    } catch { setFailed(true) }
    return () => { scene.current?.dispose(); scene.current = undefined }
  }, [])
  useEffect(() => {
    scene.current?.refresh(net, traced, held)
    for (const id of found) scene.current?.read(id)
    localStorage.setItem(keyOf(job), JSON.stringify(state))
  }, [state, net, traced, held, found, job])
  useEffect(() => { scene.current?.pause(!!open) }, [open])
  useEffect(() => {
    if (!said) return
    const gone = setTimeout(() => setSaid(''), 5000)
    return () => clearTimeout(gone)
  }, [said])
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      if (e.key === 'Escape') setOpen(undefined)
      else if (e.key === 'Tab' && !open) { e.preventDefault(); setOpen({ sheet: 'job' }) }
      else if (e.key.toLowerCase() === 'e' && open?.sheet === 'reading') { e.stopImmediatePropagation(); setOpen(undefined) }
    }
    window.addEventListener('keydown', press, true)
    return () => window.removeEventListener('keydown', press, true)
  }, [open])

  const choose = (next: Job, restart = false) => {
    setJob(next)
    setState(restart ? fresh(next) : stored(next))
    setTerminal(newTerminal)
    setChecked(false)
    setSaid('')
    setOpen(undefined)
  }
  const results = grade(JOBS[job], net)
  const prompt = !aim ? '' : aim.kind === 'read' ? `Look: ${read(aim.id, net).name}` : aim.kind === 'console' ? 'Use the switch console'
    : aim.kind === 'power' ? { ups: 'Look at the battery backup', switch: 'Switch power rocker', server: 'Stock server', spare: 'Take the spare battery' }[aim.part]
    : aim.kind === 'setup' ? `Set up and test the ${device(aim.device).name.toLowerCase()}`
    : aim.kind === 'jack' ? `Clip the cable tracer on the ${device(aim.device).name.toLowerCase()} socket`
    : aim.kind === 'socket' ? (held === aim.device ? `Put ${lead(aim.device)} down` : `Socket A${device(aim.device).panel}: take the ${device(aim.device).name.toLowerCase()} lead`)
    : held ? (inPort(net, aim.port) ? `Port ${aim.port} is taken` : `Plug ${lead(held)} into port ${aim.port}`)
    : inPort(net, aim.port) ? `Unplug the lead in port ${aim.port}` : `Port ${aim.port}: empty`

  const reading = open?.sheet === 'reading' ? read(open.id, net) : undefined
  const sheet = 'absolute top-1/2 left-1/2 flex max-h-[85%] w-[min(36rem,92%)] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 overflow-y-auto border border-line bg-surface p-5'
  const done = results.filter((r) => r.ok).length

  return (
    <main ref={main} id="main" data-lenis-prevent className="relative overflow-hidden bg-[#0d121b]">
      <div ref={host} className="absolute inset-0" />
      {failed && <p className="absolute inset-x-5 top-5 border border-warn bg-surface p-4">This computer could not draw the 3D warehouse.</p>}
      <header className="pointer-events-none absolute top-4 left-4 border-l-3 border-warn bg-surface/85 py-2 pr-4 pl-3">
        <h1 className="font-serif text-lg font-semibold">{JOBS[job].title}</h1>
        <p className="text-sm text-muted">Simulated network · {net.power && !net.power.switchOn ? 'switch has no power' : net.switch!.tripped.length ? `port ${net.switch!.tripped.join(', ')} shut by security` : 'switch up'}</p>
        {held && <p className="text-sm font-semibold text-warn">In your hand: {lead(held)} ({device(held).lead})</p>}
        {net.power?.spare === 'hand' && <p className="text-sm font-semibold text-warn">In your hand: the spare battery</p>}
      </header>
      {said && <p role="status" className="pointer-events-none absolute bottom-24 left-1/2 w-max max-w-[92%] -translate-x-1/2 border border-line bg-surface/92 px-3 py-1.5 text-sm">{said}</p>}
      {!open && (
        <>
          <span aria-hidden className="pointer-events-none absolute top-1/2 left-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80" />
          {prompt && <p className="pointer-events-none absolute bottom-12 left-1/2 -translate-x-1/2 border border-line bg-surface/92 px-3 py-1.5 text-sm font-semibold whitespace-nowrap"><kbd>E</kbd> {prompt}</p>}
          <p className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 bg-surface/80 px-3 py-1 text-sm whitespace-nowrap text-muted">
            {locked ? 'W A S D walk · E use · Tab job sheet · Esc free the mouse' : 'Click to look around · Tab opens the job sheet'}
          </p>
          <div className="absolute top-4 right-4 flex gap-2">
            <Button size="sm" onClick={() => setOpen({ sheet: 'job' })}>Job sheet</Button>
            <SoundLevels change={(next) => scene.current?.sound(next)} />
          </div>
        </>
      )}
      {open?.sheet === 'brief' && (
        <section aria-label="Choose a job" className={sheet}>
          <h2 className="font-serif text-xl font-semibold">Kestrel Freight: three jobs</h2>
          {(Object.keys(JOBS) as Job[]).map((j) => (
            <div key={j} className="flex flex-col gap-2 border-t border-line pt-3">
              <p><strong>{JOBS[j].title}.</strong> {JOBS[j].brief}</p>
              <Button onClick={() => choose(j)}>{JOBS[j].title}</Button>
            </div>
          ))}
          <p className="text-sm text-muted">You move patch leads at the cabinet and configure the switch on the laptop beside it. The network and switch are simulated.</p>
        </section>
      )}
      {reading && (
        <section aria-label={reading.title} className={sheet}>
          <h2 className="font-serif text-xl font-semibold">{reading.title}</h2>
          {reading.text.map((line) => <p key={line}>{line}</p>)}
          <Button onClick={() => setOpen(undefined)}>Back <kbd>E</kbd></Button>
        </section>
      )}
      {open?.sheet === 'console' && <Console net={net} terminal={terminal} close={() => setOpen(undefined)} send={(line) => {
        const out = net.power && !net.power.switchOn ? { site: net, mode: terminal.mode, out: ['(no response: the switch has no power)'] } : run(net, terminal.mode, line)
        change(out.site)
        setTerminal({ mode: out.mode, lines: [...terminal.lines, `${promptOf(terminal.mode)} ${line}`, ...out.out].slice(-300) })
      }} />}
      {open?.sheet === 'setup' && <Setup key={open.id} net={net} id={open.id} close={() => setOpen(undefined)} apply={(a) => change(setAddress(net, open.id, a))} />}
      {open?.sheet === 'power' && net.power && <PowerSheet part={open.part} net={net} change={(next) => change(next)} close={() => setOpen(undefined)} />}
      {open?.sheet === 'job' && (
        <section aria-label="Job sheet" className={sheet}>
          <h2 className="font-serif text-xl font-semibold">{JOBS[job].title}</h2>
          <p>{JOBS[job].brief}</p>
          {!checked
            ? <Button onClick={() => setChecked(true)}>Test the network</Button>
            : <>
                <p className="text-sm font-semibold">{done} of {results.length} pass</p>
                <ul className="flex flex-col gap-1 text-sm">
                  {results.map((c) => <li key={c.name} className={c.ok ? 'text-good' : 'text-warn'}><strong>{c.ok ? 'Pass' : 'Fail'}</strong> · {c.name}: {c.detail}</li>)}
                </ul>
                {done === results.length && <p role="status" className="border-t border-line pt-3 font-semibold text-good">Job done. {{ outage: 'Labels print, the scanners sync, and visitors are off the stock network.', bench: 'Bench 2 is in service, secured and saved.', power: 'The comms room rides out a dip again, and nothing was pulled from under anybody.' }[job]}</p>}
              </>}
          {found.length > 0 && <ul className="list-disc pl-5 text-sm text-muted">{found.map((id) => <li key={id}>{read(id, net).note}</li>)}</ul>}
          {traced.length > 0 && <p className="text-sm text-muted">Traced: {devices.filter((d) => traced.includes(d.id as DeviceId)).map((d) => `A${d.panel} ${d.name.toLowerCase()}`).join(', ')}.</p>}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setOpen(undefined)}>Close</Button>
            <Button variant="secondary" onClick={() => setOpen({ sheet: 'brief' })}>Other job</Button>
            <Button variant="secondary" onClick={() => choose(job, true)}>Start this job again</Button>
          </div>
        </section>
      )}
    </main>
  )
}

/** The buttons on the battery backup, the switch's rocker and the server, with what each shows. */
function PowerSheet({ part, net, change, close }: { part: PowerPart; net: Site; change: (next: Site) => void; close: () => void }) {
  const p = net.power!, fed = p.ups === 'on'
  const title = { ups: 'Battery backup', switch: 'Switch power rocker', server: 'Stock server', spare: 'Spare battery' }[part]
  const lines = part === 'ups'
    ? [fed ? (p.battery === 'worn' ? 'REPLACE BATTERY · runtime 0 min' : p.battery === 'new' ? 'ON LINE · battery good' : 'NO BATTERY') : 'OUTPUT OFF',
      ...(p.battery === 'worn' ? ['Log: mon 06:12, wed 14:03, thu 08:51: mains dipped, battery failed, output dropped.'] : []),
      'Label: feeds the switch and the stock server. Output must be off to change the battery.']
    : part === 'switch' ? [p.switchOn ? 'Lights on, ports forwarding.' : fed ? 'Off.' : 'Off. No power from the backup.']
      : [p.server === 'up' ? 'Running: the stock system.' : fed ? 'Shut down. The power button is lit.' : 'Off. No power from the backup.']
  return (
    <section aria-label={title} className="absolute top-1/2 left-1/2 flex w-[min(30rem,92%)] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 border border-line bg-surface p-5">
      <h2 className="font-serif text-xl font-semibold">{title}</h2>
      {lines.map((line) => <p key={line} className="text-sm">{line}</p>)}
      <div className="flex flex-wrap gap-2">
        {part === 'ups' && <>
          <Button onClick={() => change(upsOutput(net, !fed))} disabled={!fed && p.battery === 'out'}>{fed ? 'Turn the output off' : 'Turn the output on'}</Button>
          <Button variant="secondary" onClick={() => change(batteryDoor(net, !p.door))}>{p.door ? 'Close the battery door' : 'Open the battery door'}</Button>
          {p.door && p.battery !== 'out' && <Button variant="secondary" onClick={() => change(takeBattery(net))}>Pull the battery out</Button>}
          {p.door && p.battery === 'out' && <Button variant="secondary" disabled={p.spare !== 'hand'} onClick={() => change(fitBattery(net))}>{p.spare === 'hand' ? 'Fit the spare battery' : 'Nothing in your hand to fit'}</Button>}
        </>}
        {part === 'switch' && <Button disabled={!p.switchOn && !fed} onClick={() => change(switchPower(net, !p.switchOn))}>{p.switchOn ? 'Switch it off' : 'Switch it on'}</Button>}
        {part === 'server' && <Button disabled={p.server !== 'up' && !fed} onClick={() => change(serverPower(net, p.server !== 'up'))}>{p.server === 'up' ? 'Shut down' : 'Press the power button'}</Button>}
        <Button variant="secondary" onClick={close}>Close</Button>
      </div>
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

function Console({ net, terminal, send, close }: { net: Site; terminal: Terminal; send: (line: string) => void; close: () => void }) {
  const [typed, setTyped] = useState('')
  const back = useRef(0)
  const end = useRef<HTMLDivElement>(null)
  const sent = terminal.lines.flatMap((l) => /^sw-bay\S*# (.+)/.exec(l)?.[1] ?? [])
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [terminal.lines])
  return (
    <section aria-label="Switch console" className="absolute top-1/2 left-1/2 flex h-[min(40rem,90%)] w-[min(54rem,96%)] -translate-x-1/2 -translate-y-1/2 gap-3 border border-line bg-[#0c1210] p-4 text-[#cfe0d3]">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="min-h-0 flex-1 overflow-auto font-mono text-sm whitespace-pre">{terminal.lines.map((line, i) => <div key={i}>{line}</div>)}<div ref={end} /></div>
        <form className="flex items-center gap-2 font-mono text-sm" onSubmit={(e: FormEvent) => { e.preventDefault(); send(typed); setTyped(''); back.current = 0 }}>
          <span>{promptOf(terminal.mode)}</span>
          <input autoFocus aria-label="Command" value={typed} spellCheck={false} autoComplete="off" onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
              e.preventDefault()
              back.current = Math.max(0, Math.min(sent.length, back.current + (e.key === 'ArrowUp' ? 1 : -1)))
              setTyped(back.current ? sent[sent.length - back.current] : '')
            }}
            className="min-w-0 flex-1 border border-[#33443d] bg-transparent px-2 py-1" />
          <Button size="sm" variant="secondary" type="button" onClick={close}>Close</Button>
        </form>
      </div>
      <aside className="hidden w-64 shrink-0 overflow-auto border-l border-[#33443d] pl-3 font-mono text-xs whitespace-pre text-[#8fa398] md:block">
        {['Ports now', ...interfaceTable(net).map((l) => l.slice(0, 30))].join('\n')}
      </aside>
    </section>
  )
}
