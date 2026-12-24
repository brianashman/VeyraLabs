import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Kit } from './kit'
import { visibleCells, type Cell, type Door, type Wedge } from './portals'

/** How far inside a room something must be to go when the room is out of sight. Walls stay, so no gaps open. */
const MARGIN = 0.14

/**
 * Splits a built scene by room and draws only the rooms in sight. Make it once everything has been added:
 * boxes still in `kit` and objects directly under `scene` that lie wholly inside a room move into that room's group.
 * Call `update` every frame, and `warm` once before the first picture.
 */
export function roomCulling(scene: THREE.Scene, kit: Kit, cells: Cell[], doors: Door[], ceiling: number, shadows = true) {
  const inside = (c: Cell, x: number, z: number, halfX: number, halfZ: number) =>
    x - halfX > c.minX + MARGIN && x + halfX < c.maxX - MARGIN && z - halfZ > c.minZ + MARGIN && z + halfZ < c.maxZ - MARGIN

  const box = new THREE.Box3(), centre = new THREE.Vector3(), size = new THREE.Vector3()
  const loose = [...scene.children].filter((o) => !(o instanceof THREE.Light))
  const groups = cells.map((cell) => {
    const group = new THREE.Group()
    group.name = cell.id
    kit.take((x, _y, z, m) => {
      // Half the width of the turned box, along each axis of the building.
      const e = m.elements
      return inside(cell, x, z, (Math.abs(e[0]) + Math.abs(e[4]) + Math.abs(e[8])) / 2, (Math.abs(e[2]) + Math.abs(e[6]) + Math.abs(e[10])) / 2)
    }).build(group, shadows)
    scene.add(group)
    return group
  })
  scene.updateMatrixWorld(true)
  for (const object of loose) {
    // A light inside must stay where it is: hiding one rebuilds every shader, which shows as a stutter.
    let lit = false
    object.traverse((o) => { if (o instanceof THREE.Light) lit = true })
    if (lit || box.setFromObject(object).isEmpty()) continue
    box.getCenter(centre)
    box.getSize(size)
    const i = cells.findIndex((c) => inside(c, centre.x, centre.z, size.x / 2, size.z / 2))
    if (i >= 0) groups[i].add(object)
  }

  scene.traverse((o) => { if (o instanceof THREE.Group || o instanceof THREE.Scene) mergePanes(o) })

  const seen = new Set<string>()
  const ray = new THREE.Vector3()
  const forward = new THREE.Vector3()

  /** The wedge of floor plan the camera can see, or null when it may see all round. */
  const wedgeOf = (camera: THREE.PerspectiveCamera): Wedge | null => {
    camera.getWorldDirection(forward)
    const flat = Math.hypot(forward.x, forward.z)
    if (flat < 0.2) return null
    let low = 0, high = 0
    for (const x of [-1, 1]) for (const y of [-1, 1]) {
      ray.set(x, y, 0.5).unproject(camera).sub(camera.position)
      const angle = Math.atan2(forward.x * ray.z - forward.z * ray.x, forward.x * ray.x + forward.z * ray.z)
      low = Math.min(low, angle)
      high = Math.max(high, angle)
    }
    // A little wider than the picture, so a room is there before its doorway is.
    low -= 0.09
    high += 0.09
    if (high - low >= Math.PI - 0.05) return null
    const yaw = Math.atan2(forward.z, forward.x)
    return { right: [Math.cos(yaw + low), Math.sin(yaw + low)], left: [Math.cos(yaw + high), Math.sin(yaw + high)] }
  }

  return {
    update: (camera: THREE.PerspectiveCamera) => {
      // From above the roof the walls are no guide: draw it all.
      const above = camera.position.y > ceiling
      if (!above) visibleCells(cells, doors, [camera.position.x, camera.position.z], wedgeOf(camera), seen)
      for (const group of groups) group.visible = above || seen.has(group.name)
      return seen
    },
    /**
     * Builds every shader and sends everything to the graphics card now, not the first time a room is walked into.
     * `draw` must draw the way frames will be drawn: a shader built for the screen is not the one built for a pass.
     */
    warm: (draw: () => void) => {
      const culled: THREE.Object3D[] = []
      for (const group of groups) group.visible = true
      scene.traverse((o) => {
        if (!o.frustumCulled) return
        o.frustumCulled = false
        culled.push(o)
      })
      draw()
      for (const o of culled) o.frustumCulled = true
    },
  }
}

/** Flat panes of one material that never move, such as glass and pools of light, become one mesh each. */
function mergePanes(parent: THREE.Object3D) {
  const alike = new Map<THREE.Material, THREE.Mesh[]>()
  for (const o of parent.children) {
    if (!(o instanceof THREE.Mesh) || !o.userData.glass || !(o.geometry instanceof THREE.PlaneGeometry) || Array.isArray(o.material)) continue
    const list = alike.get(o.material)
    if (list) list.push(o)
    else alike.set(o.material, [o])
  }
  for (const [material, list] of alike) {
    if (list.length < 2) continue
    const geometry = mergeGeometries(list.map((mesh) => {
      mesh.updateMatrix()
      return mesh.geometry.clone().applyMatrix4(mesh.matrix)
    }))
    const merged = new THREE.Mesh(geometry, material)
    merged.userData.glass = true
    for (const mesh of list) {
      mesh.removeFromParent()
      mesh.geometry.dispose()
    }
    parent.add(merged)
  }
}
