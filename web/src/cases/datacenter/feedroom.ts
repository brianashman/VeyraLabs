import { lead as patch } from '../../places/lead'
/** What can be worked for the power job: the breakers, the key, the cage and its servers, and the spare supply. */
import * as THREE from 'three'
import { own, type Kit } from '../../night/kit'
import { panel } from '../../night/kit'
import { screenMaterial, sign } from '../../night/textures'
import * as props from '../dataprops'
import { cable } from '../dataprops'
import { BREAKERS, fed, FAULTY, SERVERS, type Breaker, type Feed, type Server } from '../../site/feed'
import { CAGE } from './floor'

const BOARD = { x: -12.93, A: -18.1, B: -15.9 }
export const at = (id: Breaker): [number, number, number] => [BOARD.x + 0.13, 1.35, BOARD[id[0] as 'A' | 'B'] + (id[1] === '3' ? 0.35 : -0.35)]
export const RACK = { x: CAGE.x - 0.15, z: CAGE.z - 1.7 }
export const HIGH: Record<Server, number> = { 'shop-01': 1.42, 'shop-02': 1.08, 'shop-03': 0.74 }
export const KEY: [number, number, number] = [7.9, 1.35, 4.5]
export const SPARE: [number, number, number] = [9.35, 0.91, -1.66]
export const ODD: [number, number, number] = [9.07, 0.91, -1.66]
export const RIG: [number, number, number] = [CAGE.x + 0.75, 0, CAGE.z - 1]
export const TRAY: [number, number, number] = [8.75, 0.91, -1.66]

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
  own('failed supply tray', () => {
    kit.box(TRAY[0], 0.91, TRAY[2], 0.34, 0.012, 0.26, 0xc23b32, { surface: 'satin' })
  })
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
    const front: [number, number, number] = [0, 0, 1]
    const lead = patch(cord, { at: [strip, y - 0.02, z + 0.02], out: front }, { at: [x + 0.02, y - 0.02, z + 0.052], out: front }, color, [[(strip + x + 0.02) / 2, y - 0.07, z + 0.12]], 0.006)
    // Pulled, its end hangs from the strip.
    const hang = new THREE.Group()
    scene.add(hang)
    patch(hang, { at: [strip, y - 0.02, z + 0.02], out: front }, { at: [strip + s * 0.01, y - 0.27, z + 0.05], out: [0, -1, 0] }, color, [[strip, y - 0.12, z + 0.11]], 0.006)
    return { server, side, x, y, z, lamp, plug, lead, hang }
  }))
  for (const server of SERVERS) flat(0.13, 0.034, server, '#e8f4fb', '#14324a', RACK.x, HIGH[server] + 0.1, RACK.z + 0.362)
  // The faulty server's B supply, which slides out.
  const unit = box(0.175, 0.125, 0.03, 0x3a4650, RACK.x + 0.17, HIGH[FAULTY] + 0.1, RACK.z + 0.352)
  flat(0.3, 0.07, 'SPARE SUPPLY', '#f4f6f8', '#1b232b', SPARE[0], 0.87, SPARE[2] + 0.278)
  flat(0.3, 0.07, 'FAILED', '#f6d6a8', '#8a1f18', TRAY[0], 0.87, TRAY[2] + 0.278)
  flat(0.3, 0.06, 'CAGE 2', '#f4f6f8', '#1b232b', KEY[0] - 0.001, 1.47, KEY[2], -Math.PI / 2)

  // The test rig left on the cage floor, with its lead to the orange strip.
  const rig = new THREE.Group()
  scene.add(rig)
  box(0.34, 0.26, 0.26, 0xd99a1f, RIG[0], 0.13, RIG[2], rig)
  box(0.2, 0.06, 0.006, 0x10151b, RIG[0], 0.17, RIG[2] + 0.133, rig)
  const rigLead = new THREE.Group()
  rig.add(rigLead)
  const reach = RIG[0] - (RACK.x + 0.262)
  const bend = RACK.x + 0.262
  cable(rigLead, [[RIG[0] - 0.17, 0.08, RIG[2]], [RIG[0] - 0.28, 0.011, RIG[2] + 0.02], [RIG[0] - reach * 0.6, 0.011, RIG[2] - 0.03], [bend + 0.09, 0.011, RIG[2]], [bend, 0.011, RIG[2] - 0.09], [bend, 0.011, RACK.z + 0.5], [bend, 0.07, RACK.z + 0.42], [bend, 0.42, RACK.z + 0.4]], new THREE.MeshStandardMaterial({ color: 0xe07b24, roughness: 0.55 }), 0.009)
  const gate = props.put(scene, props.cageGate(CAGE.gate - 0.04, 2.3), CAGE.x, 0, CAGE.z)
  gate.group.userData.object = 'fitted/cage gate'

  let site: Feed | undefined, open = 0
  return {
    movers: { gate: { object: gate.group, value: () => open, set: (v: number) => gate.setOpen((open = v)) } },
    /** The closed gate stops the walker. */
    shut: (x: number, z: number) => !site?.gate && Math.abs(x - CAGE.x) < CAGE.gate / 2 + 0.2 && Math.abs(z - CAGE.z) < 0.26,
    set(next: Feed) {
      site = next
      for (const l of levers) {
        const state = next.breakers[l.id]
        l.lever.position.y = at(l.id)[1] + (state === 'on' ? 0.06 : state === 'off' ? -0.06 : 0)
        ;(l.lamp.material as THREE.MeshBasicMaterial).color.set(state === 'on' ? 0x35c97a : state === 'tripped' ? 0xff3b2f : 0x3a4148)
      }
      for (const s of supplies) {
        const faulty = s.server === FAULTY && s.side === 'b'
        const on = fed(next, s.side, s.server)
        s.lamp.visible = !(faulty && next.supply === 'none')
        ;(s.lamp.material as THREE.MeshBasicMaterial).color.set(on ? 0x35c97a : faulty && next.supply === 'faulty' ? 0xffa21f : 0x3a4148)
        s.plug.visible = s.lead.visible = next.cords[s.side][s.server]
        s.hang.visible = !s.lead.visible
        s.hang.visible = !next.cords[s.side][s.server]
      }
      unit.visible = next.supply !== 'none'
      ;(unit.material as THREE.MeshStandardMaterial).color.set(next.supply === 'odd' ? 0x3f7f5f : 0x3a4650)
      rig.visible = next.rig !== undefined
      rigLead.visible = !!next.rig
    },
    tick: (dt: number) => gate.tick(dt),
  }
}
