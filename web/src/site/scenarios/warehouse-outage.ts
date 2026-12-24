import type { Scenario } from '../scenario'
import { internet, onCameras, port, reachesStock, saved, visitorsApart, warehouse } from '../warehouse'

export const outage: Scenario = {
  id: 'warehouse-outage',
  title: 'Morning outage',
  brief: 'Tuesday 07:40. No labels will print and the loading-bay scanners are dead. An electrician was in the comms room last night. Get the bay working before the 08:30 lorry, and leave the network safe.',
  // Four leads went back in the wrong ports, over a tidy switch with a few spare ports left up.
  site: () => {
    const site = warehouse()
    const ports = [port(10), port(10), port(10), port(10), port(10), port(10, false), port(20), port(20), port(30), port(30), port(1, true, 'trunk'), port(1, false)]
    const config = { ...site.switch!.running, ports }
    return { ...site, switch: { ...site.switch!, running: config, startup: structuredClone(config) }, cables: { ...site.cables, scanners: 6, printer: 7, guest: 4, camera: 3 } }
  },
  tasks: [reachesStock('printer', 'Label printer'), reachesStock('scanners', 'Scanner access point'), reachesStock('office', 'Office PC'),
    onCameras('camera', 'Bay camera'), visitorsApart, internet, saved],
}
