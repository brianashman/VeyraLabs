/**
 * One site's infrastructure, simulated: computers and other devices, an optional switch with cables and VLANs,
 * addresses, DHCP, DNS, a firewall, accounts, shares, printers, detection rules and an event log. A place draws it, a
 * scenario sets how it starts and checks how it was left. Everything is plain data (it goes into local storage as it
 * is) and every change returns a new site. See docs/site-model.md.
 */

import type { Premises } from './physical'

export type Static = { ip: string; mask: string; gateway: string }
/** Addressed by hand, or by DHCP, which always gives the same host number when one is reserved. */
export type Addressing = Static | { dhcp: true; reserve?: number }
export type Service = { state: 'running' | 'stopped' | 'deleted'; start: 'auto' | 'manual' | 'disabled' }
export type Session = { id: number; user: string; source?: string; port?: number }
export type Device = {
  id: string
  name: string
  kind: 'server' | 'pc' | 'printer' | 'ap' | 'camera' | 'router' | 'firewall'
  mac: string
  address: Addressing
  /** The network it is on when the site has no switch cable for it. */
  vlan?: number
  /** Where its wall socket comes out on the patch panel, and the colour of its lead. */
  panel?: number
  lead?: 'blue' | 'yellow' | 'red'
  services?: Record<string, Service>
  processes?: string[]
  files?: string[]
  sessions?: Session[]
  /** What a user's computer has been given: mapped shares and the printer it prints to. */
  drives?: string[]
  printer?: string
  /** Cut off from every network, to stop what is on it. */
  isolated?: boolean
  /** Cut off by a command, which its cable going back in does not undo. */
  held?: boolean
  /** Its folders and files, by full path. See disk.ts. */
  disk?: Record<string, { dir: true } | { text: string }>
  /** The server asked for names, set by hand. Without it the machine asks the one the network gives out. */
  dns?: string
  /** When its security log was last copied somewhere safe. */
  logsSaved?: number
  /** Scheduled tasks. */
  tasks?: string[]
}

export type Port = { vlan: number; mode: 'access' | 'trunk'; up: boolean; secure: boolean; name?: string }
/** `stp` is spanning tree, which shuts off one side of a loop. */
export type Config = { vlans: Record<number, string>; ports: Port[]; stp?: boolean }
export type Switch = {
  name: string
  running: Config
  startup: Config
  /** What port security has learnt on each port, and whether it has shut the port for seeing someone else. */
  learnt: Record<number, string>
  tripped: number[]
}
/** A /24. `base` is its first three numbers; the ranges and gateway are last numbers. */
export type Subnet = { base: string; gateway: number; static: [number, number]; dhcp: [number, number] }

export type Account = { name: string; enabled: boolean; passwordReset: boolean; groups: string[]; expires?: number; password?: string; mustChange?: boolean; locked?: boolean }
export type Right = 'read' | 'change' | 'full'
/** `access` is what the share allows over the network and `folder` what the files on disk allow. The stricter wins. */
export type Share = { name: string; host: string; /** The folder on the host's disk, where the disk is simulated. */ path?: string; access: Record<string, Right>; folder?: Record<string, Right> }
export type Printer = { name: string; device: string; driver: boolean; queued: number }

export type Forward = { port: number; device: string; from: 'any' | 'off' | string[] }
export type Firewall = {
  forwards: Forward[]
  blocked: string[]
  /** Traffic allowed from one VLAN to another through the router. Nothing is, unless listed. */
  between: { from: number; to: number; port?: number }[]
}

/** A battery backup feeding one server and the switch. See power.ts. */
export type Power = {
  ups: 'on' | 'off'
  battery: 'worn' | 'new' | 'out'
  door: boolean
  spare: 'shelf' | 'hand' | 'used'
  /** Where the pulled battery has got to. */
  old?: 'hand' | 'tray'
  server: 'up' | 'off'
  /** Whether the server has ever been shut down properly. */
  shutDown: boolean
  switchOn: boolean
  /** What has had its power taken away while running. */
  lost: ('switch' | 'server')[]
}

export type SiteEvent = { time: number; computer: string; kind: string; source?: string; user?: string; fields?: Record<string, string> }
export type DetectionRule = { id: string; signal: string; from: 'any' | 'outside'; except: string[]; count: number; minutes: number }

export type Drive = 'friday' | 'sunday'
export type Gear = {
  /** Whether the server's network lead is in. */
  lead: 'in' | 'out'
  /** The blank disk used to take a copy of the server. */
  imager: 'shelf' | 'hand' | 'server' | 'copied' | 'full' | 'locker'
  drives: Record<Drive, 'shelf' | 'hand' | 'server'>
  /** Backups with the program already in them, and those that have been looked through. */
  infected: Drive[]
  tested: Drive[]
  /** What the server was last rebuilt from. */
  restored?: Drive
}

export type Site = {
  devices: Record<string, Device>
  switch?: Switch
  /** The ports the two ends of a spare lead are in, if anybody has plugged one in. */
  spare?: number[]
  /** Which switch port each device's lead is in; 0 while it is out. */
  cables: Record<string, number>
  subnets: Record<number, Subnet>
  dns: Record<string, string>
  firewall: Firewall
  accounts: Record<string, Account>
  shares: Record<string, Share>
  printers: Record<string, Printer>
  rules: DetectionRule[]
  /** How many wrong passwords lock an account, where the domain does that. */
  lockout?: number
  /** Doors, badges and cameras, where the place has them. See physical.ts. */
  premises?: Premises
  /** Where the place's power can fail or be switched. */
  power?: Power
  /** Things that can be carried about during an incident, and what has been done with them. */
  gear?: Gear
  events: SiteEvent[]
  /** The site's time, in milliseconds. Events are stamped with it. */
  clock: number
}

export const emptySite = (): Site => ({
  devices: {}, cables: {}, subnets: {}, dns: {}, firewall: { forwards: [], blocked: [], between: [] },
  accounts: {}, shares: {}, printers: {}, rules: [], events: [], clock: 0,
})

export const byId = <T extends { id: string }>(list: T[]) => Object.fromEntries(list.map((x) => [x.id, x]))

// Events.

export function record(site: Site, event: Omit<SiteEvent, 'time'> & { time?: number }): Site {
  const time = event.time ?? site.clock
  return { ...site, clock: Math.max(site.clock, time), events: [...site.events, { ...event, time }].slice(-2000) }
}

// The switch and its cables.

export const inPort = (site: Site, n: number) => Object.values(site.devices).find((d) => site.cables[d.id] === n)
export const portUp = (site: Site, n: number) => !!site.switch?.running.ports[n - 1]?.up && !site.switch.tripped.includes(n)

/** Port security catches up with whatever is now plugged in. The functions below that change the switch call it. */
export function settle(site: Site): Site {
  const sw = site.switch
  if (!sw) return site
  const learnt = { ...sw.learnt }, tripped = new Set(sw.tripped), shut: [number, string][] = []
  sw.running.ports.forEach((p, i) => {
    const n = i + 1
    if (!p.up) tripped.delete(n)
    if (!p.secure) { delete learnt[n]; tripped.delete(n); return }
    const there = inPort(site, n)
    if (!p.up || !there) return
    learnt[n] ??= there.mac
    if (learnt[n] !== there.mac && !tripped.has(n)) { tripped.add(n); shut.push([n, there.mac]) }
  })
  let next: Site = { ...site, switch: { ...sw, learnt, tripped: [...tripped] } }
  for (const [n, mac] of shut) next = record(next, { computer: sw.name, kind: 'port-security', fields: { port: String(n), mac } })
  return next
}

/** Moves a device's lead to a port, or takes it out with 0. */
export const cable = (site: Site, id: string, port: number) =>
  settle(record({ ...site, cables: { ...site.cables, [id]: port } }, { computer: site.switch?.name ?? id, kind: 'cable', fields: { device: id, port: String(port) } }))

export const configure = (site: Site, running: Config) => site.switch ? settle({ ...site, switch: { ...site.switch, running } }) : site

export const unsaved = (site: Site) => !!site.switch && JSON.stringify(site.switch.running) !== JSON.stringify(site.switch.startup)

export const save = (site: Site) => site.switch
  ? record({ ...site, switch: { ...site.switch, startup: structuredClone(site.switch.running) } }, { computer: site.switch.name, kind: 'config-saved' })
  : site

export const reload = (site: Site) => site.switch
  ? settle(record({ ...site, switch: { ...site.switch, running: structuredClone(site.switch.startup), learnt: {}, tripped: [] } }, { computer: site.switch.name, kind: 'reload' }))
  : site

// Addresses, names and reachability.

/** Whether the device has a working link at all. */
export const linked = (site: Site, id: string) => !!site.devices[id] && !(site.power && (id === 'server' && site.power.server !== 'up' || id in site.cables && !site.power.switchOn)) && (id in site.cables ? portUp(site, site.cables[id]) : site.devices[id].vlan !== undefined)

/** The VLAN a device's traffic is on, if it has any. */
export function vlanOf(site: Site, id: string): number | 'trunk' | undefined {
  if (!linked(site, id)) return
  if (!(id in site.cables)) return site.devices[id].vlan
  const sw = site.switch!, p = sw.running.ports[site.cables[id] - 1]
  if (p.mode === 'trunk') return 'trunk'
  return sw.running.vlans[p.vlan] ? p.vlan : undefined
}

export const vlanName = (site: Site, vlan: number | 'trunk' | undefined) =>
  vlan === 'trunk' ? 'the uplink' : vlan === undefined ? 'no network' : site.switch?.running.vlans[vlan] ?? `VLAN ${vlan}`

export function addressOf(site: Site, id: string): string {
  const device = site.devices[id], a = device.address
  if (!('dhcp' in a)) return a.ip || '0.0.0.0'
  const vlan = vlanOf(site, id), subnet = typeof vlan === 'number' ? site.subnets[vlan] : undefined
  if (!subnet) return `169.254.${a.reserve ?? 1}.20`
  if (a.reserve) return `${subnet.base}.${a.reserve}`
  // Leases go in the order the devices are listed, among those on this network.
  const ahead = Object.values(site.devices).filter((d) => 'dhcp' in d.address && !d.address.reserve && vlanOf(site, d.id) === vlan).findIndex((d) => d.id === id)
  const host = subnet.dhcp[0] + ahead
  return host <= subnet.dhcp[1] ? `${subnet.base}.${host}` : `169.254.${host % 250}.20`
}

/** What is wrong with a device's address on the network it is on, or nothing. */
export function addressFault(site: Site, id: string): string | undefined {
  const a = site.devices[id].address, vlan = vlanOf(site, id)
  const subnet = typeof vlan === 'number' ? site.subnets[vlan] : undefined
  if ('dhcp' in a) return addressOf(site, id).startsWith('169.254.') && subnet ? 'DHCP had no address to give' : undefined
  if (!a.ip) return 'no address set'
  const parts = a.ip.split('.')
  if (parts.length !== 4 || !parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) < 256)) return `${a.ip} is not an address`
  if (!subnet) return 'no network to use it on'
  if (parts.slice(0, 3).map(Number).join('.') !== subnet.base) return `${a.ip} is not in ${subnet.base}.0/24`
  if (a.mask !== '255.255.255.0') return `mask ${a.mask || '(empty)'} is wrong for a /24`
  if (a.gateway !== `${subnet.base}.${subnet.gateway}`) return `gateway should be ${subnet.base}.${subnet.gateway}`
  const host = Number(parts[3])
  if (host < subnet.static[0] || host > subnet.static[1]) return `${a.ip} is outside the static range .${subnet.static[0]} to .${subnet.static[1]}`
  const other = Object.values(site.devices).find((d) => d.id !== id && (!(d.id in site.cables) || site.cables[d.id]) && addressOf(site, d.id) === a.ip)
  if (other) return `${a.ip} is already used by the ${other.name}`
}

export const setAddress = (site: Site, id: string, address: Addressing) =>
  ({ ...site, devices: { ...site.devices, [id]: { ...site.devices[id], address } } })

export const resolve = (site: Site, name: string): string | undefined => site.dns[name.toLowerCase()]

/** The two ports of a spare lead that loops back on itself: both ends up and on the same network. */
export function looped(site: Site): [number, number] | undefined {
  const [a, b] = site.spare ?? []
  if (!a || !b || !portUp(site, a) || !portUp(site, b) || (site.power && !site.power.switchOn)) return
  const p = site.switch!.running.ports[a - 1], q = site.switch!.running.ports[b - 1]
  return p.mode === 'trunk' || q.mode === 'trunk' || p.vlan === q.vlan ? [a, b] : undefined
}

/** The network a loop is flooding, with no spanning tree to stop it. Nothing on it gets through. */
export function storm(site: Site): number | 'trunk' | undefined {
  const loop = looped(site)
  if (!loop || site.switch!.running.stp) return
  const p = site.switch!.running.ports[loop[0] - 1], q = site.switch!.running.ports[loop[1] - 1]
  return p.mode === 'trunk' && q.mode === 'trunk' ? 'trunk' : p.mode === 'trunk' ? q.vlan : p.vlan
}

/** Whether one device can open a connection to another: on the same VLAN, or routed where the firewall allows it. */
export function reaches(site: Site, from: string, to: string, port?: number) {
  const x = vlanOf(site, from), y = vlanOf(site, to)
  if (x === undefined || y === undefined || addressFault(site, from) || addressFault(site, to)) return false
  const flood = storm(site)
  if (flood !== undefined && (flood === 'trunk' || x === flood || y === flood)) return false
  if (x === y) return true
  const routed = Object.values(site.devices).some((d) => (d.kind === 'router' || d.kind === 'firewall') && vlanOf(site, d.id) === 'trunk')
  return routed && site.firewall.between.some((r) => r.from === x && r.to === y && (r.port === undefined || r.port === port))
}

// The firewall's outer side.

/** The device a connection from an outside address lands on, or nothing when the firewall turns it away. */
export function fromOutside(site: Site, source: string, port: number): string | undefined {
  const forward = site.firewall.forwards.find((f) => f.port === port)
  if (!forward || forward.from === 'off' || site.firewall.blocked.includes(source)) return
  if (site.devices[forward.device]?.isolated) return
  if (forward.from === 'any' || forward.from.includes(source)) return forward.device
}

export function block(site: Site, source: string, on = true): Site {
  const blocked = site.firewall.blocked.filter((b) => b !== source)
  return record({ ...site, firewall: { ...site.firewall, blocked: on ? [...blocked, source] : blocked } }, { computer: 'firewall', kind: on ? 'block' : 'unblock', source })
}

export const setForward = (site: Site, port: number, from: Forward['from']) =>
  record({ ...site, firewall: { ...site.firewall, forwards: site.firewall.forwards.map((f) => f.port === port ? { ...f, from } : f) } }, { computer: 'firewall', kind: 'forward', fields: { port: String(port), from: String(from) } })

// Computers: services, sessions, processes and files.

/** Whether a service can start again: not once it is deleted, or stopped and disabled. */
export const canReturn = (service: Service) => service.state !== 'deleted' && !(service.state === 'stopped' && service.start === 'disabled')

export const setDevice = (site: Site, id: string, change: Partial<Device>): Site => ({ ...site, devices: { ...site.devices, [id]: { ...site.devices[id], ...change } } })

export function setService(site: Site, id: string, name: string, change: Partial<Service>): Site {
  const services = site.devices[id].services
  if (!services?.[name]) return site
  const next = { ...services[name], ...change }
  return record(setDevice(site, id, { services: { ...services, [name]: next } }), { computer: id, kind: 'service', fields: { name, state: next.state, start: next.start, wasState: services[name].state, wasStart: services[name].start } })
}

export function endSession(site: Site, id: string, session: number): Site {
  const sessions = site.devices[id].sessions ?? [], gone = sessions.find((s) => s.id === session)
  if (!gone) return site
  return record(setDevice(site, id, { sessions: sessions.filter((s) => s !== gone) }), { computer: id, kind: 'logoff', user: gone.user, source: gone.source })
}

/** Open connections are the sessions that came in from an address; this drops every one from a source. */
export const connections = (site: Site) => Object.values(site.devices).flatMap((d) => (d.sessions ?? []).flatMap((s) => s.source ? [{ ...s, device: d.id }] : []))
export const drop = (site: Site, source: string) => connections(site).filter((c) => c.source === source).reduce((next, c) => endSession(next, c.device, c.id), site)

export const setProcess = (site: Site, id: string, name: string, on: boolean) =>
  setDevice(site, id, { processes: [...(site.devices[id].processes ?? []).filter((p) => p !== name), ...(on ? [name] : [])] })
export const removeFile = (site: Site, id: string, path: string) => setDevice(site, id, { files: (site.devices[id].files ?? []).filter((f) => f !== path) })

// Accounts, shares and printers.

export function setAccount(site: Site, name: string, change: Partial<Account>): Site {
  const account = site.accounts[name]
  if (!account) return site
  return record({ ...site, accounts: { ...site.accounts, [name]: { ...account, ...change } } }, { computer: 'directory', kind: 'account-changed', user: name, fields: difference(account, change) })
}

/** What about an account a change makes different, for the event log. */
function difference(before: Account, change: Partial<Account>): Record<string, string> {
  const fields: Record<string, string> = {}
  if (change.enabled !== undefined && change.enabled !== before.enabled) fields.enabled = String(change.enabled)
  const added = change.groups?.filter((g) => !before.groups.includes(g)) ?? [], removed = change.groups ? before.groups.filter((g) => !change.groups!.includes(g)) : []
  if (added.length) fields.added = added.join(', ')
  if (removed.length) fields.removed = removed.join(', ')
  if (change.passwordReset || (change.password !== undefined && change.password !== before.password)) fields.password = 'set'
  return fields
}

export const addAccount = (site: Site, account: Account) =>
  record({ ...site, accounts: { ...site.accounts, [account.name]: account } }, { computer: 'directory', kind: 'account-created', user: account.name })

export function removeAccount(site: Site, name: string): Site {
  const { [name]: gone, ...accounts } = site.accounts
  return gone ? record({ ...site, accounts }, { computer: 'directory', kind: 'account-deleted', user: name }) : site
}

export const setShare = (site: Site, name: string, change: Partial<Share>) =>
  record({ ...site, shares: { ...site.shares, [name]: { ...site.shares[name], ...change } } }, { computer: site.shares[name].host, kind: 'share-changed', fields: { name } })

export const expired = (site: Site, name: string) => (site.accounts[name]?.expires ?? Infinity) <= site.clock

/** The most an account may do with a share: through its name, its groups or Everyone, on the share and on the folder. */
export function access(site: Site, user: string, share: string): 'change' | 'read' | undefined {
  const account = site.accounts[user], found = site.shares[share]
  // A server whose file sharing service is stopped serves no share.
  const host = found && site.devices[found.host]
  // Nor does one whose shared folder is gone.
  if (!account?.enabled || expired(site, user) || !found || host?.services?.LanmanServer?.state === 'stopped' || (found.path && host?.disk && !host.disk[found.path])) return
  const level = (rules: Record<string, Right>) => Math.max(0, ...[account.name, 'Everyone', ...account.groups].map((g) => (rules[g] === undefined ? 0 : rules[g] === 'read' ? 1 : 2)))
  const most = Math.min(level(found.access), level(found.folder ?? found.access))
  return most === 2 ? 'change' : most === 1 ? 'read' : undefined
}

// Detection.

const inside = (address: string) => /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address)

/** The source addresses a rule raises an alert for. */
export function alerts(rule: DetectionRule, events: SiteEvent[]): string[] {
  const times = new Map<string, number[]>()
  for (const e of events) {
    if (e.kind !== rule.signal || !e.source || rule.except.includes(e.source) || (rule.from === 'outside' && inside(e.source))) continue
    let list = times.get(e.source)
    if (!list) times.set(e.source, (list = []))
    list.push(e.time)
  }
  return [...times].filter(([, t]) => {
    t.sort((a, b) => a - b)
    return t.some((_, i) => i + rule.count <= t.length && t[i + rule.count - 1] - t[i] <= rule.minutes * 60_000)
  }).map(([source]) => source)
}
