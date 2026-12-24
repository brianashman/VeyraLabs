import type { Scenario } from '../scenario'
import { onCameras, port, reachesStock, saved, warehouse } from '../warehouse'

export const powerCut: Scenario = {
  id: 'warehouse-ups',
  title: 'The cabinet that goes dark',
  brief: 'Thursday 09:15. The comms room has lost power three times this week, and the network goes down each time. Find out why, fix it and get everything working again. Do not cut power to anything that is still running. Vic moved the camera to another switch port this morning.',
  // The camera's move from port 9 to 10 is running but was never saved.
  site: () => {
    const site = warehouse()
    const running = structuredClone(site.switch!.running)
    running.ports[8] = port(1, false)
    running.ports[9] = port(30)
    return {
      ...site,
      switch: { ...site.switch!, running },
      cables: { ...site.cables, camera: 10 },
      power: { ups: 'on', battery: 'worn', door: false, spare: 'shelf', server: 'up', shutDown: false, switchOn: true, lost: [] },
    }
  },
  tasks: [
    { name: 'A good battery is fitted and the UPS is on', check: (s) => {
      const ok = s.power!.battery === 'new' && s.power!.ups === 'on'
      return { ok, detail: ok ? 'new battery, on line' : s.power!.battery !== 'new' ? 'the worn battery is not replaced' : 'the UPS output is off' }
    } },
    { name: 'Server and switch are running', check: (s) => {
      const ok = s.power!.switchOn && s.power!.server === 'up'
      return { ok, detail: ok ? 'both up' : s.power!.switchOn ? 'the server is off' : 'the switch has no power' }
    } },
    reachesStock('printer', 'Label printer'), reachesStock('scanners', 'Scanner access point'), onCameras('camera', 'Bay camera'), saved,
    { name: 'The switch never lost power without warning', check: (s) => {
      const ok = !s.power!.lost.includes('switch')
      return { ok, detail: ok ? 'it was always switched off first' : 'it was cut off while running' }
    } },
    { name: 'The server was shut down before its power went', check: (s) => {
      const lost = s.power!.lost.includes('server'), ok = !lost && s.power!.shutDown
      return { ok, detail: ok ? 'shut down cleanly' : lost ? 'it lost power while running' : 'it has not been shut down yet' }
    } },
  ],
}
