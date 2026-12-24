/**
 * The warehouse's network, simulated: wired devices, one twelve-port switch with a running and a saved
 * configuration, and port security. Only the switch end of each patch lead can be moved. Everything a screen or light
 * in the room shows, and both jobs' checks, are worked out from here.
 */
export type Job = 'outage' | 'bench'
export type DeviceId = 'server' | 'office' | 'scanners' | 'printer' | 'guest' | 'camera' | 'router' | 'bprinter' | 'bscan' | 'bcam'
export type Device = { id: DeviceId; name: string; panel: number; lead: 'blue' | 'yellow' | 'red'; mac: string }

export const devices: Device[] = [
  { id: 'server', name: 'Stock server', panel: 1, lead: 'blue', mac: '001a.4b10.0001' },
  { id: 'office', name: 'Office PC', panel: 2, lead: 'blue', mac: '001a.4b10.0002' },
  { id: 'scanners', name: 'Scanner access point', panel: 3, lead: 'blue', mac: '001a.4b10.0003' },
  { id: 'printer', name: 'Label printer', panel: 4, lead: 'blue', mac: '001a.4b10.0004' },
  { id: 'guest', name: 'Guest Wi-Fi', panel: 5, lead: 'blue', mac: '001a.4b20.0005' },
  { id: 'camera', name: 'Bay camera', panel: 6, lead: 'red', mac: '001a.4b30.0006' },
  { id: 'router', name: 'Internet router', panel: 7, lead: 'yellow', mac: '001a.4b00.0007' },
  { id: 'bprinter', name: 'Bench 2 printer', panel: 8, lead: 'blue', mac: '001a.4b10.0008' },
  { id: 'bscan', name: 'Bench 2 access point', panel: 9, lead: 'blue', mac: '001a.4b10.0009' },
  { id: 'bcam', name: 'Bench 2 camera', panel: 10, lead: 'red', mac: '001a.4b30.000a' },
]
export const bench: DeviceId[] = ['bprinter', 'bscan', 'bcam']
export const devicesOf = (job: Job) => devices.filter((d) => job === 'bench' || !bench.includes(d.id))
export const device = (id: DeviceId) => devices.find((d) => d.id === id)!

export type Port = { vlan: number; mode: 'access' | 'trunk'; up: boolean; secure: boolean; name?: string }
export type Config = { vlans: Record<number, string>; ports: Port[] }
export type Address = { ip: string; mask: string; gateway: string }
export type Net = {
  job: Job
  /** Which switch port each device's lead is in; 0 while it is out. */
  cabling: Record<DeviceId, number>
  running: Config
  startup: Config
  /** What port security has learnt on each port, and whether it has shut the port for seeing someone else. */
  learnt: Record<number, string>
  tripped: number[]
  /** Addresses typed into the new devices. The others get theirs from the network. */
  addresses: Partial<Record<DeviceId, Address>>
}

const port = (vlan: number, up = true, mode: Port['mode'] = 'access'): Port => ({ vlan, up, mode, secure: false })

export function startOf(job: Job): Net {
  const vlans = { 1: 'default', 10: 'STOCK', 20: 'GUEST', 30: 'CAMERAS' }
  // The outage starts with a tidy switch and four leads in the wrong ports. The bench starts repaired, with the spare
  // ports shut and unconfigured.
  const ports = job === 'outage'
    ? [port(10), port(10), port(10), port(10), port(10), port(10, false), port(20), port(20), port(30), port(30), port(1, true, 'trunk'), port(1, false)]
    : [port(10), port(10), port(10), port(10), port(1, false), port(1, false), port(20), port(1, false), port(30), port(1, false), port(1, true, 'trunk'), port(1, false)]
  const config = { vlans, ports }
  const cabling = job === 'outage'
    ? { server: 1, office: 2, scanners: 6, printer: 7, guest: 4, camera: 3, router: 11, bprinter: 0, bscan: 0, bcam: 0 }
    : { server: 1, office: 2, scanners: 3, printer: 4, guest: 7, camera: 9, router: 11, bprinter: 0, bscan: 0, bcam: 0 }
  return { job, cabling, running: config, startup: structuredClone(config), learnt: {}, tripped: [], addresses: {} }
}

export const inPort = (net: Net, n: number) => devices.find((d) => net.cabling[d.id] === n)
export const portUp = (net: Net, n: number) => !!net.running.ports[n - 1]?.up && !net.tripped.includes(n)

/** Port security catches up with whatever is now plugged in. Call after every change. */
export function settle(net: Net): Net {
  const learnt = { ...net.learnt }, tripped = new Set(net.tripped)
  net.running.ports.forEach((p, i) => {
    const n = i + 1
    if (!p.up) tripped.delete(n)
    if (!p.secure) { delete learnt[n]; tripped.delete(n); return }
    const there = inPort(net, n)
    if (!p.up || !there) return
    learnt[n] ??= there.mac
    if (learnt[n] !== there.mac) tripped.add(n)
  })
  return { ...net, learnt, tripped: [...tripped] }
}

/** Whether the device has a working link at all. */
export const linked = (net: Net, id: DeviceId) => portUp(net, net.cabling[id])

/** The VLAN a device's traffic is on, if it has any. */
export function vlanOf(net: Net, id: DeviceId): number | 'trunk' | undefined {
  if (!linked(net, id)) return
  const p = net.running.ports[net.cabling[id] - 1]
  if (p.mode === 'trunk') return 'trunk'
  return net.running.vlans[p.vlan] ? p.vlan : undefined
}

export const vlanName = (net: Net, vlan: number | 'trunk' | undefined) => vlan === 'trunk' ? 'the uplink' : vlan === undefined ? 'no network' : net.running.vlans[vlan] ?? `VLAN ${vlan}`

/** The address a device has: typed in for the new ones, handed out by its VLAN for the rest. */
export function addressOf(net: Net, id: DeviceId): string {
  if (bench.includes(id)) return net.addresses[id]?.ip || '0.0.0.0'
  const vlan = vlanOf(net, id), host = device(id).panel * 10 + 1
  return typeof vlan === 'number' && vlan > 1 ? `192.168.${vlan}.${host}` : `169.254.${host}.20`
}

/** What is wrong with a typed address on the network the device is on, or nothing. */
export function addressFault(net: Net, id: DeviceId): string | undefined {
  if (!bench.includes(id)) return
  const a = net.addresses[id], vlan = vlanOf(net, id)
  if (!a?.ip) return 'no address set'
  const parts = a.ip.split('.')
  if (parts.length !== 4 || !parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) < 256)) return `${a.ip} is not an address`
  if (typeof vlan !== 'number' || vlan < 2) return 'no network to use it on'
  if (parts.slice(0, 3).map(Number).join('.') !== `192.168.${vlan}`) return `${a.ip} is not in 192.168.${vlan}.0/24`
  if (a.mask !== '255.255.255.0') return `mask ${a.mask || '(empty)'} is wrong for a /24`
  if (a.gateway !== `192.168.${vlan}.1`) return `gateway should be 192.168.${vlan}.1`
  const host = Number(parts[3])
  if (host < 20 || host > 99) return `${a.ip} is outside the static range .20 to .99`
  const other = devices.find((d) => d.id !== id && net.cabling[d.id] && addressOf(net, d.id) === a.ip)
  if (other) return `${a.ip} is already used by the ${other.name}`
}

/** Two devices can talk when both are on the same network with usable addresses. */
export function reaches(net: Net, a: DeviceId, b: DeviceId) {
  const x = vlanOf(net, a), y = vlanOf(net, b)
  return x !== undefined && x === y && !addressFault(net, a) && !addressFault(net, b)
}

export type Check = { name: string; ok: boolean; detail: string }

export const unsaved = (net: Net) => JSON.stringify(net.running) !== JSON.stringify(net.startup)

export function check(net: Net): Check[] {
  const why = (id: DeviceId) => {
    const n = net.cabling[id]
    if (!n) return 'no lead plugged in'
    if (net.tripped.includes(n)) return `port ${n} shut by port security`
    if (!portUp(net, n)) return `port ${n} is shut down`
    return addressFault(net, id) ?? `on ${vlanName(net, vlanOf(net, id))}`
  }
  const to = (id: DeviceId): Check => {
    const ok = reaches(net, id, 'server')
    return { name: `${device(id).name} reaches the stock server`, ok, detail: ok ? addressOf(net, id) : why(id) }
  }
  const camera = (id: DeviceId): Check => {
    const ok = vlanOf(net, id) === 30 && !addressFault(net, id)
    return { name: `${device(id).name} on the camera network`, ok, detail: ok ? addressOf(net, id) : why(id) }
  }
  const exposed = devices.filter((d) => d.id !== 'guest' && d.id !== 'router' && reaches(net, 'guest', d.id))
  const list: Check[] = [
    to('printer'), to('scanners'), to('office'), camera('camera'),
    ...(net.job === 'bench' ? [to('bprinter'), to('bscan'), camera('bcam')] : []),
    { name: 'Visitors are kept apart', ok: vlanOf(net, 'guest') === 20 && !exposed.length, detail: exposed.length ? `guest Wi-Fi can reach the ${exposed[0].name}` : vlanOf(net, 'guest') === 20 ? 'guest Wi-Fi on GUEST' : why('guest') },
    { name: 'Internet link', ok: vlanOf(net, 'router') === 'trunk', detail: vlanOf(net, 'router') === 'trunk' ? 'uplink up' : why('router') },
  ]
  if (net.job === 'bench') {
    const open = bench.filter((id) => !net.running.ports[net.cabling[id] - 1]?.secure)
    list.push({ name: 'New ports have port security', ok: !open.length, detail: open.length ? `not on: ${open.map((id) => device(id).name).join(', ')}` : 'on all three' })
    const spare = net.running.ports.flatMap((p, i) => p.up && !inPort(net, i + 1) ? [i + 1] : [])
    list.push({ name: 'Unused ports are shut down', ok: !spare.length, detail: spare.length ? `still up: ${spare.join(', ')}` : 'all shut' })
  }
  list.push({ name: 'Configuration is saved', ok: !unsaved(net), detail: unsaved(net) ? 'changes would be lost in a power cut' : 'saved' })
  return list
}
