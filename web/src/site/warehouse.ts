/** Kestrel Freight's warehouse as it should be, and the checks its jobs share. */
import { addressFault, addressOf, byId, emptySite, linked, portUp, reaches, storm, unsaved, vlanName, vlanOf, type Config, type Device, type Port, type Site } from './model'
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

/** For the report of a job that fell short: what was wrong, how it works, and the ways that would have done. */
export function lessons(failed: string[], loop = false) {
  const about = (words: string) => failed.some((name) => name.includes(words))
  const where = 'On this switch, ports 1 to 5 are STOCK (VLAN 10), 7 and 8 are GUEST (VLAN 20), 9 and 10 are CAMERAS (VLAN 30), and 11 is the uplink to the router.'
  return [
    loop && 'A lead with both ends in the same switch makes a loop: each broadcast goes round for ever, and they pile up until nothing else gets through. Pull one end, or shut one of the two ports. Spanning tree (“spanning-tree vlan 1-4094”) blocks one side by itself, and should never have been off.',
    about('reaches the stock server') && `A device reaches the stock server when it has a link and is on the STOCK network. ${where} Move its lead to a working STOCK port, or keep the port and fix it: “switchport access vlan 10” changes its network and “no shutdown” turns it on.`,
    about('camera') && `The camera belongs on CAMERAS. Move its lead to port 9 or 10, or set its port with “switchport access vlan 30”.`,
    about('Visitors') && 'Visitors are kept apart by their VLAN. The guest Wi-Fi goes on port 7 or 8, or any port set with “switchport access vlan 20”.',
    about('Internet') && 'The router’s lead goes on the trunk port, 11. A trunk carries every VLAN, so the router can serve them all.',
    about('port security') && 'Port security makes a port remember the first device it sees: “switchport port-security” on each new port.',
    about('Unused ports') && 'A port with nothing on it should be off, so that nobody can plug into it: “shutdown”.',
    about('saved') && 'The switch runs one configuration and starts from another. “write memory” copies the running one over, so it survives a power cut.',
    about('battery') && 'The UPS keeps the room up through a dip in the mains. A worn battery cannot, so change it with the output off.',
    (about('lost power') || about('before its power')) && 'Shut the server down, then switch the switch off, and only then turn the UPS off. A switch that loses power forgets every change that was not saved.',
  ].filter(Boolean) as string[]
}

/** Why a device is not where it should be, in words. */
export function why(site: Site, id: string): string {
  if (site.power && !site.power.switchOn) return 'the switch has no power'
  if (id === 'server' && site.power?.server === 'off') return 'the server is off'
  if (storm(site) !== undefined && linked(site, id)) return `ports ${site.spare!.join(' and ')} are joined by the spare lead, and the loop is flooding the switch`
  const n = site.cables[id]
  if (!n) return 'no lead plugged in'
  if (site.switch!.tripped.includes(n)) return `port ${n} shut by port security`
  const p = site.switch!.running.ports[n - 1]
  if (p.up && p.mode === 'access' && !site.switch!.running.vlans[p.vlan]) return `port ${n} is in VLAN ${p.vlan}, which no longer exists`
  if (!portUp(site, n)) return `port ${n} is shut down`
  return addressFault(site, id) ?? `on ${vlanName(site, vlanOf(site, id))}`
}

const result = (ok: boolean, good: string, bad: () => string, seen?: () => string): Result => ({ ok, detail: ok ? good : bad(), ...(ok || !seen ? {} : { seen: seen() }) })
const dark = (site: Site, id: string, else_: string) => linked(site, id) ? else_ : 'no link light'
const silent = (site: Site, id: string) => dark(site, id, `has address ${addressOf(site, id)} and gets no answer from the stock server`)

export const reachesStock = (id: string, name: string): Task => ({
  name: `${name} reaches the stock server`,
  check: (site) => result(reaches(site, id, 'server'), linked(site, id) ? addressOf(site, id) : '', () => why(site, id), () => silent(site, id)),
})

export const onCameras = (id: string, name: string): Task => ({
  name: `${name} on the camera network`,
  check: (site) => result(vlanOf(site, id) === 30 && !addressFault(site, id), linked(site, id) ? addressOf(site, id) : '', () => why(site, id), () => dark(site, id, `has address ${addressOf(site, id)}, which is not on the camera network`)),
})

export const visitorsApart: Task = {
  name: 'Visitors are kept apart',
  check: (site) => {
    const exposed = Object.values(site.devices).find((d) => d.id !== 'guest' && d.kind !== 'router' && reaches(site, 'guest', d.id))
    return result(vlanOf(site, 'guest') === 20 && !exposed, 'guest Wi-Fi on GUEST', () => exposed ? `guest Wi-Fi can reach the ${exposed.name}` : why(site, 'guest'), () => dark(site, 'guest', exposed ? `a phone on the guest Wi-Fi can ${reaches(site, 'guest', 'server') ? 'open the stock system' : `find the ${exposed.name.toLowerCase()}`}` : `the guest Wi-Fi has address ${addressOf(site, 'guest')}`))
  },
}
export const internet: Task = { name: 'Internet link', check: (site) => result(vlanOf(site, 'router') === 'trunk', 'uplink up', () => why(site, 'router'), () => dark(site, 'router', 'the router has a link and passes nothing on')) }
export const saved: Task = { name: 'Configuration is saved', check: (site) => result(!unsaved(site), 'saved', () => 'changes would be lost in a power cut') }
