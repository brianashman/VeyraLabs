// Small models a lesson can be tried on. Each works out its answer here from a few rules; nothing runs anywhere.
import { useState, type ReactNode } from 'react'
import type { LessonPart } from '../lib/lessons'
import { Button, cn } from './ui'

function Frame({ children, verdict }: { children: ReactNode; verdict: ReactNode }) {
  return (
    <div className="mt-4 border-y border-line py-4">
      <div className="space-y-3">{children}</div>
      <div className="note mt-4 [--note:var(--accent)]" role="status">{verdict}</div>
    </div>
  )
}

function Choice<T extends string>({ label, value, set, options }: { label: string; value: T; set: (value: T) => void; options: [T, string][] }) {
  return (
    <label className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 font-semibold">
      {label}
      <select className="w-64 max-w-full font-normal" value={value} onChange={(e) => set(e.target.value as T)}>
        {options.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
      </select>
    </label>
  )
}

function Tick({ label, on, set }: { label: ReactNode; on: boolean; set: (on: boolean) => void }) {
  return <label className="flex items-center gap-2"><input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />{label}</label>
}

const sets = ['Owner (maria)', 'Group (editors)', 'Everyone else']
const bits = [['r', 'Read'], ['w', 'Write'], ['x', 'Execute']] as const

function Permissions() {
  const [mode, setMode] = useState(0o640)
  const [kind, setKind] = useState<'file' | 'directory'>('file')
  const [who, setWho] = useState<'0' | '1' | '2'>('1')
  const set = Number(who)
  const has = (i: number, bit: number) => (mode & (4 >> bit) << (6 - 3 * i)) !== 0
  const [r, w, x] = [has(set, 0), has(set, 1), has(set, 2)]
  const text = (kind === 'file' ? '-' : 'd') + [0, 1, 2].map((i) => bits.map(([letter], b) => (has(i, b) ? letter : '-')).join('')).join('')
  const can: [string, boolean][] = kind === 'file'
    ? [['read its contents', r], ['change its contents', w], ['run it as a program', x]]
    : [['list the names in it', r], ['add, rename and delete entries', w && x], ['enter it and reach what is inside', x]]
  return (
    <Frame verdict={
      <>
        <p>Only the <b>{sets[set].toLowerCase()}</b> set counts for this person. They can:</p>
        <ul className="mt-1">
          {can.map(([what, yes]) => (
            <li key={what} className={yes ? 'text-good' : 'text-bad'}><b>{yes ? '✓ Yes' : '✗ No'}</b><span className="text-ink">, {what}</span></li>
          ))}
        </ul>
      </>
    }>
      <Choice label="It is a" value={kind} set={setKind} options={[['file', 'file'], ['directory', 'directory']]} />
      <Choice label="The person asking" value={who} set={setWho}
        options={[['0', 'maria, the owner'], ['1', 'sam, a member of editors'], ['2', 'guest, neither']]} />
      <table className="w-full max-w-md text-sm">
        <thead>
          <tr className="border-b border-ink"><th scope="col" className="py-1 text-left font-semibold">Set</th>{bits.map(([, name]) => <th key={name} scope="col" className="py-1 font-semibold">{name}</th>)}</tr>
        </thead>
        <tbody>
          {sets.map((name, i) => (
            <tr key={name} className={cn('border-b border-line', i === set && 'bg-sunk')}>
              <th scope="row" className="py-1.5 pr-2 text-left font-semibold">{name}</th>
              {bits.map(([letter, label], b) => (
                <td key={letter} className="text-center">
                  <input type="checkbox" aria-label={`${label} for ${name}`} checked={has(i, b)} onChange={() => setMode(mode ^ ((4 >> b) << (6 - 3 * i)))} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="font-mono text-sm">{text} maria editors &nbsp; <span className="text-muted">mode {mode.toString(8).padStart(3, '0')}</span></p>
    </Frame>
  )
}

function Service() {
  const [state, setState] = useState({ active: false, enabled: false, last: 'The service is installed and has never been started.' })
  const act = (change: Partial<typeof state>) => setState((s) => ({ ...s, ...change }))
  return (
    <Frame verdict={<p>{state.last}</p>}>
      <pre tabIndex={0} className="overflow-x-auto bg-sunk p-3 font-mono text-sm">
        {`$ systemctl is-active web.service\n${state.active ? 'active' : 'inactive'}\n$ systemctl is-enabled web.service\n${state.enabled ? 'enabled' : 'disabled'}`}
      </pre>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={() => act({ active: true, last: 'Started. It is running now; boot is unchanged.' })}>start</Button>
        <Button size="sm" variant="secondary" onClick={() => act({ active: false, last: 'Stopped. It will still start at the next boot if it is enabled.' })}>stop</Button>
        <Button size="sm" variant="secondary" onClick={() => act({ enabled: true, last: 'Enabled. Nothing started or stopped; this only concerns boot.' })}>enable</Button>
        <Button size="sm" variant="secondary" onClick={() => act({ enabled: false, last: 'Disabled. If it was running, it still is.' })}>disable</Button>
        <Button size="sm" onClick={() => setState((s) => ({ ...s, active: s.enabled, last: s.enabled ? 'Rebooted. It was enabled, so it is running again.' : 'Rebooted. It was not enabled, so it stayed down.' }))}>Reboot</Button>
      </div>
    </Frame>
  )
}

const real = '192.0.2.61'
const stale = '192.0.2.50'

function Resolver() {
  const [hosts, setHosts] = useState<'none' | typeof real | typeof stale>(stale)
  const [dns, setDns] = useState<'none' | typeof real>(real)
  const [order, setOrder] = useState<'files' | 'dns'>('files')
  const sources = order === 'files' ? [['/etc/hosts', hosts], ['DNS', dns]] : [['DNS', dns], ['/etc/hosts', hosts]]
  const found = sources.find(([, address]) => address !== 'none')
  return (
    <Frame verdict={found
      ? <p>The program gets <b>{found[1]}</b> from {found[0]}. {found[1] === real ? 'That is where the database is, so it connects.' : 'The database is not there, so the connection fails, and nothing says the name was at fault.'}</p>
      : <p>No source knows the name. The program reports that it could not resolve it.</p>}>
      <p className="text-sm text-muted">The database really is at {real}. A program asks for <code>db.example.internal</code>.</p>
      <Choice label="/etc/hosts says" value={hosts} set={setHosts} options={[[stale, `${stale} (the old server)`], [real, real], ['none', 'nothing about this name']]} />
      <Choice label="DNS says" value={dns} set={setDns} options={[[real, real], ['none', 'it has no record']]} />
      <Choice label="The hosts: line" value={order} set={setOrder} options={[['files', 'files dns (the usual)'], ['dns', 'dns files']]} />
    </Frame>
  )
}

function Ports() {
  const [listen, setListen] = useState<'127.0.0.1' | '0.0.0.0'>('127.0.0.1')
  const [port, setPort] = useState<'8080' | '80'>('8080')
  const [running, setRunning] = useState(true)
  const [allowed, setAllowed] = useState(false)
  const [from, setFrom] = useState<'here' | 'there'>('here')
  const [asked, setAsked] = useState<'8080' | '80'>('8080')
  const away = from === 'there'
  const address = away ? '10.0.0.5' : '127.0.0.1'
  const [result, why] =
    away && !allowed ? ['Times out', 'The firewall drops packets from other machines without answering.']
      : !running ? ['Connection refused', 'Nothing is listening, because the service is stopped.']
        : asked !== port ? ['Connection refused', `Nothing listens on ${asked}; the service is on ${port}.`]
          : away && listen === '127.0.0.1' ? ['Connection refused', 'The service listens on loopback only, which other machines cannot reach.']
            : ['200 OK', 'The request reached the service.']
  return (
    <Frame verdict={<p><b className={result === '200 OK' ? 'text-good' : 'text-bad'}>{result}.</b> {why}</p>}>
      <p className="label">The server, at 10.0.0.5</p>
      <Choice label="The service listens on" value={listen} set={setListen} options={[['127.0.0.1', '127.0.0.1 (this machine only)'], ['0.0.0.0', '0.0.0.0 (every IPv4 address)']]} />
      <Choice label="Its port" value={port} set={setPort} options={[['8080', '8080'], ['80', '80']]} />
      <Tick label="The service is running" on={running} set={setRunning} />
      <Tick label="The firewall allows the port from other machines" on={allowed} set={setAllowed} />
      <p className="label pt-2">The request</p>
      <Choice label="Sent from" value={from} set={setFrom} options={[['here', 'the server itself'], ['there', 'another machine']]} />
      <Choice label="To port" value={asked} set={setAsked} options={[['8080', '8080'], ['80', '80']]} />
      <pre tabIndex={0} className="overflow-x-auto bg-sunk p-3 font-mono text-sm">{`$ curl -i http://${address}:${asked}/`}</pre>
    </Frame>
  )
}

const demos = { permissions: Permissions, service: Service, resolver: Resolver, ports: Ports }

export default function Demo({ name }: { name: NonNullable<LessonPart['demo']> }) {
  const Model = demos[name]
  return Model ? <Model /> : null
}
