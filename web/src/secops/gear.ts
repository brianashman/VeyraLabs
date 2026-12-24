/**
 * The things in the rack room that can be handled during an incident: the server's network lead, a blank disk for a
 * copy, two backup disks, and where they plug in. The rules are in world/beacon.ts; this draws them with Hands.
 */
import * as THREE from 'three'
import { createHands, motion, type Carried, type Item } from '../places/hands'
import type { Deed } from '../places/sound'
import { sign, screenMaterial } from '../night/textures'
import { panel } from '../night/kit'
import type { Site } from '../site/model'
import { carrying, handle, inBay, type Thing } from '../world/beacon'
import type { Spot } from './story'

type V3 = [number, number, number]
const places: Record<Exclude<Thing, 'locker'>, { name: string; at: V3; box: V3 }> = {
  lead: { name: 'STO-RDS01’s network lead', at: [6.0, 1.3, -0.35], box: [0.16, 0.16, 0.18] },
  bay: { name: 'STO-RDS01’s front drive socket', at: [6.0, 0.95, -0.62], box: [0.16, 0.18, 0.3] },
  imager: { name: 'the blank disk', at: [4.05, 0.96, 0.3], box: [0.26, 0.16, 0.24] },
  friday: { name: 'the Friday backup', at: [4.4, 0.96, 0.3], box: [0.26, 0.16, 0.24] },
  sunday: { name: 'the Sunday backup', at: [4.75, 0.96, 0.3], box: [0.26, 0.16, 0.24] },
}

export const gearSpots: Spot[] = Object.entries(places).map(([id, p]) => ({
  id, name: p.name, tool: 'hand', at: p.at, box: p.box, sheet: { at: p.at, w: 0.001, h: 0.001, size: 1 }, lines: [], title: p.name, text: [], clue: '',
}))

const block = (w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.2 }))
  mesh.position.set(x, y, z)
  return mesh
}

/** A disk in a case with a label one can read from standing height. */
function disk(label: string, color: string) {
  const group = new THREE.Group()
  group.add(block(0.2, 0.055, 0.14, 0x2b3138))
  panel(group as unknown as THREE.Scene, 0.17, 0.11, screenMaterial(sign(label, '#10181f', color, 512, 330, 120), 0.9), new THREE.Vector3(0, 0.029, 0), 0, -Math.PI / 2)
  return group
}
const carried: Record<'imager' | 'friday' | 'sunday', Carried> = {
  imager: { name: 'the blank disk', weight: 'medium', model: () => disk('BLANK', '#e9e5da') },
  friday: { name: 'the Friday backup', weight: 'medium', model: () => disk('FRI 6', '#8fe0a8') },
  sunday: { name: 'the Sunday backup', weight: 'medium', model: () => disk('SUN 8', '#f2df7a') },
}

export function makeGear() {
  let hands: ReturnType<typeof createHands<Site>> | undefined, state: Site | undefined
  return {
    attach(scene: THREE.Scene, camera: THREE.Camera, play: (deed: Deed, at: V3) => void) {
      // The trolley the disks lie on, and the socket they go into.
      scene.add(block(1.15, 0.04, 0.45, 0x9aa1a8, 4.4, 0.9, 0.3))
      for (const x of [3.9, 4.9]) for (const z of [0.12, 0.48]) scene.add(block(0.04, 0.88, 0.04, 0x7d858d, x, 0.44, z))
      panel(scene, 0.8, 0.12, screenMaterial(sign('DISKS AND BACKUPS', '#f4f1e8', '#23302e', 768, 120, 56), 0.85), new THREE.Vector3(4.4, 0.8, 0.53), 0)
      scene.add(block(0.05, 0.09, 0.24, 0x11161c, 6.04, 0.92, -0.62))
      const plug = new THREE.Group()
      plug.add(block(0.08, 0.05, 0.06, 0x2f6fb0), block(0.06, 0.025, 0.035, 0xd9e2ea, 0.06, 0, 0))
      for (let i = 0; i < 12; i++) plug.add(block(0.022, 0.06, 0.022, 0x2f6fb0, -0.03, -0.05 - i * 0.055, Math.sin(i * 0.6) * 0.03))
      plug.position.set(6.0, 1.3, -0.35)
      scene.add(plug)
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), new THREE.MeshBasicMaterial({ color: 0x49d987 }))
      lamp.position.set(6.02, 1.38, -0.35)
      scene.add(lamp)

      const item = (id: Exclude<Thing, 'locker'>, rest: Partial<Item<Site>>): Item<Site> => ({
        id, name: places[id].name, at: places[id].at, box: places[id].box, verb: 'take',
        use: (s) => handle(s, id).site ?? s, refuse: (s) => handle(s, id).why, ...rest,
      })
      const slot = (id: 'imager' | 'friday' | 'sunday', there: (s: Site) => boolean) => item(id, {
        rest: [places[id].at[0], 0.95, places[id].at[2]], holds: (s) => there(s) ? carried[id] : null,
        say: (s) => carrying(s.gear!) === id ? `Put ${carried[id].name} back` : `Take ${carried[id].name}`,
      })
      hands = createHands<Site>(scene, camera, play, [
        item('lead', { verb: 'plug', weight: 'light', mover: motion(plug, { by: [-0.2, -0.06, 0] }), is: (s) => s.gear!.lead === 'out', say: (s) => s.gear!.lead === 'in' ? 'Pull the server’s network lead' : 'Plug the server’s network lead back in' }),
        item('bay', {
          verb: 'put', rest: [5.97, 0.92, -0.62], holds: (s) => inBay(s.gear!) ? carried[inBay(s.gear!)!] : null,
          say: (s) => carrying(s.gear!) ? `Plug ${carried[carrying(s.gear!)!].name} into the server` : inBay(s.gear!) ? `Take ${carried[inBay(s.gear!)!].name} out` : 'Use the drive socket',
        }),
        slot('imager', (s) => s.gear!.imager === 'shelf'),
        slot('friday', (s) => s.gear!.drives.friday === 'shelf'),
        slot('sunday', (s) => s.gear!.drives.sunday === 'shelf'),
      ], (s) => carrying(s.gear!) ? carried[carrying(s.gear!)!] : null)
      if (state) hands.set(state)
      return (dt: number) => {
        lamp.material.color.set(state?.gear?.lead === 'out' ? 0x3a2a20 : 0x49d987)
        hands!.tick(dt)
      }
    },
    set(next: Site) {
      state = next
      hands?.set(next)
    },
    /** Returns the site after the hands have done it, or why they will not. */
    use: (id: string) => hands?.use(id) ?? {},
  }
}
