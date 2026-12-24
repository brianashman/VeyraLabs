import { useEffect, useRef, useState } from 'react'
import { Button } from '../components/ui'
import type { LogPage } from '../lib/investigation'
import { cameraOnline, footage } from '../site/physical'
import { alerts, type DetectionRule, type Site, type SiteEvent } from '../site/model'
import { consoles, run, type Console } from './sim'

/** A typed console on one simulated device. Its lines stay while the room is open. */
export function Terminal({ device, site, onSite, lines, onLines }:
  { device: Console; site: Site; onSite: (next: Site) => void; lines: string[]; onLines: (next: string[]) => void }) {
  const [line, setLine] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const { prompt } = consoles[device]
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [lines])
  return (
    <form className="flex min-h-0 flex-col gap-2" onSubmit={(e) => {
      e.preventDefault()
      const result = run(device, line, site)
      onLines(line.trim().toLowerCase() === 'cls' ? [] : [...lines, `${prompt} ${line}`, ...result.out].slice(-200))
      onSite(result.site)
      setLine('')
    }}>
      <div className="h-72 overflow-y-auto bg-[#0b1016] p-3 font-mono text-sm leading-relaxed whitespace-pre-wrap text-[#cfe3d8]" role="log">
        <p className="text-[#8fa398]">Simulated console. Type help for the commands.</p>
        {lines.map((l, i) => <p key={i}>{l}</p>)}
        <div ref={end} />
      </div>
      <label className="flex items-center gap-2 font-mono text-sm">{prompt}
        <input autoFocus aria-label="Command" className="min-w-0 flex-1 font-mono" spellCheck={false} autoComplete="off" value={line} onChange={(e) => setLine(e.target.value)} />
      </label>
    </form>
  )
}

/** The week's failed and remote sign-ins from the real records, as events a rule can be tried against. */
export async function weekOf(attemptId: string): Promise<SiteEvent[]> {
  const read = async (query: string, kind: string) => {
    const seen: SiteEvent[] = []
    for (let offset = 0, total = 1; offset < total; offset += 100) {
      const page = await (await fetch(`/api/investigations/${attemptId}/logs?${query}&offset=${offset}`)).json() as LogPage
      total = page.total
      seen.push(...page.events.flatMap((e) => {
        const source = e.fields.find((f) => f.name === 'IpAddress')?.value
        return source && source !== '-' ? [{ kind, source, computer: e.host, time: Date.parse(e.time) }] : []
      }))
    }
    return seen
  }
  return [...await read('eventId=4625', 'failed'), ...await read('eventId=4624&text=LogonType%3D10', 'remote')]
}

/** The log of a simulated site, newest last. */
export function SiteLog({ events }: { events: SiteEvent[] }) {
  const [text, setText] = useState('')
  const lines = events.map((e) => [new Date(e.time).toISOString().slice(5, 19).replace('T', ' '), e.computer, e.kind, e.source ?? '', e.user ?? '',
    Object.entries(e.fields ?? {}).map(([k, v]) => `${k}=${v}`).join(' ')])
  const shown = lines.filter((l) => text.toLowerCase().split(' ').every((w) => l.join(' ').toLowerCase().includes(w)))
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <input autoFocus aria-label="Search the log" placeholder="Search words" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full text-left font-mono text-xs leading-6">
          <thead><tr className="border-b border-line text-muted">{['Time', 'Where', 'What', 'From', 'Who', 'Details'].map((h) => <th key={h} className="pr-3 font-semibold">{h}</th>)}</tr></thead>
          <tbody>{shown.map((l, i) => <tr key={i} className="border-b border-line">{l.map((c, j) => <td key={j} className="pr-3 whitespace-nowrap">{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <p className="text-sm text-muted">{shown.length} of {lines.length} records. Simulated.</p>
    </div>
  )
}

export function RuleEditor({ events, signals, saved, onSave }:
  { events: SiteEvent[]; signals: [string, string][]; saved?: DetectionRule; onSave: (rule: DetectionRule) => void }) {
  const [rule, setRule] = useState<DetectionRule>(saved ?? { id: 'room', signal: signals[0][0], from: 'any', except: [], count: 3, minutes: 5 })
  const [except, setExcept] = useState(rule.except.join(' '))
  const [tried, setTried] = useState<string[]>()
  const change = (next: Partial<DetectionRule>) => { setRule({ ...rule, ...next }); setTried(undefined) }
  const whole = () => ({ ...rule, except: except.split(/[\s,]+/).filter(Boolean) })
  const field = 'flex items-center justify-between gap-3 text-sm font-semibold'
  return (
    <div className="flex flex-col gap-2">
      <label className={field}>Watch
        <select className="font-normal" value={rule.signal} onChange={(e) => change({ signal: e.target.value })}>
          {signals.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
        </select>
      </label>
      <label className={field}>From
        <select className="font-normal" value={rule.from} onChange={(e) => change({ from: e.target.value as DetectionRule['from'] })}>
          <option value="any">any address</option>
          <option value="outside">addresses outside the firm</option>
        </select>
      </label>
      <label className={field}>Except these addresses
        <input className="font-mono font-normal" value={except} placeholder="none" onChange={(e) => { setExcept(e.target.value); setTried(undefined) }} />
      </label>
      <label className={field}>Alert at
        <select className="font-normal" value={rule.count} onChange={(e) => change({ count: Number(e.target.value) })}>
          {[1, 3, 5, 10, 20, 50].map((n) => <option key={n} value={n}>{n} from one address</option>)}
        </select>
      </label>
      <label className={field}>Within
        <select className="font-normal" value={rule.minutes} onChange={(e) => change({ minutes: Number(e.target.value) })}>
          {[1, 5, 15, 60, 1440].map((n) => <option key={n} value={n}>{n === 1440 ? 'a day' : n === 60 ? 'an hour' : `${n} min`}</option>)}
        </select>
      </label>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" disabled={!events.length} onClick={() => setTried(alerts(whole(), events))}>{events.length ? 'Try on the records so far' : 'Reading the records…'}</Button>
        <Button size="sm" onClick={() => onSave(whole())}>Save rule</Button>
      </div>
      {tried && <p role="status" className="text-sm">{tried.length ? <>It would have alerted on <span className="font-mono">{tried.join(', ')}</span>.</> : 'It would have raised no alert.'}</p>}
      {saved && <p className="text-sm text-muted">A rule is saved. It is judged on what happens tonight.</p>}
    </div>
  )
}

/** A camera's recording, replayed as a plan of what it watches with whoever was there. */
export function CameraReplay({ site }: { site: Site }) {
  const cameras = Object.entries(site.premises?.cameras ?? {})
  const [camera, setCamera] = useState(cameras[0]?.[0] ?? '')
  const [step, setStep] = useState(0)
  const { clips, gaps } = footage(site, camera, Date.UTC(2026, 2, 9), site.clock)
  // The clips and the stretches with no picture, in order.
  const frames = [...clips.map((clip) => ({ from: clip.time, to: clip.time, clip })), ...gaps.map((g) => ({ ...g, clip: undefined }))].sort((a, b) => a.from - b.from)
  const at = Math.min(step, frames.length - 1), frame = frames[at]
  const clock = (time: number) => new Date(time).toISOString().slice(11, 16)
  const area = site.premises?.cameras[camera]?.area
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        {cameras.map(([id, c]) => <Button key={id} size="sm" variant={id === camera ? undefined : 'secondary'} onClick={() => { setCamera(id); setStep(0) }}>{c.name}</Button>)}
      </div>
      {!cameraOnline(site, camera) && <p className="text-sm text-warn">This camera is offline now. These are its earlier recordings.</p>}
      <svg viewBox="0 0 100 100" role="img" aria-label={frame?.clip ? `${frame.clip.who} ${frame.clip.does}` : 'No picture'} preserveAspectRatio="none" className="h-64 w-full bg-[#10161d]">
        <g fill="none" stroke="#54687d" strokeWidth="0.7">
          {area === 'bay'
            ? <><path d="M2 2 H98 V98 H2 Z" /><path d="M2 70 V88" stroke="#c9a15a" strokeWidth="2.5" /><path d="M98 60 V80" stroke="#c9a15a" strokeWidth="2.5" /><path d="M20 20 H46 V34 H20 Z M20 48 H46 V62 H20 Z M58 56 H76 V70 H58 Z" /><path d="M60 2 V28 M76 2 V28" /></>
            : <><path d="M14 2 V98 M86 2 V98" /><path d="M36 2 H64 V14 H36 Z" stroke="#c9a15a" /><path d="M66 24 H72 V34 H66 Z" /></>}
        </g>
        <g fill="#8fa3b5" style={{ font: '4px monospace' }}>
          {area === 'bay'
            ? <><text x="4" y="67">bay door</text><text x="84" y="57">front</text><text x="61" y="7">closet</text><text x="22" y="28">shelves</text></>
            : <><text x="39" y="10">NETWORK CLOSET</text><text x="66" y="39">reader</text></>}
        </g>
        {frame?.clip
          ? <g transform={`translate(${frame.clip.at[0]} ${frame.clip.at[1]})`}>
              <ellipse rx="3.4" ry="5" fill={frame.clip.who.startsWith('Mo') ? '#e08a3c' : frame.clip.who.startsWith('Jo') ? '#4a7fd0' : '#7d848c'} />
              <circle cy="-6" r="2.6" fill={frame.clip.who.startsWith('Grey') ? '#63696f' : '#d9b494'} />
            </g>
          : <text x="50" y="52" textAnchor="middle" fill="#ffb65c" style={{ font: '7px monospace' }}>NO PICTURE</text>}
      </svg>
      {frame && (
        <p role="status" className="min-h-10 text-sm">
          <span className="font-mono">{clock(frame.from)}{frame.clip ? '' : ` to ${clock(frame.to)}`}</span> {frame.clip ? <><b>{frame.clip.who}</b> {frame.clip.does}.</> : 'The camera recorded nothing. The log on the analyst console may say why.'}
        </p>
      )}
      <div className="flex items-center gap-2">
        <Button size="sm" variant="secondary" disabled={at <= 0} onClick={() => setStep(at - 1)}>Earlier</Button>
        <input type="range" aria-label="Recording time" className="flex-1" min={0} max={Math.max(0, frames.length - 1)} value={Math.max(0, at)} onChange={(e) => setStep(Number(e.target.value))} />
        <Button size="sm" variant="secondary" disabled={at >= frames.length - 1} onClick={() => setStep(at + 1)}>Later</Button>
      </div>
      <p className="text-sm text-muted">Monday 9 March, UTC. Simulated: drawn from what was in the camera’s view.</p>
    </div>
  )
}
