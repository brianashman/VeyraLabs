/** Everything worked by hand in the hall, as data for places/hands: the drive swap and the cage 2 power job. */
import { ROUND } from '../../site/round'
import * as THREE from 'three'
import type { Carried, Item, Mover, V3 } from '../../places/hands'
import { panel } from '../../night/kit'
import { screenMaterial, sign } from '../../night/textures'
import * as power from '../../site/feed'
import { papers } from '../../site/night-notes'
const FAULTY_ID = power.FAULTY
const FAULTY_SERVER = FAILED.server
import { atBay, atShelf, cutTie, label, leadOf, openDoor, plugLead, plugRefusal, pullRisk, slackNote, slide, slideRisk, toBin, FAILED, type Drive, type Hall } from '../../site/hall'
import { BAY, BIN, HEIGHT, JACK, RACK, SHELF, SERVER_IDS, TIE } from './hardware'
import { at as breakerAt, HIGH, KEY, ODD, RIG, RACK as CAGE_RACK, SPARE, TRAY } from './feedroom'
import { CAGE } from './floor'

/** One state for one pair of hands, so what is in them counts in both jobs. */
export type Shift = { drive: Hall; feed: power.Feed; /** The red tag has been tied. */ tagged?: boolean; /** Cage 2 and the file servers have lost both feeds. */ dark?: boolean; /** A feed is over what it can stand. */ warn?: boolean; /** The shift's own clock, when one is running, and what the desk's screen shows. */ now?: number; screen?: { time: string; lines: string[]; trace: [number, number][]; ringing: boolean; board?: import('../../site/night').Board } }
export type Movers = { door?: Mover; gate?: Mover; 'files-01'?: Mover; 'files-02'?: Mover }

const box = (into: THREE.Object3D, w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.2 }))
  mesh.position.set(x, y, z)
  into.add(mesh)
}

/** A drive in its sled, with its label on the face turned to the room. */
const drive = (d: Drive): Carried => ({ name: `the ${d.size} drive (${d.id})`, weight: 'light', model: () => {
  const g = new THREE.Group()
  box(g, 0.18, 0.06, 0.18, d.size === '2 TB' ? 0x7b6a58 : 0x3a4650)
  const text = screenMaterial(sign(d.failed ? `${d.size} · TAGGED` : `${d.size} · NEW`, d.failed ? '#f6d6a8' : '#f4f6f8', '#1b232b', 340, 100, 52), 0.95)
  panel(g, 0.17, 0.05, text, new THREE.Vector3(-0.092, 0, 0), -Math.PI / 2)
  return g
} })
const PARTS = { faulty: 'the failed PS-550A supply', new: 'the spare PS-550A supply', odd: 'the PS-550B supply' }
const supply = (which: 'faulty' | 'new' | 'odd'): Carried => ({ name: PARTS[which], weight: 'medium', model: () => {
  const g = new THREE.Group()
  box(g, 0.2, 0.1, 0.16, which === 'new' ? 0x3f5f7f : which === 'odd' ? 0x3f7f5f : 0x6a4a3a)
  box(g, 0.05, 0.05, 0.012, 0x20262d, 0.05, 0, 0.086)
  return g
} })
const key: Carried = { name: 'the cage 2 key', model: () => {
  const g = new THREE.Group()
  box(g, 0.012, 0.05, 0.05, 0xc9a227, 0, 0.04, 0)
  box(g, 0.012, 0.11, 0.018, 0xc9a227, 0, -0.04, 0)
  return g
} }

/** The key goes in a pocket; a drive or a supply fills the hands. */
export const inHand = ({ drive: d, feed }: Shift): Carried | null => d.hand ? drive(d.hand) : feed.hand ? supply(feed.hand) : null

const FULL = 'Your hands are full.'
const full = (s: Shift) => s.drive.hand || s.feed.hand

export function items(movers: Movers = {}): Item<Shift>[] {
  const hall = (s: Shift, next: Hall): Shift => ({ ...s, drive: next })
  const feed = (s: Shift, next: power.Feed): Shift => ({ ...s, feed: next })
  const out = (s: Shift) => s.drive.out['files-01'] || s.drive.out['files-02']
  // A step that cannot be taken back is asked about once. Using the same thing again soon after does it.
  let armed = '', until = 0
  const sure = (id: string, risk: string | undefined) => {
    if (!risk || armed === id && Date.now() < until) { armed = ''; return }
    armed = id
    until = Date.now() + 15_000
    return risk
  }
  return [
    { id: 'rack-door', name: 'the rack door', verb: 'open', weight: 'medium', at: [RACK.x - 0.47, 1.66, RACK.z], box: [0.06, 0.4, 0.5], mover: movers.door,
      is: (s) => s.drive.door,
      refuse: (s) => s.drive.door && out(s) ? 'Slide the servers back in first.' : undefined,
      use: (s) => hall(s, openDoor(s.drive, !s.drive.door)) },
    ...SERVER_IDS.map((id): Item<Shift> => ({ id, name: `${id} on its rails`, verb: 'slide', weight: 'heavy', at: [RACK.x - 0.42, HEIGHT[id] + 0.1, RACK.z], box: [0.1, 0.09, 0.4], mover: movers[id],
      is: (s) => s.drive.out[id], shown: (s) => s.drive.door,
      refuse: (s) => sure(`rails-${id}`, slideRisk(s.drive, id)),
      // Only files-02 has a lead that matters, and it is said before the server is slid out.
      say: id === FAULTY_SERVER ? (s) => s.drive.out[id] ? `Slide ${id} back in` : `Slide out ${id} · ${slackNote(s.drive)}` : undefined,
      use: (s) => hall(s, slide(s.drive, id)) })),
    { id: 'tie', name: 'the cable tie', verb: 'press', at: TIE, box: [0.1, 0.1, 0.12],
      shown: (s) => s.drive.door && leadOf(s.drive).tied, say: () => 'Cut the tie holding the network lead of files-02',
      use: (s) => hall(s, cutTie(s.drive)) },
    { id: 'net-lead', name: 'the network lead of files-02', verb: 'plug', at: JACK, box: [0.1, 0.08, 0.12],
      is: (s) => leadOf(s.drive).in, shown: (s) => s.drive.door && !leadOf(s.drive).in,
      refuse: (s) => plugRefusal(s.drive),
      use: (s) => hall(s, plugLead(s.drive)) },
    ...SERVER_IDS.flatMap((id) => [0, 1, 2, 3].map((bay): Item<Shift> => {
      const there = (s: Shift) => s.drive.bays[id][bay]
      const where = `${id} bay ${bay + 1}`
      return { id: `${id}-${bay}`, name: where, verb: 'take', at: BAY(id, bay), box: [0.05, 0.06, 0.1],
        shown: (s) => s.drive.door && s.drive.out[id],
        say: (s) => there(s) ? `Pull the drive in ${where}${there(s)!.failed ? ' (red light)' : ''}` : s.drive.hand ? `Push your ${s.drive.hand.size} drive into ${where}` : `${where}: empty`,
        refuse: (s) => there(s) ? (full(s) ? FULL : sure(`${id}-${bay}`, pullRisk(s.drive, id, bay))) : s.drive.hand ? undefined : 'You have no drive to put in.',
        use: (s) => hall(s, atBay(s.drive, id, bay, s.now ?? Date.now())) }
    })),
    ...[0, 1, 2].map((n): Item<Shift> => ({ id: `shelf-${n}`, name: 'the shelf', verb: 'take', at: SHELF(n), box: [0.22, 0.16, 0.3], rest: [11.28, SHELF(n)[1] - 0.03, SHELF(n)[2]],
      holds: (s) => s.drive.shelf[n] ? drive(s.drive.shelf[n]!) : null,
      shown: (s) => !!(s.drive.shelf[n] || s.drive.hand),
      say: (s) => s.drive.shelf[n] ? `Take: ${label(s.drive.shelf[n]!)}` : `Put your ${s.drive.hand?.size} drive on the shelf`,
      refuse: (s) => s.drive.shelf[n] && full(s) ? FULL : undefined,
      use: (s) => hall(s, atShelf(s.drive, n)) })),
    { id: 'bin', name: 'the returns bin', verb: 'put', at: [BIN[0], 0.32, BIN[2]], box: [0.57, 0.26, 0.42],
      say: (s) => s.drive.hand ? `Drop the ${s.drive.hand.size} drive in the returns bin` : 'Returns bin for drives',
      refuse: (s) => s.drive.hand ? undefined : 'You have no drive to return.',
      use: (s) => hall(s, toBin(s.drive)) },

    { id: 'key', name: 'the cage key', verb: 'take', at: [KEY[0] - 0.03, 1.35, KEY[2]], box: [0.08, 0.3, 0.3], rest: [KEY[0] - 0.02, 1.36, KEY[2]],
      holds: (s) => s.feed.key ? null : key,
      say: (s) => s.feed.key ? 'Hang the cage key back up' : 'Take the cage 2 key',
      refuse: (s) => s.feed.gate ? 'Lock the cage first.' : undefined,
      use: (s) => feed(s, power.takeKey(s.feed)) },
    { id: 'gate', name: 'the cage gate', verb: 'open', weight: 'heavy', at: [CAGE.x, 1.2, CAGE.z], box: [CAGE.gate - 0.1, 0.5, 0.1], mover: movers.gate,
      is: (s) => s.feed.gate,
      say: (s) => !s.feed.key ? 'Cage 2 gate' : s.feed.gate ? 'Close and lock the gate' : 'Unlock and open the gate',
      refuse: (s) => s.feed.key ? undefined : 'Locked. The key hangs in the control room.',
      use: (s) => feed(s, power.gate(s.feed)) },
    ...power.BREAKERS.map((id): Item<Shift> => ({ id: `breaker-${id}`, name: `breaker ${id}`, verb: 'turn', at: breakerAt(id), box: [0.12, 0.26, 0.18],
      say: (s) => `Breaker ${id}: ${s.feed.breakers[id] === 'tripped' ? 'tripped, push it fully off' : s.feed.breakers[id] === 'on' ? 'switch it off' : 'switch it on'}`,
      refuse: (s) => sure(`breaker-${id}`, power.cutRisk(s.feed, power.throwBreaker(s.feed, id))),
      use: (s) => feed(s, power.throwBreaker(s.feed, id)) })),
    ...power.SERVERS.flatMap((server) => (['a', 'b'] as const).map((side): Item<Shift> => {
      const x = CAGE_RACK.x + (side === 'a' ? -0.17 : 0.17)
      const at: V3 = [x + 0.02, HIGH[server] + 0.08, CAGE_RACK.z + 0.417]
      return { id: `${server}-${side}`, name: `${server} cord ${side.toUpperCase()}`, verb: 'plug', at, box: [0.08, 0.06, 0.06],
        is: (s) => s.feed.cords[side][server], shown: (s) => s.feed.gate,
        say: (s) => s.feed.cords[side][server] ? `Unplug ${server}, cord ${side.toUpperCase()} (supply lamp ${power.fed(s.feed, side, server) ? 'green' : 'dark'})` : `Plug in ${server}, cord ${side.toUpperCase()}`,
        refuse: (s) => sure(`${server}-${side}`, power.cutRisk(s.feed, power.cord(s.feed, side, server))),
        use: (s) => feed(s, power.cord(s.feed, side, server)) }
    })),
    { id: 'supply', name: 'supply B', verb: 'take', weight: 'medium', at: [CAGE_RACK.x + 0.17, HIGH[power.FAULTY] + 0.13, CAGE_RACK.z + 0.37], box: [0.18, 0.07, 0.04],
      shown: (s) => s.feed.gate,
      say: (s) => s.feed.cords.b[power.FAULTY] ? `${power.FAULTY} supply B: ${s.feed.supply === 'faulty' ? 'PS-550A, amber lamp, smells burnt' : s.feed.supply === 'odd' ? 'PS-550B, lamp dark' : 'PS-550A, lamp dark, nothing wrong to see'}`
        : s.feed.supply !== 'none' ? `Pull supply B out of ${power.FAULTY}` : s.feed.hand ? `Slide ${inHand(s)!.name} into ${power.FAULTY}` : 'Empty supply slot',
      refuse: (s) => s.feed.cords.b[power.FAULTY] ? 'Unplug its cord first: the supply is live.'
        : s.feed.supply !== 'none' ? (full(s) ? FULL : undefined) : s.feed.hand ? undefined : 'You have no supply to put in.',
      use: (s) => feed(s, power.supplySlot(s.feed)) },
    { id: 'spare', name: 'the spare supply', verb: 'take', weight: 'medium', at: [SPARE[0], 0.97, SPARE[2]], box: [0.26, 0.16, 0.22], rest: [SPARE[0], SPARE[1] + 0.05, SPARE[2]],
      holds: (s) => s.feed.spare ? supply('new') : null,
      shown: (s) => s.feed.spare || s.feed.hand === 'new',
      say: (s) => s.feed.spare ? 'Take the spare supply, part PS-550A' : 'Put the spare supply back',
      refuse: (s) => s.feed.spare && full(s) ? FULL : undefined,
      use: (s) => feed(s, power.takeSpare(s.feed)) },
    { id: 'odd', name: 'the second supply', verb: 'take', weight: 'medium', at: [ODD[0], 0.97, ODD[2]], box: [0.2, 0.16, 0.2], rest: [ODD[0], ODD[1] + 0.05, ODD[2]],
      holds: (s) => s.feed.odd ? supply('odd') : null,
      shown: (s) => s.feed.odd === true || s.feed.hand === 'odd',
      say: (s) => s.feed.odd ? 'Take the supply stickered "spare for the shop", part PS-550B' : 'Put it back',
      refuse: (s) => s.feed.odd && full(s) ? FULL : undefined,
      use: (s) => feed(s, power.takeOdd(s.feed)) },
    { id: 'rig', name: 'the test rig', verb: 'plug', at: [RIG[0], 0.2, RIG[2]], box: [0.36, 0.3, 0.3],
      is: (s) => !!s.feed.rig, shown: (s) => s.feed.gate && s.feed.rig !== undefined,
      say: (s) => s.feed.rig ? 'Unplug the test rig: it is on feed B, drawing 3 kW' : 'Plug the test rig back in',
      use: (s) => feed(s, power.unplugRig(s.feed)) },
    // The night round's readings: looked at, never changed.
    ...([
      ['ups1', 'the UPS 1 panel', [-12.03, 1.45, -20.3], [0.5, 0.4, 0.2], ROUND[0].shows],
      ['ups2', 'the UPS 2 panel', [-10.53, 1.45, -20.3], [0.5, 0.4, 0.2], ROUND[1].shows],
      ['cell', 'the battery rack', [-8.43, 1.2, -20.4], [1.4, 1.5, 0.2], ROUND[2].shows],
    ] as const).map(([id, name, pos, box, shows]): Item<Shift> => ({ id, name, verb: 'look', at: [...pos], box: [...box],
      shown: (s) => s.now !== undefined, say: () => `Read ${name}`, refuse: () => shows, use: (s) => s })),
    { id: 'label-supply', name: 'the label in shop-02', verb: 'look', at: [CAGE_RACK.x + 0.12, HIGH['shop-02'] + 0.1, CAGE_RACK.z + 0.35], box: [0.16, 0.08, 0.1],
      shown: (s) => s.now !== undefined && s.feed.gate, say: () => 'Read the part number of the supply in shop-02',
      refuse: (s) => s.feed.supply === 'none' ? 'The slot is empty.' : `Label: ${s.feed.supply === 'odd' ? 'PS-550B' : 'PS-550A'}`, use: (s) => s },
    { id: 'label-drive', name: 'the drive in the returns bin', verb: 'look', at: [BIN[0], BIN[1] + 0.35, BIN[2]], box: [0.3, 0.16, 0.3],
      shown: (s) => s.now !== undefined && s.drive.bin.length > 0 && !s.drive.hand, say: () => 'Read the serial on the returned drive',
      refuse: () => 'Label: serial f2-3', use: (s) => s },
    { id: 'phone', name: 'the desk phone', verb: 'press', at: [7.4, 0.83, 4.15], box: [0.28, 0.16, 0.24],
      shown: (s) => s.now !== undefined, say: (s) => s.screen?.ringing ? 'Answer the phone' : 'The desk phone',
      refuse: (s) => s.screen?.ringing ? undefined : 'Nobody is on the line.', use: (s) => s },
    // The paper notes lying about, readable only during a shift.
    ...papers('supply').map((p): Item<Shift> => ({ id: p.id, name: p.name, verb: 'look', at: p.at, box: p.flat ? [0.24, 0.08, 0.2] : p.turn % Math.PI ? [0.06, 0.24, 0.3] : [0.3, 0.24, 0.06],
      shown: (s) => s.now !== undefined, say: () => `Read ${p.name}`, use: (s) => s })),
    // A red tag for whichever lead turned out to be the bad one.
    { id: 'tag', name: 'the bad lead', verb: 'put', at: [CAGE_RACK.x + 0.3, 0.42, CAGE_RACK.z + 0.42], box: [0.16, 0.16, 0.16],
      shown: (s) => s.now !== undefined && s.feed.gate && (s.feed.rig === false || !s.feed.cords.b[FAULTY_ID]), say: () => 'Tie a red tag on the lead you pulled', use: (s) => ({ ...s, tagged: true }) },
    { id: 'tray', name: 'the returns tray', verb: 'put', weight: 'medium', at: [TRAY[0], 0.96, TRAY[2]], box: [0.34, 0.14, 0.26], rest: [TRAY[0], TRAY[1] + 0.062, TRAY[2]],
      holds: (s) => s.feed.returned ? supply('faulty') : null,
      say: (s) => s.feed.hand === 'faulty' ? 'Put the failed supply in the returns tray' : 'Returns tray for failed supplies',
      refuse: (s) => s.feed.hand === 'faulty' ? undefined : 'Nothing in your hands belongs here.',
      use: (s) => feed(s, power.giveBack(s.feed)) },
  ]
}
