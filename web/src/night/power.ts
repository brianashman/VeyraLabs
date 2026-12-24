import type * as THREE from 'three'
import type { Kit } from './kit'
import { rackX, realMachines } from './rackList'
import { RACK } from './servers'

/** Pressed at a rack's power button. The page hears it, so the scene needs to know nothing about servers' power. */
export const POWER = 'night:power'

/** A power button on the front of each real rack. */
export function powerButtons(_scene: THREE.Scene, kit: Kit) {
  if (!kit.uses) return
  const front = RACK.z + RACK.depth / 2
  for (const { name } of realMachines) {
    const x = rackX(name) + 0.28
    kit.box(x, 0.9, front + 0.02, 0.07, 0.09, 0.024, 0x22272c, { surface: 'satin' })
    kit.box(x, 0.93, front + 0.036, 0.032, 0.032, 0.008, 0xe6b04a, { surface: 'glow', power: 1.4 })
    const use = kit.uses.add(kit, `${name} power button`, 'Press the power button', [x, 0.945, front + 0.045, 0.1, 0.12, 0.05], { sound: 'desk-lamp' })
    use.run = () => window.dispatchEvent(new CustomEvent(POWER, { detail: name }))
  }
}
