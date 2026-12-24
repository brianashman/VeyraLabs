import * as THREE from 'three'

/**
 * Whether something can be seen, so that nothing is used through a wall. Read from the boxes that were drawn, like
 * walking: any box with two sides of at least a hand's width or so stands in the way, glass included. Small clutter
 * does not, and neither do the things that move.
 */
export function sightOf(scene: THREE.Scene) {
  const solid: THREE.Box3[] = []
  const matrix = new THREE.Matrix4(), size = new THREE.Vector3(), at = new THREE.Vector3()
  const unit = new THREE.Box3(new THREE.Vector3(-0.5, -0.5, -0.5), new THREE.Vector3(0.5, 0.5, 0.5))
  scene.updateMatrixWorld(true)
  scene.traverse((o) => {
    if (!(o instanceof THREE.InstancedMesh) || o.geometry.type !== 'BoxGeometry' || o.userData.moves) return
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, matrix)
      const box = unit.clone().applyMatrix4(matrix.premultiply(o.matrixWorld))
      const [, middle] = box.getSize(size).toArray().sort((a, b) => a - b)
      if (middle >= 0.25) solid.push(box)
    }
  })
  /** Nothing solid lies along the ray before this far. */
  return (ray: THREE.Ray, distance: number) => {
    const before = distance - 0.03
    return !solid.some((box) => !box.containsPoint(ray.origin) && ray.intersectBox(box, at) !== null && at.distanceTo(ray.origin) < before)
  }
}
