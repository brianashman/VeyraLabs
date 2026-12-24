/** What can be worked for the power job: the breakers, the key, the cage and its servers, and the spare supply. */
import * as THREE from 'three'
import type { Kit } from '../../night/kit'
import { panel } from '../../night/kit'
import { screenMaterial, sign } from '../../night/textures'
import * as props from '../dataprops'
import { BREAKERS, fed, FAULTY, SERVERS, type Breaker, type Feed, type Server, type Side } from '../../site/feed'
import { CAGE } from './floor'

export type Thing =
  | { is: 'key' } | { is: 'gate' } | { is: 'breaker'; id: Breaker } | { is: 'cord'; side: Side; server: Server }
  | { is: 'supply' } | { is: 'spare' } | { is: 'tray' }
export type Spot = { at: [number, number, number]; box: [number, number, number]; name: string; thing: Thing }

/** What to say when a thing is aimed at. */
export function words(thing: Thing, f: Feed): string {
  if (thing.is === 'key') return f.key ? (f.gate ? 'Cage key: lock the cage first' : 'Hang the cage key back up') : 'Take the cage key'
  if (thing.is === 'gate') return !f.key ? 'Cage 2 gate: locked, the key is in the control room' : f.gate ? 'Close and lock the gate' : 'Unlock and open the gate'
  if (thing.is === 'breaker') return `Breaker ${thing.id}: ${f.breakers[thing.id] === 'tripped' ? 'tripped, push it fully off' : f.breakers[thing.id] === 'on' ? 'on, switch it off' : 'off, switch it on'}`
  if (thing.is === 'cord') return `${f.cords[thing.side][thing.server] ? 'Unplug' : 'Plug in'} ${thing.server}, cord ${thing.side.toUpperCase()}${f.cords[thing.side][thing.server] ? (fed(f, thing.side, thing.server) ? ' (supply lamp green)' : ' (supply lamp dark)') : ''}`
  if (thing.is === 'supply') {
    if (f.cords.b[FAULTY]) return `${FAULTY} supply B: ${f.supply === 'faulty' ? 'amber lamp, smells burnt. Unplug its cord before pulling it' : 'in'}`
    if (f.supply === 'none') return f.hand ? `Slide the ${f.hand} supply into ${FAULTY}` : 'Empty supply slot'
    return f.hand ? 'Your hands are full' : `Pull supply B out of ${FAULTY}`
  }
  if (thing.is === 'spare') return f.spare ? (f.hand ? 'Spare supply: your hands are full' : 'Take the spare power supply') : f.hand === 'new' ? 'Put the spare supply back' : 'Where the spare supply was'
  return f.hand === 'faulty' ? 'Put the failed supply in the returns tray' : 'Returns tray for failed supplies'
}

const BOARD = { x: -12.93, A: -18.1, B: -15.9 }
const at = (id: Breaker): [number, number, number] => [BOARD.x + 0.13, 1.35, BOARD[id[0] as 'A' | 'B'] + (id[1] === '3' ? 0.35 : -0.35)]
const RACK = { x: CAGE.x - 0.15, z: CAGE.z - 1.7 }
const HIGH: Record<Server, number> = { 'shop-01': 1.42, 'shop-02': 1.08, 'shop-03': 0.74 }
const KEY: [number, number, number] = [7.9, 1.35, 4.5]
const SPARE: [number, number, number] = [9.35, 0.91, -1.66]
const TRAY: [number, number, number] = [8.75, 0.91, -1.66]

/** The fixed parts go into the kit; call `add` once the kit is built. */
export function fixtures(kit: Kit) {
  // Two distribution boards on the power room's west wall.
  for (const s of ['A', 'B'] as const) {
    kit.box(BOARD.x + 0.06, 0.5, BOARD[s], 0.12, 1.6, 1.5, 0xc4ccd3, { surface: 'satin' })
    kit.box(BOARD.x + 0.123, 1.08, BOARD[s], 0.006, 0.54, 1.3, 0x46535f, { surface: 'metal' })
    kit.box(BOARD.x + 0.06, 2.1, BOARD[s], 0.08, 0.7, 0.08, 0x8a98a5, { surface: 'metal' })
  }
  // The open rack in cage 2, seen from behind: three servers with two supplies each.
  for (const s of [-0.29, 0.29]) kit.box(RACK.x + s, 0, RACK.z, 0.025, 2.2, 0.9, 0x59646f, { surface: 'metal' })
  for (const y of [0, 2.15]) kit.box(RACK.x, y, RACK.z, 0.6, 0.05, 0.9, 0x59646f, { surface: 'metal' })
  for (const server of SERVERS) {
    const y = HIGH[server]
    kit.box(RACK.x, y, RACK.z + 0.05, 0.578, 0.2, 0.62, 0xc4ccd3, { surface: 'metal' })
    for (const s of [-1, 1]) kit.box(RACK.x + s * 0.17, y + 0.035, RACK.z + 0.363, 0.18, 0.13, 0.008, 0x2a343d, { surface: 'metal' })
  }
  // A scorch above the failing supply.
  kit.box(RACK.x + 0.17, HIGH[FAULTY] + 0.168, RACK.z + 0.366, 0.12, 0.024, 0.004, 0x1c1410)
  // The two feeds drop from the tray to a strip at each side.
  for (const [s, c] of [[-1, 0x2f7ec8], [1, 0xe07b24]] as const) {
    kit.box(RACK.x + s * 0.262, 0.4, RACK.z + 0.4, 0.028, 1.5, 0.05, c, { surface: 'satin' })
    kit.box(RACK.x + s * 0.262, 1.9, RACK.z + 0.4, 0.02, 0.25, 0.02, c, { surface: 'satin' })
  }
  // The key board in the control room, and the returns tray and spare on the parts store's table.
  kit.box(KEY[0] + 0.015, 1.22, KEY[2], 0.03, 0.3, 0.34, 0x46535f, { surface: 'satin' })
  kit.box(KEY[0] - 0.012, 1.42, KEY[2], 0.024, 0.012, 0.012, 0x8a98a5, { surface: 'metal' })
  kit.box(TRAY[0], 0.91, TRAY[2], 0.34, 0.012, 0.26, 0xc23b32, { surface: 'satin' })
}

export function add(scene: THREE.Scene) {
  const flat = (w: number, h: number, text: string, back: string, ink: string, x: number, y: number, z: number, turn = 0) =>
    panel(scene, w, h, screenMaterial(sign(text, back, ink, Math.round(w * 500), Math.round(h * 500), Math.round(h * 300)), 0.95), new THREE.Vector3(x, y, z), turn)
  const box = (w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0, into: THREE.Object3D = scene, glow = false) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), glow ? new THREE.MeshBasicMaterial({ color }) : new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.2 }))
    mesh.position.set(x, y, z)
    into.add(mesh)
    return mesh
  }
  for (const s of ['A', 'B'] as const) {
    flat(0.9, 0.2, `BOARD ${s} · FEED ${s}`, s === 'A' ? '#1d5d85' : '#9a4d0d', '#fff4e6', BOARD.x + 0.125, 1.9, BOARD[s], Math.PI / 2)
    flat(1.2, 0.16, `${s}3 CAGE 1      ${s}4 CAGE 2`, '#f4f6f8', '#1b232b', BOARD.x + 0.125, 0.86, BOARD[s], Math.PI / 2)
  }
  const levers = BREAKERS.map((id) => {
    const [x, y, z] = at(id)
    box(0.05, 0.22, 0.14, 0x20262d, x - 0.03, y, z)
    const lever = box(0.05, 0.05, 0.09, 0xf1f0ea, x + 0.02, y, z)
    const lamp = box(0.006, 0.03, 0.03, 0x35c97a, x - 0.004, y + 0.17, z, scene, true)
    flat(0.14, 0.07, id, '#46535f', '#ffffff', x - 0.002, y - 0.19, z, Math.PI / 2)
    return { id, lever, lamp }
  })
  const supplies = SERVERS.flatMap((server) => (['a', 'b'] as const).map((side) => {
    const x = RACK.x + (side === 'a' ? -0.17 : 0.17), y = HIGH[server] + 0.1, z = RACK.z + 0.367
    const lamp = box(0.018, 0.018, 0.006, 0x35c97a, x - 0.055, y + 0.035, z + 0.003, scene, true)
    // The cord: a plug in the supply and a lead to the strip at its side, or hanging from the strip.
    const cord = new THREE.Group()
    scene.add(cord)
    const color = side === 'a' ? 0x2f7ec8 : 0xe07b24, s = side === 'a' ? -1 : 1, strip = RACK.x + s * 0.262
    const plug = box(0.05, 0.035, 0.05, 0x20262d, x + 0.02, y - 0.02, z + 0.03, cord)
    const lead = box(Math.abs(strip - x - 0.02), 0.016, 0.016, color, (strip + x + 0.02) / 2, y - 0.02, z + 0.045, cord)
    const hang = box(0.016, 0.22, 0.016, color, strip, y - 0.13, z + 0.06, scene)
    return { server, side, x, y, z, lamp, plug, lead, hang }
  }))
  for (const server of SERVERS) flat(0.13, 0.034, server, '#e8f4fb', '#14324a', RACK.x, HIGH[server] + 0.1, RACK.z + 0.362)
  // The faulty server's B supply, which slides out.
  const unit = box(0.175, 0.125, 0.03, 0x3a4650, RACK.x + 0.17, HIGH[FAULTY] + 0.1, RACK.z + 0.352)
  const spare = box(0.2, 0.1, 0.16, 0x3f5f7f, SPARE[0], SPARE[1] + 0.05, SPARE[2])
  const returned = box(0.2, 0.1, 0.16, 0x6a4a3a, TRAY[0], TRAY[1] + 0.062, TRAY[2])
  flat(0.3, 0.07, 'SPARE SUPPLY', '#f4f6f8', '#1b232b', SPARE[0], 0.87, SPARE[2] + 0.278)
  flat(0.3, 0.07, 'FAILED', '#f6d6a8', '#8a1f18', TRAY[0], 0.87, TRAY[2] + 0.278)
  const key = new THREE.Group()
  scene.add(key)
  box(0.012, 0.05, 0.05, 0xc9a227, KEY[0] - 0.02, 1.4, KEY[2], key)
  box(0.012, 0.11, 0.018, 0xc9a227, KEY[0] - 0.02, 1.32, KEY[2], key)
  flat(0.3, 0.06, 'CAGE 2', '#f4f6f8', '#1b232b', KEY[0] - 0.001, 1.47, KEY[2], -Math.PI / 2)

  const gate = props.put(scene, props.cageGate(CAGE.gate - 0.04, 2.3), CAGE.x, 0, CAGE.z)

  const spots: Spot[] = [
    { thing: { is: 'key' }, name: 'Cage key', at: [KEY[0] - 0.03, 1.35, KEY[2]], box: [0.08, 0.3, 0.3] },
    { thing: { is: 'gate' }, name: 'Cage gate', at: [CAGE.x, 1.2, CAGE.z], box: [CAGE.gate - 0.1, 0.5, 0.1] },
    ...BREAKERS.map((id): Spot => ({ thing: { is: 'breaker', id }, name: `Breaker ${id}`, at: at(id), box: [0.12, 0.26, 0.18] })),
    ...supplies.map((s): Spot => ({ thing: { is: 'cord', side: s.side, server: s.server }, name: `${s.server} cord ${s.side}`, at: [s.x + 0.02, s.y - 0.02, s.z + 0.05], box: [0.08, 0.06, 0.06] })),
    { thing: { is: 'supply' }, name: 'Supply', at: [RACK.x + 0.17, HIGH[FAULTY] + 0.13, RACK.z + 0.37], box: [0.18, 0.07, 0.04] },
    { thing: { is: 'spare' }, name: 'Spare supply', at: [SPARE[0], 0.97, SPARE[2]], box: [0.26, 0.16, 0.22] },
    { thing: { is: 'tray' }, name: 'Returns tray', at: [TRAY[0], 0.96, TRAY[2]], box: [0.34, 0.14, 0.26] },
  ]

  let site: Feed | undefined, clock = 0
  return {
    spots,
    active(thing: Thing) {
      if (!site) return false
      return thing.is !== 'cord' && thing.is !== 'supply' || site.gate
    },
    /** The closed gate stops the walker. */
    shut: (x: number, z: number) => !site?.gate && Math.abs(x - CAGE.x) < CAGE.gate / 2 + 0.2 && Math.abs(z - CAGE.z) < 0.26,
    set(next: Feed) {
      site = next
      gate.setOpen(next.gate ? 1 : 0)
      key.visible = !next.key
      for (const l of levers) {
        const state = next.breakers[l.id]
        l.lever.position.y = at(l.id)[1] + (state === 'on' ? 0.06 : state === 'off' ? -0.06 : 0)
        ;(l.lamp.material as THREE.MeshBasicMaterial).color.set(state === 'on' ? 0x35c97a : state === 'tripped' ? 0xff3b2f : 0x3a4148)
      }
      for (const s of supplies) {
        const faulty = s.server === FAULTY && s.side === 'b'
        const on = fed(next, s.side, s.server)
        const gone = faulty && next.supply === 'none'
        s.lamp.visible = !gone
        ;(s.lamp.material as THREE.MeshBasicMaterial).color.set(on ? 0x35c97a : faulty && next.supply === 'faulty' ? 0xffa21f : 0x3a4148)
        s.plug.visible = s.lead.visible = next.cords[s.side][s.server]
        s.hang.visible = !next.cords[s.side][s.server]
      }
      unit.visible = next.supply !== 'none'
      spare.visible = next.spare
      returned.visible = next.returned
    },
    tick(dt: number) {
      clock += dt
      gate.tick(dt)
    },
    clock: () => clock,
  }
}
