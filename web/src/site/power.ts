/** Mains, the battery backup and what hangs on it: one server and the switch. */
import { record, reload, type Power, type Site } from './model'

const set = (site: Site, change: Partial<Power>, kind: string) =>
  record({ ...site, power: { ...site.power!, ...change } }, { computer: 'ups', kind })

/** Takes the output away, which whatever is still running feels without any warning. */
function cut(site: Site) {
  const p = site.power!
  const lost = [...p.lost, ...(p.switchOn ? ['switch' as const] : []), ...(p.server === 'up' ? ['server' as const] : [])]
  // A switch that loses power comes back with what was saved.
  const next = p.switchOn ? reload(site) : site
  return set(next, { ups: 'off', switchOn: false, server: 'off', lost: [...new Set(lost)] }, 'ups-off')
}

export const upsOutput = (site: Site, on: boolean) =>
  !on ? cut(site) : site.power!.battery === 'out' ? site : set(site, { ups: 'on', door: false }, 'ups-on')

export function switchPower(site: Site, on: boolean) {
  const p = site.power!
  if (on) return p.ups === 'on' ? set(site, { switchOn: true }, 'switch-on') : site
  return p.switchOn ? set(reload(site), { switchOn: false }, 'switch-off') : site
}

export function serverPower(site: Site, up: boolean) {
  const p = site.power!
  if (up) return p.ups === 'on' ? set(site, { server: 'up' }, 'server-start') : site
  return p.server === 'up' ? set(site, { server: 'off', shutDown: true }, 'server-shutdown') : site
}

export const batteryDoor = (site: Site, open: boolean) => set(site, { door: open }, 'battery-door')

/** The battery carries the output when the mains dips, so pulling it with the output on drops everything. */
export function takeBattery(site: Site) {
  if (!site.power!.door || site.power!.battery === 'out' || site.power!.spare === 'hand') return site
  const next = site.power!.ups === 'on' ? cut(site) : site
  return set(next, { battery: 'out', old: 'hand' }, 'battery-out')
}

export const dropBattery = (site: Site) => site.power!.old === 'hand' ? set(site, { old: 'tray' }, 'battery-put-down') : site

/** Takes the spare off the shelf, or puts it back. */
export const takeSpare = (site: Site) => site.power!.spare === 'shelf' && site.power!.old !== 'hand' ? set(site, { spare: 'hand' }, 'spare-taken')
  : site.power!.spare === 'hand' ? set(site, { spare: 'shelf' }, 'spare-returned') : site

export const fitBattery = (site: Site) => site.power!.battery === 'out' && site.power!.spare === 'hand' && site.power!.door
  ? set(site, { battery: 'new', spare: 'used' }, 'battery-fitted')
  : site
