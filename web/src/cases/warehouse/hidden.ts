/**
 * The box somebody left in the loading bay, for the security room's incident: low against the east wall, its lead in
 * a wall socket, with cartons stacked in front of it. The cartons are ordinary loose things, so they are picked up or
 * walked into like any other. The box is only ever drawn from the shared model: `plugged` says whether its lead is in.
 */
import * as THREE from 'three'
import { painted, screenMaterial } from '../../night/textures'
import { panel, type Kit } from '../../night/kit'
import { lead } from '../../places/lead'
import { stageOf } from '../../stage/stage'

const AT = { x: 8.86, z: 1.35 }
const CARTONS = ['bay carton 1', 'bay carton 2', 'bay carton 3']

export const hiddenSpot = { at: [AT.x - 0.02, 0.1, AT.z] as [number, number, number], box: [0.24, 0.24, 0.3] as [number, number, number] }

/** Where to stand to see the corner, facing it. */
export const hiddenStart = { x: 6.9, z: 1.45, yaw: -Math.PI / 2 }

export function createHidden(scene: THREE.Scene, kit: Kit) {
  kit.box(AT.x, 0, AT.z, 0.11, 0.055, 0.17, 0x1d2227, { surface: 'satin' })
  // The wall socket, with the port it goes to written on it.
  kit.box(8.95, 0.3, AT.z + 0.3, 0.03, 0.12, 0.16, 0xe4e6e8, { surface: 'satin' })
  const label = painted(256, 96, (g, w, h) => {
    g.fillStyle = '#f4f1e8'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#1c211f'
    g.font = '700 40px sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('SW PORT 5', w / 2, h / 2)
  })
  panel(scene, 0.16, 0.06, screenMaterial(label.texture, 0.8), new THREE.Vector3(8.925, 0.46, AT.z + 0.3), -Math.PI / 2)

  const socket = { at: [8.935, 0.36, AT.z + 0.3] as [number, number, number], out: [-1, 0, 0] as [number, number, number] }
  const jack = { at: [AT.x, 0.03, AT.z + 0.085] as [number, number, number], out: [0, 0, 1] as [number, number, number] }
  const plugged = lead(scene, jack, socket, 0x2a6fd6, [[8.87, 0.012, AT.z + 0.22]])
  // Pulled out, the lead hangs from the socket to the floor.
  const pulled = lead(scene, { at: [8.78, 0.012, AT.z + 0.16], out: [-1, 0, 0] }, socket, 0x2a6fd6, [[8.86, 0.012, AT.z + 0.32]])
  pulled.visible = false

  const light = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), new THREE.MeshBasicMaterial({ color: 0x5dd68a }))
  light.position.set(AT.x - 0.057, 0.04, AT.z - 0.04)
  scene.add(light)

  const stage = stageOf(scene)
  const carton = (id: string, rel: Parameters<typeof stage.thing>[1]['rel']) => stage.thing(id, { rel, mass: 4, friction: 0.8, name: 'the carton' }, (k) => {
    k.box(0, 0, 0, 0.34, 0.3, 0.34, 0x8a6a45, { jitter: 0.2 })
    k.box(0, 0.3, 0, 0.342, 0.004, 0.07, 0xc9a86a)
  })
  carton(CARTONS[0], { floor: [8.62, AT.z - 0.18], yaw: 0.05 })
  carton(CARTONS[1], { floor: [8.6, AT.z + 0.19], yaw: -0.08 })
  carton(CARTONS[2], { on: CARTONS[0], at: [0, 0.05], yaw: 0.2, margin: -0.05 })

  return {
    /** True while any carton still stands in front of the box. */
    covered() {
      const poses = stageOf(scene).running?.poses()
      return !poses || CARTONS.some((id) => poses[id] && poses[id].pos[0] > 8.3 && Math.abs(poses[id].pos[2] - AT.z) < 0.32)
    },
    set(inPort: boolean) {
      plugged.visible = inPort
      pulled.visible = !inPort
    },
    tick(now: number) { light.visible = now % 900 < 450 },
  }
}
