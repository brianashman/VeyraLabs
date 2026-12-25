import * as THREE from 'three'

/**
 * Draws repeated things together, after the rest. One material that draws both single and repeated things has its
 * shader worked out again each time they alternate, about ten times a frame where the office's corners are shaded,
 * which was a good part of what each frame threw away. Only things that hide what is behind them are moved: for
 * those the order changes nothing that is seen.
 */
export function together(scene: THREE.Object3D) {
  scene.traverse((o) => {
    if (o instanceof THREE.InstancedMesh && !o.renderOrder && ![o.material].flat().some((m) => m.transparent)) o.renderOrder = 1
  })
}
