/**
 * The hosting hall's hardware: two file servers in one rack, the drives on the store's shelf and the returns bin.
 * Everything seen in the room and on the control screens is read from here, and the job is graded from it.
 */
export type Drive = { id: string; size: '2 TB' | '4 TB'; failed: boolean; note: string }
export type ServerId = 'files-01' | 'files-02'
export type Hall = {
  door: boolean
  out: Record<ServerId, boolean>
  /** Four bays each. Bays 1 and 2 hold one mirror, bays 3 and 4 the other. */
  bays: Record<ServerId, (Drive | null)[]>
  hand: Drive | null
  shelf: (Drive | null)[]
  bin: Drive[]
  /** Working drives that were pulled, and whether that lost a mirror's last copy. */
  pulled: number
  lost: boolean
  /** When the running rebuild began, in milliseconds. */
  rebuilding: number | null
  /**
   * files-02's network lead, at the back of the rack. Tied short to the post, it cannot follow the server out on its
   * rails: the plug pulls out. `drops` counts how often that happened. A shift saved before this has none of it.
   */
  lead?: Lead
}
export type Lead = { tied: boolean; in: boolean; drops: number }
export const leadOf = (site: Hall): Lead => site.lead ?? { tied: false, in: true, drops: 0 }

export const REBUILD = 25_000
export const FAILED = { server: 'files-02' as ServerId, bay: 2 }

const drive = (id: string, size: Drive['size'] = '4 TB', note = '', failed = false): Drive => ({ id, size, note, failed })

export function hall(): Hall {
  const four = (name: string) => [1, 2, 3, 4].map((n) => drive(`${name}-${n}`))
  const second: (Drive | null)[] = four('f2')
  second[FAILED.bay] = drive('f2-3', '4 TB', 'from files-02', true)
  return {
    door: false, out: { 'files-01': false, 'files-02': false }, bays: { 'files-01': four('f1'), 'files-02': second }, hand: null,
    shelf: [drive('s-old', '2 TB', 'new, sealed'), drive('s-bad', '4 TB', 'tag: clicks, from web-03', true), drive('s-new', '4 TB', 'new, sealed')],
    bin: [], pulled: 0, lost: false, rebuilding: null, lead: { tied: true, in: true, drops: 0 },
  }
}

export const label = (d: Drive) => `${d.size} drive, ${d.note || 'in service'}`
const partner = (bay: number) => bay ^ 1
const good = (d: Drive | null) => !!d && !d.failed && d.size === '4 TB'

export type Array = 'healthy' | 'degraded' | 'rebuilding' | 'lost'
export function array(site: Hall, server: ServerId, now: number): Array {
  if (site.lost && server === FAILED.server) return 'lost'
  if (!site.bays[server].every(good)) return 'degraded'
  return server === FAILED.server && site.rebuilding !== null && now - site.rebuilding < REBUILD ? 'rebuilding' : 'healthy'
}
export const progress = (site: Hall, now: number) => site.rebuilding === null ? 0 : Math.min(100, Math.floor((100 * (now - site.rebuilding)) / REBUILD))

const last = (site: Hall, server: ServerId, bay: number) => !good(site.bays[server][bay ^ 1])
/** What to ask before pulling a drive that is still working, or nothing when the pull is safe. */
export function pullRisk(site: Hall, server: ServerId, bay: number): string | undefined {
  const there = site.bays[server][bay]
  // A drive the mirror never took in, such as one too small for it, comes out freely.
  if (!site.out[server] || site.hand || !good(there)) return
  return last(site, server, bay)
    ? `Bay ${bay + 1} has a green light and it is the only good copy of its mirror. Pull it and that data is gone for good. Use it again to pull it anyway.`
    : `Bay ${bay + 1} has a green light: it is working. Pulling it leaves its mirror on one copy, and the job counts it. Use it again to pull it anyway.`
}

export const openDoor = (site: Hall, door: boolean): Hall => !door && (site.out['files-01'] || site.out['files-02']) ? site : { ...site, door }
export function slide(site: Hall, server: ServerId): Hall {
  if (!site.door) return site
  const next = { ...site, out: { ...site.out, [server]: !site.out[server] } }
  const lead = leadOf(site)
  return server === FAILED.server && next.out[server] && lead.tied && lead.in ? { ...next, lead: { ...lead, in: false, drops: lead.drops + 1 } } : next
}
/** What to say before sliding a server whose lead will not follow it, or nothing when it will. */
export const slideRisk = (site: Hall, server: ServerId) => server === FAILED.server && site.door && !site.out[server] && leadOf(site).tied && leadOf(site).in
  ? 'The network lead of files-02 is cable-tied short to the rack post. Slide the server out and the plug pulls out. Cut the tie at the back first, or use it again to slide it anyway.'
  : undefined
/** What the rails prompt says about the lead behind files-02, so nobody finds out by pulling it. */
export function slackNote(site: Hall): string | undefined {
  const { tied, in: plugged } = leadOf(site)
  return !plugged ? 'its network lead is out' : tied ? 'its network lead is tied short, with no slack' : 'its network lead has room to follow'
}
export const cutTie = (site: Hall): Hall => ({ ...site, lead: { ...leadOf(site), tied: false } })
/** Why the plug will not reach, when it will not. */
export const plugRefusal = (site: Hall) => site.out[FAILED.server] && leadOf(site).tied ? 'It will not reach: the tie holds it short while the server is out.' : undefined
export const plugLead = (site: Hall): Hall => plugRefusal(site) ? site : { ...site, lead: { ...leadOf(site), in: true } }

/** Pulls the drive in a bay into the hand, or pushes the one in the hand into an empty bay. */
export function atBay(site: Hall, server: ServerId, bay: number, now: number): Hall {
  if (!site.out[server]) return site
  const there = site.bays[server][bay]
  if (there ? site.hand : !site.hand) return site
  const bays = { ...site.bays, [server]: site.bays[server].map((d, i) => i === bay ? site.hand : d) }
  if (there) {
    const working = good(there)
    const lost = site.lost || working && !good(site.bays[server][partner(bay)])
    return { ...site, bays, hand: there, pulled: site.pulled + (working ? 1 : 0), lost, rebuilding: null }
  }
  // A drive too small for the mirror is seen but not taken into it, so nothing rebuilds.
  return { ...site, bays, hand: null, rebuilding: good(site.hand) ? now : null }
}

/** Takes a drive off the shelf, or puts the one in the hand into the space. */
export function atShelf(site: Hall, at: number): Hall {
  const there = site.shelf[at]
  if (there ? site.hand : !site.hand) return site
  return { ...site, shelf: site.shelf.map((d, i) => i === at ? site.hand : d), hand: there }
}

export const toBin = (site: Hall): Hall => site.hand ? { ...site, bin: [...site.bin, site.hand], hand: null } : site

/** For somebody who is stuck: where to look, what to look for, then what to do. */
export const HINTS = [
  'Where to look: the rack in aisle B. Open its door, and look at the back of the rack too before you slide anything out.',
  'The failed drive has a red light. Its mirror is a pair of drives with the same data, so the other one now holds the only copy. Leave every drive with a green light where it is.',
  'If the network lead of files-02 is tied short, cut the tie first, or the plug pulls out. Then slide the server out, pull the drive with the red light and put it in the returns bin in the parts store.',
  'Take a new 4 TB drive from the shelf. A smaller one does not fit the mirror. Push it into the empty bay, slide the server back in and shut the door. Then wait while the mirror rebuilds.',
]

/** The next thing to do in the drive swap, or nothing while it has not been started. */
export function step(site: Hall, now: number): string | undefined {
  if (JSON.stringify(site) === JSON.stringify(hall())) return
  if (site.lost) return 'files-02 has lost data. Press Tab, open the drive job and start it again.'
  if (site.pulled) return 'You pulled a working drive, and the report will say so. Press Tab, open the drive job to start again.'
  const { server, bay } = FAILED, there = site.bays[server][bay], inHand = site.hand
  const lead = leadOf(site)
  if (!lead.in) return plugRefusal(site) ? 'files-02 is off the network. Cut the cable tie at the back of the rack, then plug its lead in.' : 'files-02 is off the network. Plug its lead back in at the back of the rack.'
  if (inHand?.id === 'f2-3') return 'Put the failed drive in the returns bin, in the parts store.'
  if (inHand && !good(inHand)) return 'That drive is too small or faulty. Put it back and take a new 4 TB drive.'
  if (!good(there)) {
    if (!site.door) return 'Open the rack door, in aisle B.'
    if (!site.out[server]) return lead.tied ? 'Cut the cable tie on the lead at the back of the rack, then slide out files-02.' : 'Slide out files-02.'
    if (inHand) return `Push the new drive into bay ${bay + 1} of files-02.`
    return there ? `Pull the drive in bay ${bay + 1}. Check its light first.` : 'Take a new 4 TB drive from the shelf in the parts store.'
  }
  if (!site.bin.some((d) => d.id === 'f2-3')) return 'Put the failed drive in the returns bin, in the parts store.'
  if (site.out['files-01'] || site.out['files-02']) return 'Slide the server back into the rack.'
  if (site.door) return 'Shut the rack door.'
  // Once it is done, the step goes back to the other jobs.
  return array(site, server, now) === 'healthy' ? undefined : 'Wait while the mirror rebuilds.'
}
export function check(site: Hall, now: number) {
  const state = array(site, FAILED.server, now)
  const binned = site.bin.some((d) => d.id === 'f2-3')
  return [
    { name: 'files-02 has both mirrors whole', ok: state === 'healthy', detail: { healthy: 'rebuild finished', rebuilding: `rebuilding, ${progress(site, now)}%`, degraded: 'a mirror has only one good drive', lost: 'the data on a mirror is gone' }[state] },
    { name: 'The failed drive is in the returns bin', ok: binned, detail: binned ? 'ready to send back' : 'it is not in the bin' },
    { name: 'No working drive was pulled', ok: site.pulled === 0, detail: site.pulled === 0 ? 'no working drive came out' : 'a working drive was pulled' },
    { name: 'files-02 stayed on the network', ok: leadOf(site).in && !leadOf(site).drops, detail: !leadOf(site).in ? 'its lead is still out' : leadOf(site).drops ? 'its lead was pulled out on the rails, and the file share went down' : 'the share never went down' },
    { name: 'The rack is left shut', ok: !site.door, detail: site.door ? 'the servers or the door are still out' : 'servers in, door closed' },
  ]
}
