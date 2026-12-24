/**
 * Doors with readers, badges and cameras. A camera is an ordinary device of kind 'camera', so whether it can see now
 * depends on its cable and port like anything else. There are no video files: a recording is the movements in the
 * camera's view, minus the times it was off. Everything that happens goes into the site's event log.
 */
import { linked, record, type Site } from './model'

export type Door = { name: string; allow: string[] }
export type Badge = { holder: string; roles: string[]; active: boolean }
export type Camera = { name: string; area: string; outages: { from: number; to: number }[] }
/** What really happened on the floor. Players see it only through a camera. `at` is x and y, 0 to 100, on the area. */
export type Movement = { time: number; area: string; who: string; does: string; at: [number, number] }
export type Premises = {
  doors: Record<string, Door>
  badges: Record<string, Badge>
  cameras: Record<string, Camera>
  movements: Movement[]
  /** The badge the player carries. */
  player?: string
}

export function mayEnter(site: Site, badge: string, door: string) {
  const b = site.premises?.badges[badge], d = site.premises?.doors[door]
  return !!b?.active && !!d && d.allow.some((role) => b.roles.includes(role))
}

/** A badge held to a reader: whether the door opens, and the site with the read logged. */
export function swipe(site: Site, door: string, badge: string, time?: number): { site: Site; open: boolean } {
  const open = mayEnter(site, badge, door)
  const user = site.premises?.badges[badge]?.holder
  return { open, site: record(site, { time, computer: door, kind: open ? 'door-open' : 'door-denied', user, fields: { badge } }) }
}

/** Changes a badge, or issues it when there is none with that number yet. */
export function setBadge(site: Site, id: string, change: Partial<Badge>): Site {
  const premises = site.premises
  if (!premises) return site
  const had = premises.badges[id]
  const next: Badge = { ...(had ?? { holder: '', roles: [], active: true }), ...change }
  return record({ ...site, premises: { ...premises, badges: { ...premises.badges, [id]: next } } },
    { computer: 'access-control', kind: !had ? 'badge-issued' : next.active ? 'badge-changed' : 'badge-revoked', user: next.holder, fields: { badge: id } })
}

export const cameraOnline = (site: Site, id: string) => linked(site, id)

/** What a camera recorded between two times, and the stretches in that time for which it has nothing. */
export function footage(site: Site, id: string, from: number, to: number) {
  const camera = site.premises?.cameras[id]
  if (!camera) return { clips: [] as Movement[], gaps: [] as { from: number; to: number }[] }
  const gaps = camera.outages.filter((o) => o.to > from && o.from < to)
  const clips = site.premises!.movements
    .filter((m) => m.area === camera.area && m.time >= from && m.time <= to && !gaps.some((g) => m.time >= g.from && m.time < g.to))
    .sort((a, b) => a.time - b.time)
  return { clips, gaps }
}
