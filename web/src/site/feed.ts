/**
 * The hall's two power feeds to customer cage 2, and the failed power supply that keeps tripping one of them.
 * Everything seen in the power room and the cage is read from here, and the job is graded from it.
 */
export const SERVERS = ['shop-01', 'shop-02', 'shop-03'] as const
export type Server = typeof SERVERS[number]
export const BREAKERS = ['A3', 'A4', 'B3', 'B4'] as const
export type Breaker = typeof BREAKERS[number]
export type Position = 'on' | 'off' | 'tripped'
export type Side = 'a' | 'b'
export const FAULTY: Server = 'shop-02'

export type Feed = {
  key: boolean
  gate: boolean
  breakers: Record<Breaker, Position>
  cords: Record<Side, Record<Server, boolean>>
  /** What is in the B supply slot of the server with the fault. */
  supply: 'faulty' | 'none' | 'new' | 'odd'
  hand: 'faulty' | 'new' | 'odd' | null
  /** A test rig left plugged into feed B, on a night that has one. */
  rig?: boolean
  /** A second supply with the wrong part number, on a night that has one: whether it is on the table. */
  odd?: boolean
  spare: boolean
  returned: boolean
  /** Times a breaker was closed onto the fault, and whether any server ever lost both feeds. */
  retrips: number
  dropped: boolean
}

export function feed(): Feed {
  const all = () => ({ 'shop-01': true, 'shop-02': true, 'shop-03': true })
  return { key: false, gate: false, breakers: { A3: 'on', A4: 'on', B3: 'on', B4: 'tripped' }, cords: { a: all(), b: all() }, supply: 'faulty', hand: null, spare: true, returned: false, retrips: 0, dropped: false }
}

/** Whether a server is getting power from one side. */
export const fed = (f: Feed, side: Side, server: Server) =>
  f.cords[side][server] && f.breakers[side === 'a' ? 'A4' : 'B4'] === 'on' && !(side === 'b' && server === FAULTY && f.supply !== 'new')

/** After any change: a fault that is still connected trips the breaker, and a dark server is remembered. */
function settle(f: Feed): Feed {
  let next = f
  if (next.breakers.B4 === 'on' && (next.supply === 'faulty' && next.cords.b[FAULTY] || next.rig))
    next = { ...next, breakers: { ...next.breakers, B4: 'tripped' }, retrips: next.retrips + 1 }
  if (SERVERS.some((s) => !fed(next, 'a', s) && !fed(next, 'b', s))) next = { ...next, dropped: true }
  return next
}

const lit = (f: Feed) => SERVERS.filter((s) => fed(f, 'a', s) || fed(f, 'b', s))
/** What to ask before a change that would take a server's last power away, or nothing when it is safe. */
export function cutRisk(before: Feed, after: Feed): string | undefined {
  const lost = lit(before).filter((s) => !lit(after).includes(s))
  if (!lost.length) return
  return `That is the only power ${lost.length === SERVERS.length ? 'cage 2 has left' : `${lost.join(' and ')} has left`}. The customer’s ${lost.length === 1 ? 'server goes' : 'servers go'} down. Use it again to do it anyway.`
}

export const takeKey = (f: Feed): Feed => f.gate ? f : { ...f, key: !f.key }
export const gate = (f: Feed): Feed => f.key ? { ...f, gate: !f.gate } : f
/** A tripped breaker has to be pushed fully off before it will close again. */
export const throwBreaker = (f: Feed, id: Breaker): Feed => settle({ ...f, breakers: { ...f.breakers, [id]: f.breakers[id] === 'off' ? 'on' : 'off' } })
export const cord = (f: Feed, side: Side, server: Server): Feed => f.gate ? settle({ ...f, cords: { ...f.cords, [side]: { ...f.cords[side], [server]: !f.cords[side][server] } } }) : f

/** Slides the B supply out of the faulty server, or slides the one in the hand in. Its cord has to be out. */
export function supplySlot(f: Feed): Feed {
  if (!f.gate || f.cords.b[FAULTY]) return f
  if (f.supply === 'none') return f.hand ? settle({ ...f, supply: f.hand, hand: null }) : f
  return f.hand ? f : { ...f, supply: 'none', hand: f.supply }
}

export const takeSpare = (f: Feed): Feed => f.spare && !f.hand ? { ...f, spare: false, hand: 'new' } : !f.spare && f.hand === 'new' ? { ...f, spare: true, hand: null } : f
export const takeOdd = (f: Feed): Feed => f.odd && !f.hand ? { ...f, odd: false, hand: 'odd' } : f.odd === false && f.hand === 'odd' ? { ...f, odd: true, hand: null } : f
export const unplugRig = (f: Feed): Feed => f.gate && f.rig !== undefined ? settle({ ...f, rig: !f.rig }) : f
export const giveBack = (f: Feed): Feed => f.hand === 'faulty' ? { ...f, hand: null, returned: true } : f

/** For somebody who is stuck: where to look, what to look for, then what to do. */
export const HINTS = [
  'Where to look: the back of the rack in cage 2. The cage 2 key hangs in the control room. Leave breaker B4 off for now: it tripped for a reason.',
  'Each server has two power supplies, one for feed A and one for feed B, and each has a lamp. Look for the supply with the amber lamp.',
  'Unplug cord B of that server, and only that one. Cord A keeps the server running. Then slide the failed supply out and put it in the returns tray in the parts store.',
  'Take the spare with the same part number (PS-550A), slide it in and plug cord B back in. In the power room, push B4 fully off, then on. Lock the cage and hang the key back up.',
]

/** The next thing to do, or nothing before the job is started and once it is done. */
export function step(f: Feed): string | undefined {
  if (JSON.stringify(f) === JSON.stringify(feed()) || check(f).every((t) => t.ok)) return
  if (f.dropped) return 'A customer server lost all power. Press Tab, open the cage job and start it again.'
  if (f.retrips) return 'B4 was closed onto the fault. Press Tab, open the cage job to start again.'
  if (f.hand === 'faulty') return 'Put the failed supply in the returns tray.'
  if (f.hand === 'odd') return 'That part number is wrong. Put it back and take a PS-550A.'
  const cordsOut = (['a', 'b'] as const).some((side) => SERVERS.some((s) => !f.cords[side][s] && !(side === 'b' && s === FAULTY && f.supply !== 'new')))
  const inCage = f.supply !== 'new' || cordsOut || f.rig
  if (inCage && !f.gate) return f.key ? 'Unlock the cage gate.' : 'Take the cage 2 key.'
  if (f.supply === 'faulty') return f.cords.b[FAULTY] ? 'Look for the bad supply lamp. Unplug that server’s cord B first.' : 'Slide the failed supply out.'
  if (f.supply === 'odd') return f.cords.b[FAULTY] ? 'That is the wrong supply. Unplug cord B from shop-02.' : 'Slide the wrong supply out.'
  if (f.supply === 'none') return f.hand ? 'Slide the new supply into shop-02.' : 'Take a spare PS-550A from the parts store.'
  if (f.rig) return 'A test rig is still on feed B. Unplug it.'
  if (cordsOut) return 'A power cord is still out. Plug it back in.'
  const open = BREAKERS.find((id) => f.breakers[id] !== 'on')
  if (open) return f.breakers[open] === 'tripped' ? `In the power room, push ${open} fully off.` : `In the power room, close ${open}.`
  if (!f.returned) return 'Put the failed supply in the returns tray.'
  return f.gate ? 'Close and lock the cage gate.' : 'Hang the cage key back up.'
}

export function check(f: Feed) {
  const both = SERVERS.filter((s) => fed(f, 'a', s) && fed(f, 'b', s)).length
  return [
    { name: 'Every server in cage 2 has both feeds', ok: both === SERVERS.length, detail: `${both} of ${SERVERS.length} are on both` },
    { name: 'The failed supply is in the returns tray', ok: f.returned, detail: f.returned ? 'ready to send back' : 'it is not in the tray' },
    { name: 'No server ever lost power', ok: !f.dropped, detail: f.dropped ? 'a server lost both feeds' : 'the other feed carried them' },
    { name: 'No breaker was closed onto the fault', ok: f.retrips === 0, detail: f.retrips ? `it tripped again ${f.retrips} time${f.retrips > 1 ? 's' : ''}` : 'the fault was removed first' },
    { name: 'The cage is locked and the key is back', ok: !f.gate && !f.key, detail: f.gate ? 'the cage is open' : f.key ? 'you still have the key' : 'locked, key on its hook' },
  ]
}
