import { useEffect, useRef, useState, type FormEvent } from 'react'
import { asFound, console_, devices, inPort, morningCheck, ports, type Cabling, type Check, type DeviceId } from '../cases/warehouse/net'
import type { Spot } from '../cases/warehouse/place'
import { createWarehouse } from '../cases/warehouse/scene'
import { jackName, read, what, type ReadId } from '../cases/warehouse/story'
import { Button } from '../components/ui'
import { useFill } from '../lib/useFill'

const KEY = 'veyralabs.case.warehouse'
type Saved = { cabling: Cabling; held?: DeviceId; found: ReadId[]; traced: DeviceId[]; picked?: number; checked: boolean }
const fresh: Saved = { cabling: asFound, found: [], traced: [], checked: false }
const stored = (): Saved => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null
    return saved && devices.every((d) => typeof saved.cabling?.[d.id] === 'number') ? { ...fresh, ...saved } : fresh
  } catch { return fresh }
}
const ENOUGH = 4

type Open = { sheet: 'brief' | 'notebook' | 'console' } | { sheet: 'reading'; id: ReadId }

export default function WarehousePage() {
  const host = useRef<HTMLDivElement>(null)
  const main = useFill()
  const scene = useRef<ReturnType<typeof createWarehouse>>(undefined)
  const [state, setState] = useState(stored)
  const [open, setOpen] = useState<Open | undefined>({ sheet: 'brief' })
  const [aim, setAim] = useState<Spot>()
  const [locked, setLocked] = useState(false)
  const [failed, setFailed] = useState(false)
  const [said, setSaid] = useState('')
  const { cabling, held, found, traced } = state

  // The scene is made once, so what a use does is read from the newest render.
  const use = useRef<(spot: Spot) => void>(() => {})
  useEffect(() => { use.current = (spot) => {
    if (spot.kind === 'read') {
      setState((s) => ({ ...s, found: s.found.includes(spot.id) ? s.found : [...s.found, spot.id] }))
      setOpen({ sheet: 'reading', id: spot.id })
    } else if (spot.kind === 'console') setOpen({ sheet: 'console' })
    else if (spot.kind === 'jack') {
      const d = devices.find((v) => v.id === spot.device)!
      setState((s) => ({ ...s, traced: s.traced.includes(d.id) ? s.traced : [...s.traced, d.id] }))
      setSaid(`Beep. The ${jackName(d.id)} comes out at panel socket A${d.panel}, lit blue in the comms room.`)
    } else if (held) {
      const there = inPort(cabling, spot.port)
      if (there && there.id !== held) setSaid(`Port ${spot.port} already has a lead in it.`)
      else {
        setState((s) => ({ ...s, held: undefined, checked: false, cabling: { ...s.cabling, [held]: spot.port } }))
        setSaid(`Click. Lead A${devices.find((d) => d.id === held)!.panel} is in port ${spot.port}.`)
      }
    } else {
      const there = inPort(cabling, spot.port)
      if (!there) setSaid(`Port ${spot.port} is empty.`)
      else {
        setState((s) => ({ ...s, held: there.id, checked: false, cabling: { ...s.cabling, [there.id]: 0 } }))
        setSaid(`You pull lead A${there.panel} out of port ${spot.port}.`)
      }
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
    scene.current?.refresh(cabling, traced, held)
    for (const id of found) scene.current?.read(id)
    localStorage.setItem(KEY, JSON.stringify(state))
  }, [state, cabling, traced, held, found])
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
      else if (e.key === 'Tab' && !open) { e.preventDefault(); setOpen({ sheet: 'notebook' }) }
      else if (e.key.toLowerCase() === 'e' && open?.sheet === 'reading') { e.stopImmediatePropagation(); setOpen(undefined) }
    }
    window.addEventListener('keydown', press, true)
    return () => window.removeEventListener('keydown', press, true)
  }, [open])

  const checks = morningCheck(cabling)
  const fixed = checks.every((c) => c.ok)
  const answer = state.picked === undefined ? undefined : what.choices[state.picked]
  const heldDevice = devices.find((d) => d.id === held)
  const prompt = !aim ? '' : aim.kind === 'read' ? `Look: ${read(aim.id, cabling).name}` : aim.kind === 'console' ? 'Use the switch console'
    : aim.kind === 'jack' ? `Clip the cable tracer on the ${jackName(aim.device)} socket`
    : held ? (inPort(cabling, aim.port) ? `Port ${aim.port} is taken` : `Plug lead A${heldDevice!.panel} into port ${aim.port}`)
    : inPort(cabling, aim.port) ? `Unplug the lead in port ${aim.port}` : `Port ${aim.port}: empty`

  const reading = open?.sheet === 'reading' ? read(open.id, cabling) : undefined
  const sheet = 'absolute top-1/2 left-1/2 flex max-h-[85%] w-[min(36rem,92%)] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 overflow-y-auto border border-line bg-surface p-5'

  return (
    <main ref={main} id="main" data-lenis-prevent className="relative overflow-hidden bg-[#0d121b]">
      <div ref={host} className="absolute inset-0" />
      {failed && <p className="absolute inset-x-5 top-5 border border-warn bg-surface p-4">This computer could not draw the 3D warehouse.</p>}
      <header className="pointer-events-none absolute top-4 left-4 border-l-3 border-warn bg-surface/85 py-2 pr-4 pl-3">
        <h1 className="font-serif text-lg font-semibold">The bay that went quiet</h1>
        <p className="text-sm text-muted">{found.length} clues · {traced.length} of {devices.length} cables traced</p>
        {heldDevice && <p className="text-sm font-semibold text-warn">In your hand: lead A{heldDevice.panel} ({heldDevice.lead})</p>}
      </header>
      {said && <p role="status" className="pointer-events-none absolute bottom-14 left-1/2 w-max max-w-[92%] -translate-x-1/2 border border-line bg-surface/92 px-3 py-1.5 text-sm">{said}</p>}
      {!open && (
        <>
          <span aria-hidden className="pointer-events-none absolute top-1/2 left-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80" />
          {prompt && <p className="pointer-events-none absolute top-[calc(50%+4rem)] left-1/2 -translate-x-1/2 border border-line bg-surface/92 px-3 py-1.5 text-sm font-semibold whitespace-nowrap"><kbd>E</kbd> {prompt}</p>}
          <p className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 bg-surface/80 px-3 py-1 text-sm whitespace-nowrap text-muted">
            {locked ? 'W A S D walk · E use · Tab notebook · Esc free the mouse' : 'Click to look around · Tab opens the notebook'}
          </p>
          <Button size="sm" className="absolute top-4 right-4" onClick={() => setOpen({ sheet: 'notebook' })}>Notebook</Button>
        </>
      )}
      {open?.sheet === 'brief' && (
        <section aria-label="The call" className={sheet}>
          <h2 className="font-serif text-xl font-semibold">Kestrel Freight, Tuesday 07:40</h2>
          <p>No labels will print and the scanners on the loading bay are dead. The first lorry is due at 08:30. Priya, the shift manager, says the server has crashed again.</p>
          <p>Look round, work out what really happened, put it right, and run the morning check.</p>
          <p className="text-sm text-muted">Amber dots can be read. The wall sockets take your cable tracer. In the comms room you can pull leads out of the switch and move them.</p>
          <Button onClick={() => setOpen(undefined)}>Go in</Button>
        </section>
      )}
      {reading && (
        <section aria-label={reading.title} className={sheet}>
          <h2 className="font-serif text-xl font-semibold">{reading.title}</h2>
          {reading.text.map((line) => <p key={line}>{line}</p>)}
          <p className="text-sm text-muted">Added to your notebook.</p>
          <Button onClick={() => setOpen(undefined)}>Back <kbd>E</kbd></Button>
        </section>
      )}
      {open?.sheet === 'console' && <Console cabling={cabling} close={() => setOpen(undefined)} />}
      {open?.sheet === 'notebook' && (
        <section aria-label="Notebook" className={sheet}>
          <h2 className="font-serif text-xl font-semibold">Notebook</h2>
          {found.length === 0 && traced.length === 0 && <p className="text-muted">Nothing yet. Look for amber dots.</p>}
          <ul className="list-disc pl-5 text-sm">
            {found.map((id) => <li key={id}>{read(id, cabling).note}</li>)}
            {traced.length > 0 && <li>Traced: {devices.filter((d) => traced.includes(d.id)).map((d) => `A${d.panel} is the ${jackName(d.id)}`).join(', ')}.</li>}
          </ul>
          <h3 className="mt-2 font-semibold">Morning check</h3>
          {!state.checked
            ? <Button variant="secondary" onClick={() => setState((s) => ({ ...s, checked: true }))}>Run the morning check</Button>
            : <Results checks={checks} />}
          {found.length < ENOUGH ? <p className="text-sm text-muted">Read {ENOUGH - found.length} more before offering a theory.</p> : (
            <fieldset className="flex flex-col gap-1.5">
              <legend className="mb-1 font-semibold">{what.ask}</legend>
              {what.choices.map((c, i) => (
                <label key={c.text} className="flex cursor-pointer items-center gap-2 text-sm">
                  <input type="radio" name="what" checked={state.picked === i} onChange={() => setState((s) => ({ ...s, picked: i }))} /> {c.text}
                </label>
              ))}
              {answer && <p role="status" className={answer.right ? 'text-sm font-semibold text-good' : 'text-sm font-semibold text-warn'}>{answer.right ? 'Yes. ' : 'No. '}{answer.why}</p>}
            </fieldset>
          )}
          {fixed && state.checked && answer?.right && (
            <p role="status" className="border-t border-line pt-3 font-semibold text-good">Case closed. Labels print, the scanners sync, and visitors are off the stock network, with time to spare before 08:30.</p>
          )}
          <div className="flex gap-2">
            <Button onClick={() => setOpen(undefined)}>Close</Button>
            <Button variant="secondary" onClick={() => { setState(fresh); setOpen({ sheet: 'brief' }) }}>Start again</Button>
          </div>
        </section>
      )}
    </main>
  )
}

function Results({ checks }: { checks: Check[] }) {
  return (
    <ul className="flex flex-col gap-1 text-sm">
      {checks.map((c) => <li key={c.name} className={c.ok ? 'text-good' : 'text-warn'}><strong>{c.ok ? 'Pass' : 'Fail'}</strong> · {c.name}: {c.detail}</li>)}
    </ul>
  )
}

function Console({ cabling, close }: { cabling: Cabling; close: () => void }) {
  const [typed, setTyped] = useState('')
  const [lines, setLines] = useState<string[]>(['sw-bay console, read only. Type a command, or press one below.'])
  const end = useRef<HTMLDivElement>(null)
  const send = (command: string) => { setLines((l) => [...l, `sw-bay# ${command}`, ...console_(cabling, command)]); setTyped('') }
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [lines])
  return (
    <section aria-label="Switch console" className="absolute top-1/2 left-1/2 flex h-[min(34rem,85%)] w-[min(40rem,94%)] -translate-x-1/2 -translate-y-1/2 flex-col gap-2 border border-line bg-[#0c1210] p-4 text-[#cfe0d3]">
      <div className="min-h-0 flex-1 overflow-y-auto font-mono text-sm whitespace-pre">{lines.map((line, i) => <div key={i}>{line}</div>)}<div ref={end} /></div>
      <div className="flex flex-wrap gap-2">
        {['show interfaces status', 'show vlan brief', 'show mac address-table'].map((c) => <Button key={c} size="sm" variant="secondary" onClick={() => send(c)}>{c}</Button>)}
      </div>
      <form className="flex gap-2" onSubmit={(e: FormEvent) => { e.preventDefault(); if (typed.trim()) send(typed) }}>
        <input autoFocus aria-label="Command" value={typed} onChange={(e) => setTyped(e.target.value)} spellCheck={false} className="min-w-0 flex-1 border border-[#33443d] bg-transparent px-2 py-1 font-mono text-sm" />
        <Button size="sm" type="submit">Send</Button>
        <Button size="sm" variant="secondary" type="button" onClick={close}>Close</Button>
      </form>
      <p className="text-xs text-[#8fa398]">{ports.length} ports · simulated switch</p>
    </section>
  )
}
