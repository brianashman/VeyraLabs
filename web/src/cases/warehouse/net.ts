/**
 * The warehouse's network: seven wired devices, one twelve-port switch. Only the switch end of each patch lead can be
 * moved. Everything a screen or light in the room shows, and the morning check, is worked out from here.
 */
export type DeviceId = 'server' | 'office' | 'scanners' | 'printer' | 'guest' | 'camera' | 'router'
export type Device = { id: DeviceId; name: string; panel: number; lead: 'blue' | 'yellow' | 'red'; mac: string }

export const devices: Device[] = [
  { id: 'server', name: 'Stock server', panel: 1, lead: 'blue', mac: '00:1a:4b:10:00:01' },
  { id: 'office', name: 'Office PC', panel: 2, lead: 'blue', mac: '00:1a:4b:10:00:02' },
  { id: 'scanners', name: 'Scanner access point', panel: 3, lead: 'blue', mac: '00:1a:4b:10:00:03' },
  { id: 'printer', name: 'Label printer', panel: 4, lead: 'blue', mac: '00:1a:4b:10:00:04' },
  { id: 'guest', name: 'Guest Wi-Fi', panel: 5, lead: 'blue', mac: '00:1a:4b:20:00:05' },
  { id: 'camera', name: 'Bay camera', panel: 6, lead: 'red', mac: '00:1a:4b:30:00:06' },
  { id: 'router', name: 'Internet router', panel: 7, lead: 'yellow', mac: '00:1a:4b:00:00:07' },
]

export type Port = { n: number; vlan: 10 | 20 | 30 | 'trunk'; up: boolean }
export const ports: Port[] = ([10, 10, 10, 10, 10, 10, 20, 20, 30, 30, 'trunk', 10] as const)
  .map((vlan, i) => ({ n: i + 1, vlan, up: i + 1 !== 6 && i + 1 !== 12 }))

export const vlanName = { 10: 'STOCK', 20: 'GUEST', 30: 'CAMERAS', trunk: 'uplink' } as const

/** Which switch port each device's lead is in; 0 while it is out. */
export type Cabling = Record<DeviceId, number>
export const asFound: Cabling = { server: 1, office: 2, scanners: 6, printer: 7, guest: 4, camera: 3, router: 11 }

export const portOf = (c: Cabling, id: DeviceId) => ports[c[id] - 1] as Port | undefined
export const inPort = (c: Cabling, n: number) => devices.find((d) => c[d.id] === n)

/** Whether the device has a working link at all. */
export const linked = (c: Cabling, id: DeviceId) => !!portOf(c, id)?.up

/** Two devices can talk when both links are up and on the same network. */
export function reaches(c: Cabling, a: DeviceId, b: DeviceId) {
  const x = portOf(c, a), y = portOf(c, b)
  return !!x?.up && !!y?.up && x.vlan === y.vlan
}

/** The address a device is handed by whatever network its port is on. */
export function address(c: Cabling, id: DeviceId) {
  const port = portOf(c, id)
  if (!port?.up || port.vlan === 'trunk') return '169.254.' + devices.find((d) => d.id === id)!.panel + '.20 (no network)'
  return `192.168.${port.vlan}.${devices.find((d) => d.id === id)!.panel * 10 + 1}`
}

export type Check = { name: string; ok: boolean; detail: string }

export function morningCheck(c: Cabling): Check[] {
  const to = (id: DeviceId, name: string): Check => ({
    name, ok: reaches(c, id, 'server'),
    detail: reaches(c, id, 'server') ? 'reaches the stock server' : linked(c, id) ? `linked, but on ${vlanName[portOf(c, id)!.vlan]}` : 'no link',
  })
  return [
    to('printer', 'Label printer'),
    to('scanners', 'Loading-bay scanners'),
    to('office', 'Office PC'),
    { name: 'Bay camera', ok: portOf(c, 'camera')?.vlan === 30 && linked(c, 'camera'), detail: linked(c, 'camera') ? `on ${vlanName[portOf(c, 'camera')!.vlan]}` : 'no link' },
    { name: 'Visitors kept out of stock', ok: linked(c, 'guest') && portOf(c, 'guest')!.vlan === 20, detail: !linked(c, 'guest') ? 'guest Wi-Fi is off' : reaches(c, 'guest', 'server') ? 'visitors CAN reach the stock server' : `guest Wi-Fi on ${vlanName[portOf(c, 'guest')!.vlan]}` },
    { name: 'Internet', ok: portOf(c, 'router')?.vlan === 'trunk' && linked(c, 'router'), detail: portOf(c, 'router')?.vlan === 'trunk' ? 'uplink up' : 'router is not on the uplink port' },
  ]
}

/** What the switch prints for the few commands it answers. */
export function console_(c: Cabling, command: string): string[] {
  const words = command.trim().toLowerCase().replace(/\s+/g, ' ')
  const name = (n: number) => `Gi0/${n}`.padEnd(8)
  if (words === 'show interfaces status') {
    return ['Port     Status      VLAN', ...ports.map((p) => `${name(p.n)} ${(!p.up ? 'disabled' : inPort(c, p.n) ? 'connected' : 'notconnect').padEnd(11)} ${p.vlan}`)]
  }
  if (words === 'show vlan brief') {
    return ['VLAN  Name      Ports', ...([10, 20, 30] as const).map((v) => `${String(v).padEnd(5)} ${vlanName[v].padEnd(9)} ${ports.filter((p) => p.vlan === v).map((p) => p.n).join(', ')}`), 'trunk uplink    11', 'Ports 6 and 12 are shut down.']
  }
  if (words === 'show mac address-table') {
    const seen = ports.filter((p) => p.up && inPort(c, p.n))
    return ['VLAN   MAC address         Port', ...seen.map((p) => `${String(p.vlan).padEnd(6)} ${inPort(c, p.n)!.mac}   Gi0/${p.n}`), 'MAC endings: 01 server, 02 office PC, 03 scanner AP,', '04 label printer, 05 guest AP, 06 camera, 07 router.']
  }
  if (/^(conf|configure|no |shutdown|switchport|enable)/.test(words)) return ['% Changes need the network contractor’s password.', 'Move the leads instead.']
  return ['Commands:', '  show interfaces status', '  show vlan brief', '  show mac address-table']
}
