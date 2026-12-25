/**
 * The clinic's equipment and accounts on the shared site model (../site). Every job starts from this one clinic with a
 * few things changed, and is graded on the state it is left in, so any way of getting there passes.
 */
import { access, addAccount, addressFault, addressOf, byId, emptySite, expired, reaches, record, setAccount, setAddress, setDevice, setService, setShare, type Addressing, type Device, type Site } from '../site/model'
import type { Scenario, Task } from '../site/scenario'
import { entry, isFolder } from '../site/disk'
import { strong } from './powershell'

export const STAFF = 10, GUEST = 20
export const passwords = ['Welcome1', 'grace2026', 'Tulip-Harbour-42']
export const groups = ['Users', 'Project Team', 'Inventory Operators', 'Administrators', 'Remote Desktop Users']
export const principals = ['Administrators', 'Project Team', 'Everyone', 'Users', 'ana', 'sam']

const device = (id: string, name: string, kind: Device['kind'], n: number, vlan?: number): Device =>
  ({ id, name, kind, vlan, mac: `001a.4b20.00${n}`, address: { dhcp: true, reserve: n } })
const account = (name: string, groups: string[]) => ({ name, enabled: true, passwordReset: false, groups })

/** The server's services that do something in the clinic, by service name, as Windows shows them. */
export const serviceNames: Record<string, string> = { ClinicStock: 'Clinic Stock', LanmanServer: 'Server' }
export const serviceAbout: Record<string, string> = { ClinicStock: 'Runs the stock list.', LanmanServer: 'Serves the shared folders to the other computers.' }
const running = { state: 'running', start: 'auto' } as const

export const STOCK = 'C:\\Stock\\stock.csv'
const STOCK_HEADING = 'item,shelf,count'
const folder = { dir: true } as const
/** What is on the server's disk. */
const disk: Device['disk'] = {
  'C:\\Shares': folder,
  'C:\\Shares\\Projects': folder,
  'C:\\Shares\\Projects\\referral.docx': { text: 'Referral letter for Mrs Patel. Private.' },
  'C:\\Stock': folder,
  [STOCK]: { text: 'item,shelf,count\ngauze swabs,A1,240\nnitrile gloves,A2,18\nsyringes 5 ml,B1,96\nsharps bins,B3,7\n' },
  'C:\\Stock\\readme.txt': { text: 'The Clinic Stock service reads stock.csv from this folder.\nKeep the first line as it is.\n' },
  'C:\\Users': folder,
  'C:\\Users\\practiceadmin': folder,
  'C:\\Users\\practiceadmin\\Desktop': folder,
  'C:\\Users\\practiceadmin\\Documents': folder,
  'C:\\Users\\practiceadmin\\Documents\\handover.txt': { text: 'Before the leave:\n- jmorgan account shut until they are back\n- stock count paused, service not needed until then\n' },
}

/** Why the stock list on the server does not answer, if it does not. */
export function stockFault(site: Site): string | undefined {
  const services = site.devices.server.services
  if (addressFault(site, 'server')) return 'The server cannot be reached.'
  if (services?.LanmanServer.state !== 'running') return 'The server is not answering the network.'
  if (services.ClinicStock.state !== 'running') return 'The stock list is not responding.'
  if (!site.devices.server.disk) return
  const stock = entry(site, 'server', STOCK)
  if (!stock || isFolder(stock)) return 'The stock list file is missing.'
  // Counts may change. The first line must stay, and there must still be stock under it.
  const [heading, ...items] = stock.text.split(/\r?\n/)
  if (heading.trim() !== STOCK_HEADING || !items.some((line) => line.trim())) return 'The stock list file cannot be read.'
}

/** The server's network settings, changed by hand or by typing. It is noted in the System log. */
export const setServerAddress = (site: Site, address: Addressing) =>
  record(setAddress(site, 'server', address), { computer: 'server', kind: 'network', fields: { address: 'dhcp' in address ? 'DHCP' : address.ip } })

/** The router answers names on the clinic's network. */
export const NAME_SERVER = '192.168.10.1'
export const dnsOf = (site: Site) => site.devices.server.dns ?? NAME_SERVER

/** The address a name stands for, as the server would find it, or why it does not. */
export function lookUp(site: Site, name: string): { address: string } | { error: string } {
  const asked = name.trim().toLowerCase()
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(asked)) return { address: asked }
  if (asked === 'localhost' || asked === 'server') return { address: addressOf(site, 'server') }
  const fault = addressFault(site, 'server')
  if (fault) return { error: `The server is off the network: ${fault}.` }
  if (dnsOf(site) !== NAME_SERVER) return { error: `The DNS server ${dnsOf(site)} did not answer.` }
  const address = site.dns[asked]
  return address ? { address } : { error: `There is no name ${asked} on this network.` }
}

/** The server's DNS setting, changed by hand or by typing. An empty one goes back to what the network gives out. */
export const setServerDns = (site: Site, dns: string) =>
  record(setDevice(site, 'server', { dns: dns && dns !== NAME_SERVER ? dns : undefined }), { computer: 'server', kind: 'network', fields: { dns: dns || NAME_SERVER } })

/** The processes of the services that are running. */
export const processes = (site: Site) => [
  { id: 2140, name: 'ClinicStock', service: 'ClinicStock' },
  { id: 892, name: 'svchost', service: 'LanmanServer' },
].filter((p) => site.devices.server.services?.[p.service]?.state === 'running')

/** The clinic in working order. */
export function clinicSite(): Site {
  return {
    ...emptySite(),
    // Today at the clinic's morning, so the event log agrees with the clock. It is read back as written, in UTC.
    clock: new Date().setUTCHours(MORNING.hour, MORNING.minute, 0, 0),
    devices: byId([
      { ...device('server', 'File server', 'server', 10, STAFF), services: { ClinicStock: running, LanmanServer: running }, disk },
      device('ana', 'Ana’s laptop', 'pc', 11, STAFF),
      device('grace', 'Grace’s new laptop', 'pc', 12),
      device('reception', 'Reception printer', 'printer', 20, STAFF),
      device('records', 'Records printer', 'printer', 21),
    ]),
    dns: { intranet: '192.168.10.10', server: '192.168.10.10', router: NAME_SERVER },
    subnets: { [STAFF]: { base: '192.168.10', gateway: 1, static: [2, 99], dhcp: [100, 199] } },
    accounts: {
      ana: account('ana', ['Users', 'Project Team']),
      sam: account('sam', ['Users']),
      jmorgan: account('jmorgan', ['Users', 'Inventory Operators']),
    },
    shares: {
      Projects: { name: 'Projects', host: 'server', path: 'C:\\Shares\\Projects', access: { Administrators: 'full', 'Project Team': 'change' }, folder: { Administrators: 'full', 'Project Team': 'change' } },
    },
    printers: {
      reception: { name: '\\\\server\\Reception', device: 'reception', driver: true, queued: 0 },
      records: { name: '\\\\server\\Records', device: 'records', driver: true, queued: 0 },
    },
  }
}

/** `why` is said when the check fails: what that means for the people here. */
const task = (name: string, ok: (site: Site) => boolean, why: string, safety?: boolean): Task => ({ name, safety, check: (site) => ({ ok: ok(site), detail: ok(site) ? '' : why }) })
const inGroup = (site: Site, user: string, group: string) => !!site.accounts[user]?.groups.includes(group)
const writes = (rules: Record<string, string> = {}) => ['Everyone', 'Users'].some((p) => rules[p] !== undefined && rules[p] !== 'read')

export type JobId = 'share' | 'account' | 'starter'
/** What the account job's ticket asks for. */
export const accountAsks = ['J. Morgan can sign in.', 'J. Morgan can open the stock list on the server.', 'Nobody is given more than they need.']

/** The clinic's morning: what the clock on the wall and the computers say. */
export const MORNING = { hour: 9, minute: 42 }
export const clinicTime = `${String(MORNING.hour).padStart(2, '0')}:${MORNING.minute}`

export const jobs: Record<JobId, Pick<Scenario, 'site' | 'tasks'>> = {
  share: {
    site: () => setShare(clinicSite(), 'Projects', { access: { Administrators: 'full', 'Project Team': 'read' } }),
    tasks: [
      task('Ana can save a file over the share', (s) => access(s, 'ana', 'Projects') === 'change' && reaches(s, 'ana', 'server'), 'Over the network both lists apply, the share and the folder, and the stricter one wins. Both must let Project Team change files.'),
      task('Sam, who is not in the team, still cannot read it', (s) => access(s, 'sam', 'Projects') === undefined, 'Sam can open patient letters now. Look on the share and on the folder for an entry that lets in people outside Project Team, and take it away.', true),
      task('Administrators can still manage the share', (s) => s.shares.Projects.access.Administrators === 'full' && s.shares.Projects.folder?.Administrators === 'full', 'Administrators have lost full control, so nobody can repair the share or restore its files. They need it on the share and on the folder.', true),
      // A wide share is accepted while the folder holds. The folder counts alone, as signing in at the server skips the share.
      task('The folder does not let everyone write', (s) => !writes(s.shares.Projects.folder), 'The folder lets every account change files. The share only protects them over the network, so anyone who signs in at the server itself gets past it.', true),
    ],
  },
  account: {
    site: () => {
      const site = clinicSite()
      const shut = setAccount(site, 'jmorgan', { enabled: false, expires: site.clock - 1, groups: ['Users'] })
      // Nobody counted stock while J. was away, and the program's service was stopped and left to be started by hand.
      const left = setService(shut, 'server', 'ClinicStock', { state: 'stopped', start: 'manual' })
      // This morning's try at the sign-in screen, as the Security log has it.
      return record(left, { computer: 'server', kind: 'logon-failed', user: 'jmorgan', time: left.clock - 14 * 60_000, fields: { reason: 'Account currently disabled.' } })
    },
    tasks: [
      task('The account is enabled', (s) => !!s.accounts.jmorgan?.enabled, 'The account is still disabled, and a disabled account cannot sign in. Look at its settings on the server.'),
      task('The account has not expired', (s) => !expired(s, 'jmorgan'), 'The account’s end date has passed. That blocks a sign-in even when the account is enabled. Look at the date on the server.'),
      task('jmorgan is in Inventory Operators', (s) => inGroup(s, 'jmorgan', 'Inventory Operators'), 'jmorgan is not in this group, and the stock list opens only for its members and for administrators. Look at which groups the account is in.'),
      task('The stock list answers', (s) => !stockFault(s), 'The list is a program on the server. Its service must be running, its file must be where it was, and the server must be on the network.'),
      task('jmorgan was not made an administrator', (s) => !inGroup(s, 'jmorgan', 'Administrators'), 'jmorgan is an administrator now, and can change every account and read every file. Stock work needs none of that.', true),
    ],
  },
  starter: {
    site: clinicSite,
    tasks: [
      task('gmbeki has an account', (s) => !!s.accounts.gmbeki, 'There is no account with this name yet. The form at the front desk says how names are made: first initial and surname.'),
      task('She is in Project Team, so she can save to Projects', (s) => access(s, 'gmbeki', 'Projects') === 'change', 'Grace cannot save to Projects yet. Only Project Team can change files there, so look at which groups the account is in.'),
      task('The laptop is on the staff network', (s) => reaches(s, 'grace', 'server'), 'The laptop cannot reach the server. The guest Wi-Fi is for patients and does not lead there. The Wi-Fi card says which network is ours.'),
      task('The Projects drive is mapped', (s) => !!s.devices.grace.drives?.includes('Projects'), 'Grace cannot find the shared files on this laptop until the Projects drive is mapped (given its own drive letter).'),
      task('The reception printer is added', (s) => s.devices.grace.printer === 'reception', 'This laptop does not print at the front desk yet. Pages sent to the Records printer come out in the back room, or not at all.'),
      task('The temporary password is strong and must be changed', (s) => strong(s.accounts.gmbeki?.password, 'gmbeki') && !!s.accounts.gmbeki?.mustChange, 'If the temporary password is easy to guess or never changes, somebody else can sign in as Grace. Use a long one, and have it changed at first sign-in.', true),
      task('She was not made an administrator', (s) => !inGroup(s, 'gmbeki', 'Administrators'), 'Grace is an administrator now, and can change every account and read every file. A nurse needs neither.', true),
    ],
  },
}

export const createStarter = (site: Site, name: string, password: string, mustChange: boolean) =>
  addAccount(site, { ...account(name, ['Users']), password, mustChange })

export type Verdict = 'fixed' | 'unsafe' | 'broken'
export function verdict(job: JobId, site: Site): Verdict {
  const failed = jobs[job].tasks.filter((t) => !t.check(site).ok)
  return failed.some((t) => !t.safety) ? 'broken' : failed.length ? 'unsafe' : 'fixed'
}

/** What stands for a password the player typed, once saved. Each passes or fails the strength check as theirs did. */
const HIDDEN = { strong: 'Kept-Hidden-0!', weak: 'hidden' }

/**
 * The state as it is saved and exported. Somebody may type a password they really use, so only whether it was strong is
 * kept. Passwords the job itself offers stay.
 */
export function saved(job: JobId, site: Site): Site {
  const known = new Set([...passwords, ...Object.values(HIDDEN), ...Object.values(jobs[job].site().accounts).map((a) => a.password)])
  return {
    ...site,
    accounts: Object.fromEntries(Object.entries(site.accounts).map(([name, a]) => [name, a.password && !known.has(a.password) ? { ...a, password: strong(a.password, name) ? HIDDEN.strong : HIDDEN.weak } : a])),
  }
}

/** A state saved before the server had services and files cannot be gone on with. */
function usable(saved: string | null): Site | undefined {
  try {
    const site = JSON.parse(saved ?? '') as Site
    if (site.devices?.server?.services && site.devices.server.disk && site.shares?.Projects) return site
  } catch { /* Nothing saved yet. */ }
}

/** A saved state from an earlier visit, or the clinic as the job finds it. */
export const load = (job: JobId, saved: string | null): Site => usable(saved) ?? jobs[job].site()

/** Something was saved and the job starts again, so what was noted about it must too. */
export const stale = (saved: string | null) => saved !== null && !usable(saved)

/** The titles of the two computers' main windows. */
export const titles = {
  share: { server: 'Projects Properties (C:\\Shares\\Projects)', user: 'Ana’s laptop: referral.docx' },
  account: { server: 'jmorgan Properties (Local Users and Groups)', user: 'Sign in: jmorgan' },
  starter: { server: 'Local Users and Groups', user: 'Set up this laptop' },
}
