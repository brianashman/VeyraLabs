/** The hall's hands-on things: the rack of file servers, and the parts store through the east wall. */
import * as THREE from 'three'
import type { Kit } from '../../night/kit'
import { panel } from '../../night/kit'
import { screenMaterial, sign } from '../../night/textures'
import * as props from '../dataprops'
import { slidingDoor } from '../fittings'
import { array, FAILED, label, type Hall, type ServerId } from '../../site/hall'

export type Thing =
  | { is: 'door' } | { is: 'server'; server: ServerId } | { is: 'bay'; server: ServerId; bay: number; out: boolean }
  | { is: 'shelf'; at: number } | { is: 'bin' }

export const RACK = { x: 5.25, z: -2.17 }
export const STORE = { door: 0.7, width: 1.4 }
const HEIGHT: Record<ServerId, number> = { 'files-01': 1.34, 'files-02': 1.02 }
const SERVERS = Object.keys(HEIGHT) as ServerId[]
const SCALE = 1.2, IN = 0.08, OUT = 0.34
/** Where a bay's sled is, out from the rack's middle towards the aisle, with the server in or out. */
const bayAt = (server: ServerId, bay: number, out: boolean): [number, number, number] =>
  [RACK.x - (out ? OUT : IN) - 0.27 * SCALE, HEIGHT[server] + 0.027, RACK.z + (-0.18 + (bay + 0.5) * 0.091) * SCALE]
const SHELF = (at: number): [number, number, number] => [11.3, 1.12, -0.6 + at * 0.55]
const BIN: [number, number, number] = [10.6, 0.5, 2.6]

export type Spot = { at: [number, number, number]; box: [number, number, number]; name: string; thing: Thing }

/** What to say when a thing is aimed at. */
export function words(thing: Thing, held: Hall): string {
  if (thing.is === 'door') return held.door ? 'Close the rack door' : 'Open the rack door'
  if (thing.is === 'server') return held.out[thing.server] ? `Slide ${thing.server} back in` : `Slide ${thing.server} out on its rails`
  if (thing.is === 'bin') return held.hand ? `Drop the ${held.hand.size} drive in the returns bin` : 'Returns bin'
  const there = thing.is === 'shelf' ? held.shelf[thing.at] : held.bays[thing.server][thing.bay]
  const where = thing.is === 'shelf' ? 'Shelf' : `${thing.server} bay ${thing.bay + 1}${there?.failed ? ', red light' : ''}`
  if (there) return held.hand ? `${where}: your hands are full` : `Take: ${thing.is === 'shelf' ? label(there) : `${where}, ${there.size}`}`
  return held.hand ? `Put your ${held.hand.size} drive in ${where.toLowerCase()}` : `${where}: empty`
}

/** The room's fixed parts go into the kit; call `add` once the kit is built. */
export function storeWalls(kit: Kit, wall: (x: number, z: number, w: number, d: number) => void) {
  for (let x = 8; x < 11.6; x += 0.6) for (let z = -2; z < 3; z += 0.6) kit.box(x + 0.3, -0.05, z + 0.3, 0.588, 0.05, 0.588, 0x9aa3aa, { jitter: 0.04, surface: 'satin' })
  wall(9.8, -2, 3.6, 0.14)
  wall(9.8, 3, 3.6, 0.14)
  wall(11.6, 0.5, 0.14, 5)
  kit.box(9.8, 3.6, 0.5, 3.6, 0.1, 5, 0xb9c2ca)
  // A shelf of drives, bigger boxes under it and a table by the door.
  for (const y of [0.45, 1.02, 1.6]) kit.box(11.3, y, -0.05, 0.42, 0.04, 1.9, 0x8a98a5, { surface: 'metal' })
  for (const z of [-0.98, 0.88]) kit.box(11.3, 0, z, 0.42, 1.7, 0.04, 0x46535f, { surface: 'metal' })
  for (let i = 0; i < 4; i++) kit.box(11.3, 0.49, -0.7 + i * 0.42, 0.32, 0.22 + (i % 2) * 0.08, 0.34, 0xa8835c, { jitter: 0.1 })
  for (let i = 0; i < 3; i++) kit.box(11.3, 1.64, -0.55 + i * 0.55, 0.3, 0.14, 0.42, 0x3f5f7f, { surface: 'satin' })
  kit.box(9, 0.86, -1.66, 1.2, 0.05, 0.55, 0xd5dce2, { surface: 'satin' })
  for (const x of [8.46, 9.54]) kit.box(x, 0, -1.66, 0.06, 0.86, 0.5, 0x46535f, { surface: 'metal' })
  kit.box(BIN[0], 0, BIN[2], 0.55, 0.42, 0.4, 0xc23b32, { surface: 'satin' })
}

export function add(scene: THREE.Scene) {
  const moving: ((dt: number) => void)[] = []
  const flat = (w: number, h: number, text: string, back: string, ink: string, x: number, y: number, z: number, turn: number) =>
    panel(scene, w, h, screenMaterial(sign(text, back, ink, Math.round(w * 500), Math.round(h * 500), Math.round(h * 300)), 0.95), new THREE.Vector3(x, y, z), turn)
  const light = new THREE.PointLight(0xe4f2ff, 14, 8, 1.6)
  light.position.set(9.8, 3.1, 0.5)
  scene.add(light)
  slidingDoor(scene, 8, STORE.door, STORE.width, () => true)
  flat(1.1, 0.24, 'PARTS STORE', '#1d5d85', '#f2f9ff', 7.925, 2.75, STORE.door, -Math.PI / 2)
  flat(0.5, 0.14, 'RETURNS: FAULTY', '#ffffff', '#8a1f18', BIN[0], 0.3, BIN[2] - 0.21, Math.PI)

  // The rack stands where one of the thin ones did, with its door on the cold aisle.
  const rack = props.put(scene, props.glassRack(), RACK.x, 0, RACK.z, -Math.PI / 2)
  moving.push(rack.tick)
  const servers = SERVERS.map((id) => {
    const made = props.put(scene, props.thinServer(['ok', 'ok', 'ok', 'ok']), RACK.x - IN, HEIGHT[id], RACK.z, -Math.PI / 2)
    made.group.scale.setScalar(SCALE)
    moving.push(made.tick)
    const tag = flat(0.078, 0.022, id, '#e8f4fb', '#14324a', 0, 0, 0, -Math.PI / 2)
    tag.position.set(RACK.x - IN - 0.329, HEIGHT[id] + 0.041, RACK.z + 0.217)
    // A fault light under each bay, large enough to see from the aisle.
    const faults = [0, 1, 2, 3].map((bay) => {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.012, 0.006), new THREE.MeshBasicMaterial({ color: 0xff3b2f }))
      lamp.position.set(-0.18 + (bay + 0.5) * 0.091, -0.005, 0.287)
      lamp.visible = false
      made.group.add(lamp)
      return { lamp, on: false }
    })
    return { id, made, tag, faults, x: IN }
  })
  const sled = (size: string) => {
    const g = new THREE.Group()
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.1), new THREE.MeshStandardMaterial({ color: size === '2 TB' ? 0x7b6a58 : 0x3a4650, roughness: 0.5 }))
    g.add(body)
    scene.add(g)
    return g
  }
  const stored = [0, 1, 2].map((at) => {
    const g = new THREE.Group()
    scene.add(g)
    return { at, g, id: '', tag: undefined as THREE.Mesh | undefined }
  })

  const spots: Spot[] = [
    { thing: { is: 'door' }, name: 'Rack door', at: [RACK.x - 0.47, 1.66, RACK.z], box: [0.06, 0.4, 0.5] },
    ...SERVERS.map((server): Spot => ({ thing: { is: 'server', server }, name: server, at: [RACK.x - 0.42, HEIGHT[server] + 0.1, RACK.z], box: [0.1, 0.09, 0.4] })),
    ...SERVERS.flatMap((server) => [0, 1, 2, 3].flatMap((bay) => [true, false].map((out): Spot =>
      ({ thing: { is: 'bay', server, bay, out }, name: `${server} bay ${bay + 1}`, at: bayAt(server, bay, out), box: [0.05, 0.06, 0.1] })))),
    ...[0, 1, 2].map((at): Spot => ({ thing: { is: 'shelf', at }, name: 'Shelf', at: SHELF(at), box: [0.2, 0.16, 0.3] })),
    { thing: { is: 'bin' }, name: 'Returns bin', at: [BIN[0], 0.52, BIN[2]], box: [0.55, 0.24, 0.4] },
  ]

  let site: Hall | undefined, clock = 0
  return {
    spots,
    active(thing: Thing) {
      if (!site) return false
      if (thing.is === 'door' || thing.is === 'bin') return true
      if (thing.is === 'shelf') return !!(site.shelf[thing.at] || site.hand)
      if (!site.door) return false
      return thing.is === 'server' || site.out[thing.server] && thing.out
    },
    set(next: Hall) {
      site = next
      rack.setOpen(next.door ? 1 : 0)
      for (const s of servers) {
        next.bays[s.id].forEach((d, i) => {
          const bad = !!d && (d.failed || d.size !== '4 TB')
          s.made.setDrive(i, !d ? 'empty' : bad ? 'failed' : 'ok')
          s.faults[i].on = bad
        })
      }
      // What the shelf holds, each with its label facing the room.
      for (const s of stored) {
        const d = next.shelf[s.at]
        if ((d?.id ?? '') === s.id) continue
        s.id = d?.id ?? ''
        s.g.clear()
        if (!d) continue
        const body = sled(d.size)
        body.scale.set(1.3, 1.5, 1.8)
        body.position.set(11.28, SHELF(s.at)[1] - 0.05, SHELF(s.at)[2])
        const tag = flat(0.24, 0.07, d.failed ? `${d.size} · TAGGED` : `${d.size} · NEW`, d.failed ? '#f6d6a8' : '#f4f6f8', '#1b232b', 11.095, SHELF(s.at)[1] - 0.025, SHELF(s.at)[2], -Math.PI / 2)
        s.g.add(body, tag)
      }
    },
    tick(dt: number) {
      clock += dt
      for (const s of servers) {
        for (const f of s.faults) f.lamp.visible = f.on && clock % 0.8 < 0.55
        const want = site?.out[s.id] ? OUT : IN
        s.x += Math.sign(want - s.x) * Math.min(Math.abs(want - s.x), dt * 0.6)
        s.made.group.position.x = RACK.x - s.x
        s.tag.position.x = RACK.x - s.x - 0.329
      }
      for (const move of moving) move(dt)
    },
    health: (now: number) => site ? array(site, FAILED.server, now) : 'degraded',
  }
}
