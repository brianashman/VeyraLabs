import { useEffect, useRef, useState } from 'react'
import { Button } from '../components/ui'
import type { LogPage } from '../lib/investigation'
import { alerts, devices, run, type Device, type Rule, type Seen, type State } from './sim'

/** A typed console on one simulated device. Its lines stay while the room is open. */
export function Terminal({ device, state, onState, lines, onLines }:
  { device: Device; state: State; onState: (next: State) => void; lines: string[]; onLines: (next: string[]) => void }) {
  const [line, setLine] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const { prompt } = devices[device]
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [lines])
  return (
    <form className="flex min-h-0 flex-col gap-2" onSubmit={(e) => {
      e.preventDefault()
      const result = run(device, line, state)
      onLines(line.trim().toLowerCase() === 'cls' ? [] : [...lines, `${prompt} ${line}`, ...result.out].slice(-200))
      onState(result.state)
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

/** The week's failed and remote sign-ins from the real records, which a rule is tried against. */
export async function weekOf(attemptId: string): Promise<Seen[]> {
  const read = async (query: string, kind: Seen['kind']) => {
    const seen: Seen[] = []
    for (let offset = 0, total = 1; offset < total; offset += 100) {
      const page = await (await fetch(`/api/investigations/${attemptId}/logs?${query}&offset=${offset}`)).json() as LogPage
      total = page.total
      seen.push(...page.events.map((e) => ({ kind, from: e.fields.find((f) => f.name === 'IpAddress')?.value ?? '', time: Date.parse(e.time) })))
    }
    return seen
  }
  return [...await read('eventId=4625', 'failed'), ...await read('eventId=4624&text=LogonType%3D10', 'remote')]
}

export function RuleEditor({ week, saved, onSave }: { week: Seen[]; saved?: Rule; onSave: (rule: Rule) => void }) {
  const [rule, setRule] = useState<Rule>(saved ?? { watch: 'failed', from: 'any', except: '', count: 3, minutes: 5 })
  const [tried, setTried] = useState<string[]>()
  const change = (next: Partial<Rule>) => { setRule({ ...rule, ...next }); setTried(undefined) }
  const field = 'flex items-center justify-between gap-3 text-sm font-semibold'
  return (
    <div className="flex flex-col gap-2">
      <label className={field}>Watch
        <select className="font-normal" value={rule.watch} onChange={(e) => change({ watch: e.target.value as Rule['watch'] })}>
          <option value="failed">failed sign-ins (4625)</option>
          <option value="remote">remote desktop sign-ins (4624, type 10)</option>
        </select>
      </label>
      <label className={field}>From
        <select className="font-normal" value={rule.from} onChange={(e) => change({ from: e.target.value as Rule['from'] })}>
          <option value="any">any address</option>
          <option value="outside">addresses outside the firm</option>
        </select>
      </label>
      <label className={field}>Except these addresses
        <input className="font-mono font-normal" value={rule.except} placeholder="none" onChange={(e) => change({ except: e.target.value })} />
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
        <Button size="sm" variant="secondary" disabled={!week.length} onClick={() => setTried(alerts(rule, week))}>{week.length ? 'Try on this week’s records' : 'Reading the records…'}</Button>
        <Button size="sm" onClick={() => onSave({ ...rule })}>Save rule</Button>
      </div>
      {tried && <p role="status" className="text-sm">{tried.length ? <>This week it would have alerted on <span className="font-mono">{tried.join(', ')}</span>.</> : 'This week it would have raised no alert.'}</p>}
      {saved && <p className="text-sm text-muted">A rule is saved. It is judged on what happens tonight.</p>}
    </div>
  )
}
