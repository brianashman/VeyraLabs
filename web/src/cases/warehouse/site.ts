/** What the warehouse's drawing and notes need to know about the site, whichever job is on. */
import { packingBench } from '../../site/scenarios/warehouse-bench'
import { outage } from '../../site/scenarios/warehouse-outage'
import { powerCut } from '../../site/scenarios/warehouse-power'
import type { Device, Site } from '../../site/model'

export const JOBS = { outage, bench: packingBench, power: powerCut }
export type Job = keyof typeof JOBS
export type DeviceId = 'server' | 'office' | 'scanners' | 'printer' | 'guest' | 'camera' | 'router' | 'bprinter' | 'bscan' | 'bcam'
/** Every device the building has room for; the second job's are only on the site while it is being done. */
export type Wired = Device & { id: DeviceId; panel: number; lead: NonNullable<Device['lead']> }
export const devices = Object.values(packingBench.site().devices) as Wired[]
export const device = (id: string) => devices.find((d) => d.id === id)!
export const bench: DeviceId[] = ['bprinter', 'bscan', 'bcam']
export const isBench = (site: Site) => bench.some((id) => id in site.devices)
