import { byId, inPort, type Device } from '../model'
import type { Scenario, Task } from '../scenario'
import { internet, onCameras, reachesStock, saved, visitorsApart, warehouse } from '../warehouse'

const added = (id: string, name: string, kind: Device['kind'], panel: number, lead: NonNullable<Device['lead']>, mac: string): Device =>
  ({ id, name, kind, panel, lead, mac, address: { ip: '', mask: '', gateway: '' } })
const bench = [
  added('bprinter', 'Bench 2 printer', 'printer', 8, 'blue', '001a.4b10.0008'),
  added('bscan', 'Bench 2 access point', 'ap', 9, 'blue', '001a.4b10.0009'),
  added('bcam', 'Bench 2 camera', 'camera', 10, 'red', '001a.4b30.000a'),
]

const secured: Task = {
  name: 'New ports have port security',
  check: (site) => {
    const open = bench.filter((d) => !site.switch!.running.ports[site.cables[d.id] - 1]?.secure)
    return { ok: !open.length, detail: open.length ? `not on: ${open.map((d) => d.name).join(', ')}` : 'on all three' }
  },
}
const sparesShut: Task = {
  name: 'Unused ports are shut down',
  check: (site) => {
    const spare = site.switch!.running.ports.flatMap((p, i) => p.up && !inPort(site, i + 1) ? [i + 1] : [])
    return { ok: !spare.length, detail: spare.length ? `still up: ${spare.join(', ')}` : 'all shut' }
  },
}

export const packingBench: Scenario = {
  id: 'warehouse-bench',
  title: 'Build packing bench 2',
  brief: 'A second packing bench needs a printer, a scanner access point (the wireless point the scanners connect to) and a camera. Connect each one to the switch, set up its switch port and IP address, secure the ports and save the switch settings. Start by reading the work order and the address plan.',
  // The warehouse in working order, with three new devices standing unplugged and unaddressed.
  site: () => {
    const site = warehouse()
    return { ...site, devices: { ...site.devices, ...byId(bench) }, cables: { ...site.cables, bprinter: 0, bscan: 0, bcam: 0 } }
  },
  tasks: [reachesStock('printer', 'Label printer'), reachesStock('scanners', 'Scanner access point'), reachesStock('office', 'Office PC'),
    onCameras('camera', 'Bay camera'), reachesStock('bprinter', 'Bench 2 printer'), reachesStock('bscan', 'Bench 2 access point'),
    onCameras('bcam', 'Bench 2 camera'), visitorsApart, internet, secured, sparesShut, saved],
}
