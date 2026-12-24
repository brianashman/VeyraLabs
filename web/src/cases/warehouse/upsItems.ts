/** The things worked by hand on the battery backup and beside it. All of it is data for places/hands. */
import * as THREE from 'three'
import { motion, type Carried, type Item, type V3 } from '../../places/hands'
import { Kit } from '../../night/kit'
import type { Site } from '../../site/model'
import { batteryDoor, dropBattery, fitBattery, serverPower, switchPower, takeBattery, takeSpare, upsOutput } from '../../site/power'

/** A sealed battery after Gemini's model: a ribbed case, a lid seam, two spade terminals, a pull strap and its label. */
function battery(worn: boolean) {
  const g = new THREE.Group(), kit = new Kit()
  const case_ = worn ? 0x3c434c : 0x4b5560, soft = { surface: 'satin', shape: 'soft' } as const
  kit.box(0, -0.09, 0, 0.186, 0.138, 0.31, case_, soft)
  kit.box(0, 0.048, 0, 0.19, 0.006, 0.314, 0x22272e)
  kit.box(0, 0.054, 0, 0.19, 0.03, 0.314, 0x2a3038, soft)
  for (const x of [-0.094, 0.094]) for (let i = -2; i <= 2; i++) kit.box(x, -0.08, i * 0.054, 0.006, 0.12, 0.012, 0x6b7480, { surface: 'satin' })
  for (const [x, c] of [[-0.05, 0xc23b32], [0.05, 0x16191d]] as const) {
    kit.box(x, 0.084, 0.11, 0.026, 0.012, 0.03, c, { surface: 'satin' })
    kit.box(x, 0.096, 0.11, 0.014, 0.022, 0.004, 0xb89a4e, { surface: 'metal' })
  }
  for (const x of [-0.036, 0.036]) kit.box(x, 0.084, -0.1, 0.012, 0.016, 0.014, 0xd9731f)
  kit.box(0, 0.1, -0.1, 0.084, 0.008, 0.014, 0xd9731f)
  // A paper label on the lid: red across a worn one, amber across a good one.
  kit.box(0, 0.084, 0.005, 0.13, 0.002, 0.11, 0xe0dbd0)
  kit.box(0, 0.085, -0.035, 0.132, 0.002, 0.03, worn ? 0x8a3b2a : 0xd4a63a)
  kit.build(g, false)
  return g
}
const dead: Carried = { name: 'the dead battery', weight: 'heavy', model: () => battery(true) }
const fresh: Carried = { name: 'the spare battery', weight: 'heavy', model: () => battery(false) }

export const inHand = (s: Site): Carried | null => !s.power ? null : s.power.spare === 'hand' ? fresh : s.power.old === 'hand' ? dead : null

/** Where each thing is in the comms room. */
export type Places = {
  /** The UPS: the middle of its front, on the floor. */
  ups: V3
  rocker: V3
  server: V3
  shelf: V3
  /** The floor beside the UPS where a dead battery goes. */
  tray: V3
  setFlap: (v: number) => void
}

export function upsItems(scene: THREE.Scene, at: Places): Item<Site>[] {
  const button = (x: number, y: number, z: number, color: number) => {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.016, 12), new THREE.MeshStandardMaterial({ color, roughness: 0.4 }))
    cap.rotation.x = Math.PI / 2
    cap.position.set(x, y, z)
    scene.add(cap)
    return motion(cap, { by: [0, 0, -0.01] })
  }
  const [x, y, z] = at.ups
  let flap = 0
  return [
    { id: 'ups-button', name: 'the backup’s power button', verb: 'press', at: [x - 0.08, y + 0.29, z + 0.02], box: [0.07, 0.07, 0.05],
      mover: button(x - 0.08, y + 0.295, z + 0.012, 0x3c945c),
      say: (s) => s.power!.ups === 'on' ? 'Press the power button: the output goes off' : 'Press the power button: the output comes on',
      refuse: (s) => s.power!.ups === 'off' && s.power!.battery === 'out' ? 'It beeps and will not start without a battery.' : undefined,
      use: (s) => upsOutput(s, s.power!.ups !== 'on') },
    { id: 'ups-screen', name: 'the backup’s screen and label', verb: 'look', at: [x - 0.04, y + 0.36, z], box: [0.16, 0.09, 0.05] },
    { id: 'ups-flap', name: 'the battery flap', verb: 'open', weight: 'medium', at: [x + 0.09, y + 0.1, z + 0.02], box: [0.08, 0.14, 0.06],
      mover: { object: scene, set: (v) => at.setFlap((flap = v)), value: () => flap },
      is: (s) => s.power!.door, use: (s) => batteryDoor(s, !s.power!.door) },
    { id: 'ups-battery', name: 'the battery bay', verb: 'take', weight: 'heavy', at: [x - 0.03, y + 0.13, z - 0.01], box: [0.14, 0.14, 0.05],
      shown: (s) => s.power!.door,
      say: (s) => s.power!.battery !== 'out' ? (s.power!.ups === 'on' ? 'Pull the battery (the output is still on)' : 'Pull the battery out') : s.power!.spare === 'hand' ? 'Push the spare battery in' : 'Empty battery bay',
      refuse: (s) => s.power!.battery !== 'out' ? (inHand(s) ? 'Your hands are full.' : undefined) : s.power!.spare === 'hand' ? undefined : 'You have no battery to put in.',
      use: (s) => s.power!.battery === 'out' ? fitBattery(s) : takeBattery(s) },
    { id: 'ups-spare', name: 'the spare battery', verb: 'take', weight: 'heavy', at: at.shelf, box: [0.24, 0.22, 0.36], rest: at.shelf,
      holds: (s) => s.power!.spare === 'shelf' ? fresh : null,
      shown: (s) => s.power!.spare === 'shelf' || s.power!.spare === 'hand',
      say: (s) => s.power!.spare === 'hand' ? 'Put the spare battery back' : 'Take the spare battery',
      refuse: (s) => s.power!.old === 'hand' ? 'Put the dead battery down first.' : undefined,
      use: takeSpare },
    { id: 'ups-dead', name: 'the floor beside the backup', verb: 'put', weight: 'heavy', at: [at.tray[0], 0.12, at.tray[2]], box: [0.28, 0.24, 0.4], rest: [at.tray[0], 0.09, at.tray[2]],
      holds: (s) => s.power!.old === 'tray' ? dead : null,
      shown: (s) => s.power!.old === 'hand' || s.power!.old === 'tray',
      say: (s) => s.power!.old === 'hand' ? 'Put the dead battery down here' : 'The dead battery, for recycling',
      use: dropBattery },
    { id: 'ups-rocker', name: 'the switch’s power rocker', verb: 'turn', at: at.rocker, box: [0.14, 0.2, 0.12],
      say: (s) => s.power!.switchOn ? 'Switch the switch off' : 'Switch the switch on',
      refuse: (s) => !s.power!.switchOn && s.power!.ups !== 'on' ? 'Nothing happens: the backup is giving no power.' : undefined,
      use: (s) => switchPower(s, !s.power!.switchOn) },
    { id: 'ups-server', name: 'the server', verb: 'press', at: at.server, box: [0.3, 0.16, 0.42],
      say: (s) => s.power!.server === 'up' ? 'Press the server’s button: it shuts down' : 'Press the server’s power button',
      refuse: (s) => s.power!.server !== 'up' && s.power!.ups !== 'on' ? 'Nothing happens: the backup is giving no power.' : undefined,
      use: (s) => serverPower(s, s.power!.server !== 'up') },
  ]
}
