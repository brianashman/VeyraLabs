/**
 * The desktop of the clinic's server: the windows an administrator would open. It has nothing of its own. Every window
 * reads the site the room and the terminal read, and changes it through the same functions.
 */
import { useState, type ReactNode } from 'react'
import { LogView } from '../screens/LogView'
import { Desktop, type Program } from '../screens/Desktop'
import { Account, field, Graded, PowerShell, push, Share, type Terminal } from '../pages/CaseMachine'
import { addressFault, addressOf, setAccount, setService, type Service, type Site } from '../site/model'
import { serviceAbout, serviceNames, setServerAddress, type JobId } from './clinicSite'
import { FOLDER, securityLog, startNames, systemLog } from './powershell'

type Props = { site: Site; change: (next: Site) => void }

/** Line drawings of our own, so the desktop borrows nobody's. */
const icon = (path: string) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={path} /></svg>
)
const icons = {
  ticket: icon('M6 3h9l3 3v15H6zM14 3v4h4M9 11h6M9 14h6M9 17h3'),
  files: icon('M3 7h6l2 2h10v10H3zM3 7V5h6l2 2'),
  users: icon('M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M16 5a3 3 0 0 1 0 6M17 14c2.400.5 4 2.700 4 6'),
  services: icon('M4 5h16v5H4zM4 14h16v5H4zM7 7.500h.01M7 16.500h.01M11 7.500h6M11 16.500h6'),
  log: icon('M4 4h16v16H4zM4 9h16M9 9v11M12 13h5M12 16h5'),
  network: icon('M9 4h6v5H9zM3 15h6v5H3zM15 15h6v5h-6zM12 9v3M6 15v-3h12v3'),
  shell: icon('M3 5h18v14H3zM7 10l3 2.500L7 15M12 15h5'),
}

const pick = 'cursor-pointer px-2 py-1 text-left hover:bg-[#dfeae8] aria-pressed:bg-[#c8ddd9]'

function Files({ site, change }: Props) {
  const [path, setPath] = useState('C:\\Shares')
  const [permissions, setPermissions] = useState(false)
  const inside: Record<string, string[]> = { 'C:\\': ['Shares'], 'C:\\Shares': ['Projects'], [FOLDER]: ['referral.docx'] }
  const served = site.devices.server.services?.LanmanServer.state === 'running'
  const up = path === FOLDER ? 'C:\\Shares' : 'C:\\'
  return (
    <>
      <p className="flex items-center gap-2">
        <button type="button" className={push} disabled={path === 'C:\\'} onClick={() => { setPath(up); setPermissions(false) }}>Up</button>
        <span className="font-mono text-sm">{path}</span>
      </p>
      <ul aria-label={`Inside ${path}`} className="flex flex-col border border-[#8a8a8a] bg-white">
        {inside[path].map((name) => {
          const folder = !name.includes('.')
          return (
            <li key={name} className="flex items-center justify-between gap-2 px-2 py-1">
              {folder
                ? <button type="button" className="link cursor-pointer !text-[#111]" onClick={() => { setPath(path === 'C:\\' ? `C:\\${name}` : `${path}\\${name}`); setPermissions(false) }}>{name}\</button>
                : <span>{name}</span>}
              <span className="text-sm text-[#555]">{folder ? (name === 'Projects' ? (served ? 'Folder, shared' : 'Folder, share not served') : 'Folder') : 'Document'}</span>
            </li>
          )
        })}
      </ul>
      {path === FOLDER && <p><button type="button" className={push} aria-expanded={permissions} onClick={() => setPermissions(!permissions)}>Permissions…</button></p>}
      {permissions && <Share site={site} change={change} />}
    </>
  )
}

function Users({ site, change }: Props) {
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [said, setSaid] = useState('')
  const user = site.accounts[name]
  return (
    <>
      <ul aria-label="Accounts" className="flex flex-col border border-[#8a8a8a] bg-white">
        {Object.values(site.accounts).map((a) => (
          <li key={a.name} className="flex">
            <button type="button" className={`${pick} flex flex-1 justify-between gap-2`} aria-pressed={a.name === name} onClick={() => { setName(a.name); setPassword(''); setSaid('') }}>
              <span>{a.name}</span><span className="text-sm text-[#555]">{a.enabled ? '' : 'Disabled'}</span>
            </button>
          </li>
        ))}
      </ul>
      {!user && <p className="text-sm">Choose an account to see its settings.</p>}
      {user && (
        <>
          <Account site={site} change={change} name={name} />
          <label className="flex items-center gap-2"><input type="checkbox" checked={!!user.mustChange} onChange={(e) => change(setAccount(site, name, { mustChange: e.target.checked }))} /> Must change password at next logon</label>
          <form className="flex flex-wrap items-center justify-end gap-2" onSubmit={(e) => { e.preventDefault(); change(setAccount(site, name, { password })); setPassword(''); setSaid('The new password is set.') }}>
            <label className="flex items-center gap-2">New password <input type="password" autoComplete="off" value={password} onChange={(e) => { setPassword(e.target.value); setSaid('') }} className={field} /></label>
            <button type="submit" className={push} disabled={!password}>Set</button>
          </form>
          <p role="status" className="text-sm">{said}</p>
        </>
      )}
    </>
  )
}

function Services({ site, change }: Props) {
  const all = site.devices.server.services ?? {}
  const [chosen, setChosen] = useState(Object.keys(all)[0])
  const service = all[chosen]
  const set = (to: Partial<Service>) => change(setService(site, 'server', chosen, to))
  return (
    <>
      <table aria-label="Services" className="w-full border border-[#8a8a8a] bg-white text-left">
        <thead><tr className="border-b border-[#ccc]">{['Name', 'Status', 'Startup type'].map((h) => <th key={h} className="px-2 py-1 font-semibold">{h}</th>)}</tr></thead>
        <tbody>
          {Object.entries(all).map(([key, s]) => (
            <tr key={key} className={key === chosen ? 'bg-[#c8ddd9]' : undefined}>
              <td><button type="button" className={pick} aria-pressed={key === chosen} onClick={() => setChosen(key)}>{serviceNames[key]}</button></td>
              <td className="px-2">{s.state === 'running' ? 'Running' : 'Stopped'}</td>
              <td className="px-2">{startNames[s.start]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-sm">{serviceAbout[chosen]} <span className="text-[#555]">Service name: {chosen}</span></p>
      <p className="flex flex-wrap items-center gap-2">
        <button type="button" className={push} disabled={service.state === 'running' || service.start === 'disabled'} onClick={() => set({ state: 'running' })}>Start</button>
        <button type="button" className={push} disabled={service.state !== 'running'} onClick={() => set({ state: 'stopped' })}>Stop</button>
        <label className="ml-auto flex items-center gap-2">Startup type
          <select value={service.start} onChange={(e) => set({ start: e.target.value as Service['start'] })} className={field}>
            {Object.entries(startNames).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select>
        </label>
      </p>
      {service.start === 'disabled' && service.state !== 'running' && <p className="text-sm">A disabled service cannot be started. Change its startup type first.</p>}
    </>
  )
}

function Events({ site }: { site: Site }) {
  const rows = site.events.flatMap((e) => [
    ...securityLog([e]).map(([id, message]) => ['Security', String(id), message]),
    ...systemLog([e]).map(([id, message]) => ['System', String(id), message]),
  ])
  return <LogView columns={[{ name: 'Log', filter: true }, { name: 'ID', filter: true }, { name: 'Message' }]} rows={rows} />
}

function Network({ site, change }: Props) {
  const now = site.devices.server.address
  const saved = 'dhcp' in now ? { auto: true, ip: addressOf(site, 'server'), mask: '255.255.255.0', gateway: '192.168.10.1' } : { auto: false, ...now }
  const [draft, setDraft] = useState(saved)
  // A change typed in the terminal shows here too.
  const [seen, setSeen] = useState(now)
  if (seen !== now) { setSeen(now); setDraft(saved) }
  const fault = addressFault(site, 'server')
  return (
    <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); change(setServerAddress(site, draft.auto ? { dhcp: true, reserve: 10 } : { ip: draft.ip.trim(), mask: draft.mask.trim(), gateway: draft.gateway.trim() })) }}>
      <p>Adapter <b>Ethernet</b>, address now <span className="font-mono">{addressOf(site, 'server')}</span></p>
      {([[true, 'Get an address automatically (DHCP)'], [false, 'Use this address']] as const).map(([auto, label]) => (
        <label key={label} className="flex items-center gap-2"><input type="radio" name="address" checked={draft.auto === auto} onChange={() => setDraft({ ...draft, auto })} /> {label}</label>
      ))}
      {([['ip', 'IP address'], ['mask', 'Subnet mask'], ['gateway', 'Default gateway']] as const).map(([key, label]) => (
        <label key={key} className="flex items-center justify-between gap-2 pl-6">{label}
          <input value={draft[key]} disabled={draft.auto} autoComplete="off" spellCheck={false} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} className={`${field} disabled:opacity-60`} />
        </label>
      ))}
      <p className="text-right"><button type="submit" className={push}>Apply</button></p>
      {fault && <p role="alert" className="border border-[#c42b1c] bg-[#fdecea] px-2 py-1.5">The server is off the network: {fault}.</p>}
    </form>
  )
}

export function ServerDesktop({ job, brief, asks, tried, restart, terminal, show, close, change, typed, site }: Props & {
  job: JobId; brief: string; asks: string[]; tried: boolean; restart: () => void; close: () => void
  terminal: Terminal; show: (next: Terminal) => void
  /** A change made by typing, noted as such in the report. */
  typed: (next: Site) => void
}) {
  const [checked, setChecked] = useState(tried)
  const app = (id: keyof typeof icons, title: string, body: ReactNode, more?: Partial<Program>): Program =>
    ({ id, title, body, icon: icons[id], closed: true, ...more })
  return (
    <Desktop os={`clinic.${job}`} name="File server" note="Simulated computer" close={close} programs={[
      app('ticket', 'Work ticket', (
        <>
          <p>{brief}</p>
          <ul className="list-disc pl-5">{asks.map((a) => <li key={a}>{a}</li>)}</ul>
          <p className="flex flex-wrap gap-2">
            <button type="button" className={push} onClick={() => setChecked(true)}>Check my work</button>
            <button type="button" className={push} onClick={() => { setChecked(false); restart() }}>Start the job again</button>
          </p>
          {checked && <Graded job={job} site={site} />}
        </>
      ), { closed: false, dark: true }),
      app('files', 'Files', <Files site={site} change={change} />),
      app('users', 'Users', <Users site={site} change={change} />),
      app('services', 'Services', <Services site={site} change={change} />),
      app('log', 'Event log', <Events site={site} />, { wide: true }),
      app('network', 'Network', <Network site={site} change={change} />),
      app('shell', 'PowerShell', <PowerShell site={site} change={typed} terminal={terminal} show={show} />, { dark: true, wide: true }),
    ]} />
  )
}
