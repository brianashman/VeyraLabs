/** The power room's machines, stood against its walls. Looks and moving parts only: nothing here is worked yet. */
import * as THREE from 'three'
// @ts-expect-error plain script from Gemini, without types
import * as one from './power1.js'
// @ts-expect-error plain script from Gemini, without types
import * as two from './power2.js'
import { flatten } from '../../../night/flatten'

type Make = (three: typeof THREE, options?: { load: number }) => THREE.Group

/**
 * Stands the machines in the room x0..x1, z0..z1 (inner faces) and returns where they block the floor.
 * Each is measured, turned to face into the room and set back against its wall.
 */
export function machines(scene: THREE.Scene, x0: number, x1: number, z0: number, z1: number): [number, number, number, number][] {
  const stops: [number, number, number, number][] = [], stood: THREE.Object3D[] = []
  const ups = (load: number): Make => (three) => two.createLargeUPS(three, { load })
  const stand = (make: Make, wall: 'north' | 'south' | 'east' | 'west' | undefined, along: number, y = 0, turn = 0) => {
    const made = make(THREE)
    made.rotation.y = wall === 'south' ? Math.PI : wall === 'east' ? -Math.PI / 2 : wall === 'west' ? Math.PI / 2 : turn
    made.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(made), size = box.getSize(new THREE.Vector3())
    const centre = box.getCenter(new THREE.Vector3())
    const x = wall === 'east' ? x1 - size.x / 2 : wall === 'west' ? x0 + size.x / 2 : along
    const z = wall === 'north' ? z0 + size.z / 2 : wall === 'south' ? z1 - size.z / 2 : wall ? along : (z0 + z1) / 2
    made.position.set(x - centre.x, y, z - centre.z)
    scene.add(made)
    stood.push(made)
    if (y === 0) stops.push([x, wall ? z : along, size.x, size.z])
    return made
  }
  // The panels read what the round sheet expects (site/round.ts).
  stand(ups(37), 'north', x0 + 0.9)
  stand(ups(62), 'north', x0 + 2.4)
  // One cell has been swelling for a while: the night round is meant to find it.
  stand(two.createBatteryRack, 'north', x0 + 4.5).userData.movers.swollen.set(0.8)
  stand(two.createMainSwitchboard, 'east', z0 + 3.2)
  stand(two.createATS, 'south', x0 + 0.8)
  stand(two.createPDU, 'south', x0 + 2.2)
  stand(one.createLoadTester, 'east', z1 - 1.6)
  // None of them is worked or moves, so they are drawn together.
  const before = new Set(scene.children)
  flatten(scene, stood)
  for (const made of scene.children) if (!before.has(made)) made.userData.object = 'fitted/power room machines'
  return stops
}
