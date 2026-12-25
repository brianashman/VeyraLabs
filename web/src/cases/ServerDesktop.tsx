/**
 * The desktop of the clinic's server: the windows an administrator would open. It has nothing of its own. Every window
 * reads the site the room and the terminal read, and changes it through the same functions.
 */
import { useState, type ReactNode } from 'react'
import '../night/hud.css'
import '../screens/laptop.css'
import { Inbox, useUnread, type Message } from '../places/Inbox'
import { typeOf, type IconName } from '../screens/os/kit'
import { Appearance } from '../screens/os/Appearance'
import { ACCENTS, usePersonal } from '../screens/os/personal'
import Shell, { type App, type Found } from '../screens/os/Shell'
import { Account, field, Graded, PowerShell, push, Share, type Terminal } from '../pages/CaseMachine'
import { children, entry, isFolder, nameOf, parent, ROOT } from '../site/disk'
import { addressFault, addressOf, setAccount, setService, type Service, type Site } from '../site/model'
import { clinicTime, dnsOf, serviceAbout, serviceNames, setServerAddress, setServerDns, stockFault, type JobId } from './clinicSite'
import { Browser, HOME, PAGES } from './desktop/Browser'
import { Editor } from './desktop/Editor'
import { Events } from './desktop/Events'
import { Files, type Place } from './desktop/Files'
import { WALLS } from './desktop/walls'
import { Notices } from './desktop/Notices'
import { siteDrive } from './desktop/siteDrive'
import { TaskManager } from './desktop/TaskManager'
import { startNames } from './powershell'
import { games } from '../games/apps'

type Props = { site: Site; change: (next: Site) => void }

const places: Place[] = [
  ['This server (C:)', ROOT, 'services'],
  ['Desktop', 'C:\\Users\\practiceadmin\\Desktop', 'folder'],
  ['Documents', 'C:\\Users\\practiceadmin\\Documents', 'folder'],
  ['Shares', 'C:\\Shares', 'folder'],
]

const pick = 'cursor-pointer px-2 py-1 text-left hover:bg-[#d5e9e4] aria-pressed:bg-[#c8ddd9]'

/** Where Files is, the file in the editor and its unsaved typing. They stay when the player steps back. */
type Left = { at: string; file?: string; page: string; drafts: Map<string, string> }
const start = (): Left => ({ at: 'C:\\Shares', page: HOME, drafts: new Map() })
const kept = new Map<string, Left>()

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
          <label className="flex items-center gap-2"><input type="checkbox" checked={!!user.mustChange} onChange={(e) => change(setAccount(site, name, { mustChange: e.target.checked }))} /> User must change password at next logon</label>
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

function Network({ site, change }: Props) {
  const now = site.devices.server.address
  const saved = 'dhcp' in now ? { auto: true, ip: addressOf(site, 'server'), mask: '255.255.255.0', gateway: '192.168.10.1' } : { auto: false, ...now }
  const [draft, setDraft] = useState(saved)
  // A change typed in the terminal shows here too.
  const [seen, setSeen] = useState(now)
  if (seen !== now) { setSeen(now); setDraft(saved) }
  const fault = addressFault(site, 'server')
  const [dns, setDns] = useState(site.devices.server.dns)
  const [seenDns, setSeenDns] = useState(site.devices.server.dns)
  if (seenDns !== site.devices.server.dns) { setSeenDns(site.devices.server.dns); setDns(site.devices.server.dns) }
  return (
    <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); const next = setServerAddress(site, draft.auto ? { dhcp: true, reserve: 10 } : { ip: draft.ip.trim(), mask: draft.mask.trim(), gateway: draft.gateway.trim() })
      const name = dns?.trim() ?? ''
      change((name || undefined) === site.devices.server.dns ? next : setServerDns(next, name)) }}>
      <p>Adapter <b>Ethernet</b>, address now <span className="font-mono">{addressOf(site, 'server')}</span></p>
      {([[true, 'Get an address automatically (DHCP)'], [false, 'Use this address']] as const).map(([auto, label]) => (
        <label key={label} className="flex items-center gap-2"><input type="radio" name="address" checked={draft.auto === auto} onChange={() => setDraft({ ...draft, auto })} /> {label}</label>
      ))}
      {([['ip', 'IP address'], ['mask', 'Subnet mask'], ['gateway', 'Default gateway']] as const).map(([key, label]) => (
        <label key={key} className="flex items-center justify-between gap-2 pl-6">{label}
          <input value={draft[key]} disabled={draft.auto} autoComplete="off" spellCheck={false} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} className={`${field} disabled:opacity-60`} />
        </label>
      ))}
      <label className="flex items-center justify-between gap-2">DNS server
        <input value={dns ?? ''} placeholder={`${dnsOf(site)} (automatic)`} autoComplete="off" spellCheck={false} onChange={(e) => setDns(e.target.value)} className={field} />
      </label>
      <p className="text-right"><button type="submit" className={push}>Apply</button></p>
      {fault && <p role="alert" className="border border-[#c42b1c] bg-[#fdecea] px-2 py-1.5">The server is off the network: {fault}.</p>}
    </form>
  )
}

export function ServerDesktop({ job, brief, asks, tried, restart, terminal, show, close, change, typed, site, sound, covered, messages }: Props & {
  job: JobId; brief: string; asks: string[]; tried: boolean; restart: () => void; close: () => void
  terminal: Terminal; show: (next: Terminal) => void
  /** A change made by typing, noted as such in the report. */
  typed: (next: Site) => void
  /** The room's sound controls, for the taskbar. */
  sound?: ReactNode
  covered: (yes: boolean) => void
  /** The job's messages, the same ones the phone shows. */
  messages: Message[]
}) {
  const desk = `clinic.${job}`
  const [checked, setChecked] = useState(tried)
  const [left, setLeft] = useState(() => kept.get(desk) ?? start())
  const keep = (to: Left) => { kept.set(desk, to); setLeft(to) }
  const edit = (file: string) => keep({ ...left, file })

  /** Files and folders by name, wherever they are on the disk. */
  const search = (words: string, open: (id: string) => void): Found[] => {
    const all = (folder: string): string[] => children(site, 'server', folder).flatMap((path) => [path, ...(isFolder(entry(site, 'server', path)) ? all(path) : [])])
    const pages = PAGES.filter(([host, title]) => `${host} ${title}`.toLowerCase().includes(words))
      .map(([host, title]): Found => ({ id: host, label: `${title} · web page`, icon: 'web', run: () => { keep({ ...left, page: host }); open('browser') } }))
    const settings = [...WALLS.map((w) => `Wallpaper: ${w.name}`), ...ACCENTS.map(([, name]) => `Accent color: ${name}`), 'Dark windows']
      .filter((name) => name.toLowerCase().includes(words)).map((name): Found => ({ id: name, label: `${name} · Settings`, icon: 'settings', run: () => open('settings') }))
    return [...settings, ...pages, ...all(ROOT).filter((path) => nameOf(path).toLowerCase().includes(words)).map((path) => {
      const folder = isFolder(entry(site, 'server', path)), text = !folder && !/\.docx$/i.test(path)
      return { id: path, label: `${nameOf(path)} · ${parent(path)}`, icon: typeOf(path, folder)[1], run: () => {
        keep({ ...left, ...(text ? { file: path } : { at: folder ? path : parent(path) }) })
        open(text ? 'editor' : 'files')
      } }
    })]
  }

  const app = (id: string, title: string, icon: IconName, body: ReactNode, more?: Partial<App>): App => ({ id, title, icon, body, ...more })
  const share = site.shares.Projects
  const unread = useUnread(messages)
  const { personal, change: personalize, look, wallpaper } = usePersonal('veyralabs.desktop.windows', WALLS)
  const fault = addressFault(site, 'server')
  const drive = siteDrive(site, change, (path) => path.toLowerCase() === share.path?.toLowerCase() && <Share site={site} change={change} />)
  return (
    // The app's own pieces in these windows, such as the result of a check, take the desktop's colours (laptop.css).
    <div className="laptop contents"><Shell desk={desk} name="File server" note="Simulated computer" clock={clinicTime} close={close} first="ticket" search={search} sound={sound} covered={covered} look={look} wallpaper={wallpaper}
      network={{ fault, open: 'network' }}
      over={<Notices messages={messages} watched={[
        { id: 'network', title: 'Network', icon: 'network', app: 'network', wrong: fault && `The server is off the network: ${fault}.`, right: 'The server is back on the network.' },
        { id: 'stock', title: 'Clinic Stock', icon: 'services', app: 'services', wrong: fault ? undefined : stockFault(site), right: 'The stock list is answering.' },
      ]} />} apps={[
        app('ticket', 'Work ticket', 'ticket', (
          <>
            <p>{brief}</p>
            <ul className="list-disc pl-5">{asks.map((a) => <li key={a}>{a}</li>)}</ul>
            <p className="flex flex-wrap gap-2">
              <button type="button" className="os-btn os-primary" onClick={() => setChecked(true)}>Check my work</button>
              <button type="button" className="os-btn" onClick={() => { setChecked(false); keep(start()); restart() }}>Start the job again</button>
            </p>
            {checked && <Graded job={job} site={site} />}
          </>
        ), { size: [520, 420] }),
        app('messages', unread.all ? `Messages (${unread.all})` : 'Messages', 'mail', (
          <div className="os-mail flex min-h-0 grow flex-col gap-3 overflow-y-auto" data-lenis-prevent><Inbox messages={messages} /></div>
        ), { size: [440, 480] }),
        app('files', 'Files', 'files', (
          <Files drive={drive} places={places} at={left.at} go={(at) => keep({ ...left, at })} open={edit} />
        ), { size: [720, 440] }),
        app('editor', left.file ? nameOf(left.file) : 'Text editor', 'text', <Editor key={left.file} drive={drive} path={left.file} drafts={left.drafts} />, { offDesktop: true, size: [600, 420] }),
        app('browser', 'Browser', 'web', <Browser site={site} at={left.page} go={(page) => keep({ ...left, page })} />, { size: [700, 460] }),
        app('users', 'Users', 'users', <Users site={site} change={change} />),
        app('services', 'Services', 'services', <Services site={site} change={change} />),
        app('log', 'Event log', 'log', <Events site={site} />, { size: [760, 460] }),
        app('tasks', 'Task Manager', 'tasks', <TaskManager site={site} change={change} />, { size: [520, 340] }),
        app('network', 'Network', 'network', <Network site={site} change={change} />, { size: [460, 420] }),
        app('settings', 'Settings', 'settings', <Appearance walls={WALLS} personal={personal} change={personalize} />, { size: [540, 540] }),
        app('shell', 'PowerShell', 'shell', <PowerShell site={site} change={typed} terminal={terminal} show={show} />, { dark: true, wide: true, size: [760, 440] }),
        ...games(desk),
      ]} /></div>
  )
}
