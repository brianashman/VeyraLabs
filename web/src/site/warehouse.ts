/** Kestrel Freight's warehouse as it should be, and the checks its jobs share. */
import { addressFault, addressOf, byId, emptySite, linked, portUp, reaches, unsaved, vlanName, vlanOf, type Config, type Device, type Port, type Site } from './model'
import type { Result, Task } from './scenario'

const fixed = (id: string, name: string, kind: Device['kind'], panel: number, lead: NonNullable<Device['lead']>, mac: string): Device =>
  ({ id, name, kind, panel, lead, mac, address: { dhcp: true, reserve: panel * 10 + 1 } })

export const port = (vlan: number, up = true, mode: Port['mode'] = 'access'): Port => ({ vlan, up, mode, secure: false })

/** The working warehouse: every lead where it belongs, spare ports shut, the configuration saved. */
export function warehouse(): Site {
  const config: Config = {
    vlans: { 1: 'default', 10: 'STOCK', 20: 'GUEST', 30: 'CAMERAS' },
    ports: [port(10), port(10), port(10), port(10), port(1, false), port(1, false), port(20), port(1, false), port(30), port(1, false), port(1, true, 'trunk'), port(1, false)],
  }
  const subnet = (vlan: number) => ({ base: `192.168.${vlan}`, gateway: 1, static: [20, 99] as [number, number], dhcp: [100, 199] as [number, number] })
  return {
    ...emptySite(),
    clock: Date.UTC(2026, 2, 10, 7, 40),
    devices: byId([
      fixed('server', 'Stock server', 'server', 1, 'blue', '001a.4b10.0001'),
      fixed('office', 'Office PC', 'pc', 2, 'blue', '001a.4b10.0002'),
      fixed('scanners', 'Scanner access point', 'ap', 3, 'blue', '001a.4b10.0003'),
      fixed('printer', 'Label printer', 'printer', 4, 'blue', '001a.4b10.0004'),
      fixed('guest', 'Guest Wi-Fi', 'ap', 5, 'blue', '001a.4b20.0005'),
      fixed('camera', 'Bay camera', 'camera', 6, 'red', '001a.4b30.0006'),
      fixed('router', 'Internet router', 'router', 7, 'yellow', '001a.4b00.0007'),
    ]),
    switch: { name: 'sw-bay', running: config, startup: structuredClone(config), learnt: {}, tripped: [] },
    cables: { server: 1, office: 2, scanners: 3, printer: 4, guest: 7, camera: 9, router: 11 },
    subnets: { 10: subnet(10), 20: subnet(20), 30: subnet(30) },
    dns: { 'stock.kestrel.lan': '192.168.10.11' },
  }
}

/** Why a device is not where it should be, in words. */
export function why(site: Site, id: string): string {
  if (site.power && !site.power.switchOn) return 'the switch has no power'
  if (id === 'server' && site.power?.server === 'off') return 'the server is off'
  const n = site.cables[id]
  if (!n) return 'no lead plugged in'
  if (site.switch!.tripped.includes(n)) return `port ${n} shut by port security`
  if (!portUp(site, n)) return `port ${n} is shut down`
  return addressFault(site, id) ?? `on ${vlanName(site, vlanOf(site, id))}`
}

const result = (ok: boolean, good: string, bad: () => string): Result => ({ ok, detail: ok ? good : bad() })

export const reachesStock = (id: string, name: string): Task => ({
  name: `${name} reaches the stock server`,
  check: (site) => result(reaches(site, id, 'server'), linked(site, id) ? addressOf(site, id) : '', () => why(site, id)),
})

export const onCameras = (id: string, name: string): Task => ({
  name: `${name} on the camera network`,
  check: (site) => result(vlanOf(site, id) === 30 && !addressFault(site, id), linked(site, id) ? addressOf(site, id) : '', () => why(site, id)),
})

export const visitorsApart: Task = {
  name: 'Visitors are kept apart',
  check: (site) => {
    const exposed = Object.values(site.devices).find((d) => d.id !== 'guest' && d.kind !== 'router' && reaches(site, 'guest', d.id))
    return result(vlanOf(site, 'guest') === 20 && !exposed, 'guest Wi-Fi on GUEST', () => exposed ? `guest Wi-Fi can reach the ${exposed.name}` : why(site, 'guest'))
  },
}
export const internet: Task = { name: 'Internet link', check: (site) => result(vlanOf(site, 'router') === 'trunk', 'uplink up', () => why(site, 'router')) }
export const saved: Task = { name: 'Configuration is saved', check: (site) => result(!unsaved(site), 'saved', () => 'changes would be lost in a power cut') }
