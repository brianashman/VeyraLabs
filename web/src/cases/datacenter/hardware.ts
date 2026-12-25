/** The hall's hands-on things: the rack of file servers, and the parts store through the east wall. */
import * as THREE from 'three'
import type { Kit } from '../../night/kit'
import { panel } from '../../night/kit'
import { screenMaterial, sign } from '../../night/textures'
import * as props from '../dataprops'
import { slidingDoor } from '../fittings'
import type { Mover } from '../../places/hands'
import { array, FAILED, leadOf, type Hall, type ServerId } from '../../site/hall'
import { lead } from '../../places/lead'

export const RACK = { x: 5.25, z: -2.17 }
export const STORE = { door: 0.7, width: 1.4 }
export const HEIGHT: Record<ServerId, number> = { 'files-01': 1.34, 'files-02': 1.02 }
export const SERVER_IDS = Object.keys(HEIGHT) as ServerId[]
const SCALE = 1.2, IN = 0.08, OUT = 0.34
/** Where a bay's sled is when its server is slid out. */
export const BAY = (server: ServerId, bay: number): [number, number, number] =>
  [RACK.x - OUT - 0.27 * SCALE, HEIGHT[server] + 0.027, RACK.z + (-0.18 + (bay + 0.5) * 0.091) * SCALE]
export const SHELF = (at: number): [number, number, number] => [11.3, 1.12, -0.6 + at * 0.55]
export const BIN: [number, number, number] = [10.6, 0.5, 2.6]
/** Behind the rack: where files-02's network lead is tied, and where it plugs in while the server is home. */
export const TIE: [number, number, number] = [RACK.x + 0.44, 1.12, RACK.z + 0.2]
export const JACK: [number, number, number] = [RACK.x - IN + 0.36, HEIGHT['files-02'] + 0.03, RACK.z + 0.12]

/** The room's fixed parts go into the kit; call `add` once the kit is built. */
export function storeWalls(kit: Kit, wall: (x: number, z: number, w: number, d: number) => void) {
  for (let x = 8; x < 11.6; x += 0.6) for (let z = -2; z < 3; z += 0.6) kit.box(x + 0.3, -0.05, z + 0.3, 0.588, 0.05, 0.588, 0x9aa3aa, { jitter: 0.04, surface: 'satin' })
  wall(9.8, -2, 3.6, 0.14)
  wall(9.8, 3, 3.6, 0.14)
  wall(11.6, 0.5, 0.14, 5)
  kit.box(9.8, 3.6, 0.5, 3.6, 0.1, 5, 0x5d6975)
  // A shelf of drives, bigger boxes under it and a table by the door.
  for (const y of [0.45, 1.02, 1.6]) kit.box(11.3, y, -0.05, 0.42, 0.04, 1.876, 0x8a98a5, { surface: 'metal' })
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
  rack.group.userData.object = 'fitted/rack'
  const servers = SERVER_IDS.map((id) => {
    const made = props.put(scene, props.thinServer(['ok', 'ok', 'ok', 'ok']), RACK.x - IN, HEIGHT[id], RACK.z, -Math.PI / 2)
    made.group.scale.setScalar(SCALE)
    made.group.userData.object = `fitted/server ${id}`
    moving.push(made.tick)
    const tag = flat(0.078, 0.022, id, '#e8f4fb', '#14324a', 0, 0, 0, -Math.PI / 2)
    tag.position.set(RACK.x - IN - 0.329, HEIGHT[id] + 0.041, RACK.z + 0.217)
    // A fault light under each bay, large enough to see from the aisle.
    const faults = [0, 1, 2, 3].map((bay) => {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.022, 0.006), new THREE.MeshBasicMaterial({ color: 0xff1a0a, toneMapped: false }))
      lamp.position.set(-0.18 + (bay + 0.5) * 0.091, -0.005, 0.287)
      lamp.visible = false
      made.group.add(lamp)
      return { lamp, on: false }
    })
    return { id, made, tag, faults, x: IN }
  })
  let site: Hall | undefined, clock = 0
  // The tie that holds the lead short, with a tag. Both are lit of themselves: it is dark behind a rack.
  const tieBand = new THREE.Group()
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.005, 8, 20), new THREE.MeshBasicMaterial({ color: 0xf2e6a0 }))
  band.rotation.x = Math.PI / 2
  band.position.set(...TIE)
  tieBand.add(band)
  panel(tieBand, 0.17, 0.05, screenMaterial(sign('NO SLACK', '#f2e6a0', '#1c211f', 170, 50, 30), 0.9), new THREE.Vector3(TIE[0] + 0.02, TIE[1] - 0.06, TIE[2]), Math.PI / 2)
  tieBand.visible = false
  scene.add(tieBand)
  // The lead is drawn again only when the server has moved or the lead has changed.
  let drawn = '', cord: THREE.Group | undefined
  const drawLead = () => {
    if (!site) return
    const { tied, in: plugged } = leadOf(site), x = servers[1].x
    const key = `${tied} ${plugged} ${x.toFixed(3)}`
    if (key === drawn) return
    drawn = key
    tieBand.visible = tied
    if (cord) { scene.remove(cord); cord.traverse((o) => (o as THREE.Mesh).geometry?.dispose()) }
    const up = { at: [RACK.x + 0.46, 2.1, RACK.z + 0.2] as [number, number, number], out: [0, -1, 0] as [number, number, number] }
    const end = plugged
      ? { at: [RACK.x - x + 0.36, JACK[1], JACK[2]] as [number, number, number], out: [1, 0, 0] as [number, number, number] }
      : { at: [TIE[0] + 0.02, tied ? 0.82 : 0.12, TIE[2] + 0.05] as [number, number, number], out: [0, -1, 0] as [number, number, number] }
    cord = lead(scene, up, end, 0x2a6fd6, tied ? [TIE] : [[RACK.x + 0.52, 0.7, RACK.z + 0.24]])
  }
  const mover = (s: (typeof servers)[number]): Mover => ({
    object: s.made.group,
    value: () => (s.x - IN) / (OUT - IN),
    set(v) {
      s.x = IN + (OUT - IN) * v
      s.made.group.position.x = RACK.x - s.x
      s.tag.position.x = RACK.x - s.x - 0.329
    },
  })
  let open = 0
  return {
    movers: {
      door: { object: rack.group, value: () => open, set: (v: number) => rack.setOpen((open = v)) },
      'files-01': mover(servers[0]),
      'files-02': mover(servers[1]),
    },
    set(next: Hall) {
      site = next
      for (const s of servers) {
        next.bays[s.id].forEach((d, i) => {
          // A lost mirror shows red on both its bays, not only on the drive that had failed.
          const gone = next.lost && s.id === FAILED.server && i >> 1 === FAILED.bay >> 1
          const bad = gone || !!d && (d.failed || d.size !== '4 TB')
          s.made.setDrive(i, !d ? 'empty' : bad ? 'failed' : 'ok')
          s.faults[i].on = bad
        })
      }
    },
    tick(dt: number) {
      clock += dt
      // Never fully off while the bay is bad, so a glance always finds it: the blink is bright and dim.
      for (const s of servers) for (const f of s.faults) {
        f.lamp.visible = f.on
        f.lamp.material.color.set(clock % 0.8 < 0.55 ? 0xff1a0a : 0x8a0d05)
      }
      for (const move of moving) move(dt)
      drawLead()
    },
    health: (now: number) => site ? array(site, FAILED.server, now) : 'degraded',
  }
}
