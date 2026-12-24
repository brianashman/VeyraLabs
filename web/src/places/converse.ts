/** Where the eye goes to talk to somebody, the same in every place. */
import * as THREE from 'three'
import type { Person } from './people'

const ray = new THREE.Raycaster()

/** In front of them, a little to one side so that nothing on their desk is between; the player's side first. */
export function talkEye(person: Person, from: THREE.Vector3, solid: THREE.Object3D[]) {
  const face = person.face(new THREE.Vector3()), front = person.group.rotation.y, chest = face.clone().setY(face.y - 0.3)
  /** Nothing between two points, whichever side a wall is seen from. */
  const clear = (a: THREE.Vector3, b: THREE.Vector3) => [[a, b], [b, a]].every(([x, y]) => {
    ray.set(x, y.clone().sub(x).normalize())
    const hit = ray.intersectObjects(solid, false)[0]
    return !hit || hit.distance > x.distanceTo(y) - 0.2
  })
  return [0.6, -0.6, 0.25, -0.25, 1, -1, 1.4, -1.4]
    .map((off) => new THREE.Vector3(face.x + Math.sin(front + off) * 1.15, face.y + 0.25, face.z + Math.cos(front + off) * 1.15))
    .sort((a, b) => a.distanceTo(from) - b.distanceTo(from))
    .find((at) => clear(at, face) && clear(at, chest))
}
