/**
 * The small physical security things one sees up close, as real low-poly shapes: a badge reader, a camera and a glass
 * door that slides open for someone who may pass. Walls and large fixed things stay with the blocky kit.
 */
import * as THREE from 'three'

const body = new THREE.MeshStandardMaterial({ color: 0x20262d, roughness: 0.55, metalness: 0.3 })
const metal = new THREE.MeshStandardMaterial({ color: 0x8b95a0, roughness: 0.4, metalness: 0.6 })
const lens = new THREE.MeshStandardMaterial({ color: 0x0a1016, roughness: 0.1, metalness: 0.8 })
const lamp = () => new THREE.MeshBasicMaterial({ color: 0x3a4148 })
const green = 0x4ee08a, red = 0xff5a48

function part(into: THREE.Object3D, shape: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(shape, material)
  mesh.position.set(x, y, z)
  into.add(mesh)
  return mesh
}

/** A reader on a wall or post, facing +z before it is turned. */
export function badgeReader(scene: THREE.Scene, x: number, y: number, z: number, turn: number) {
  const reader = new THREE.Group()
  reader.position.set(x, y, z)
  reader.rotation.y = turn
  part(reader, new THREE.BoxGeometry(0.1, 0.16, 0.03), body, 0, 0, 0)
  part(reader, new THREE.TorusGeometry(0.025, 0.004, 4, 12), metal, 0, -0.02, 0.017)
  const light = lamp()
  part(reader, new THREE.BoxGeometry(0.06, 0.012, 0.008), light, 0, 0.055, 0.017)
  scene.add(reader)
  return { set: (ok: boolean | undefined) => light.color.set(ok === undefined ? 0x3a4148 : ok ? green : red) }
}

/** A dome-less box camera on a short arm, looking along +z before it is turned. */
export function securityCamera(scene: THREE.Scene, x: number, y: number, z: number, turn: number) {
  const mount = new THREE.Group()
  mount.position.set(x, y, z)
  mount.rotation.y = turn
  part(mount, new THREE.CylinderGeometry(0.02, 0.02, 0.14, 8), metal, 0, 0.09, 0)
  const head = new THREE.Group()
  head.rotation.x = 0.35
  part(head, new THREE.BoxGeometry(0.11, 0.09, 0.22), body, 0, 0, 0.04)
  part(head, new THREE.CylinderGeometry(0.033, 0.04, 0.06, 10), lens, 0, 0, 0.17).rotation.x = Math.PI / 2
  const light = lamp()
  part(head, new THREE.SphereGeometry(0.008, 6, 6), light, 0.038, 0.028, 0.152)
  mount.add(head)
  scene.add(mount)
  return { set: (online: boolean) => light.color.set(online ? green : red) }
}

/**
 * A glass door in a gap `width` wide along z at (x, z), which slides towards -z when the walker comes near and
 * `allowed` says yes. `asked` hears each time the walker arrives, so the read can be logged. It never blocks walking.
 */
export function slidingDoor(scene: THREE.Scene, x: number, z: number, width: number, allowed: () => boolean, asked?: (open: boolean) => void) {
  let door: THREE.Group | undefined, near = false, slid = 0, last = 0
  ;(scene.userData.doorways ??= []).push({ x, z, width, along: 'z' })
  const before = scene.onBeforeRender
  // Added at the first frame, after the floor plan has been read, so the plan does not take it for a wall.
  scene.onBeforeRender = function (...args) {
    before.apply(this, args)
    if (!door) {
      door = new THREE.Group()
      door.userData.door = true
      door.position.set(x, 0, z)
      part(door, new THREE.BoxGeometry(0.03, 2.2, width - 0.04), new THREE.MeshStandardMaterial({ color: 0x5f93b4, transparent: true, opacity: 0.38, roughness: 0.15, metalness: 0.2, depthWrite: false }), 0, 1.12, 0)
      // A frame and a stripe, so that shut glass does not look like an open doorway.
      part(door, new THREE.BoxGeometry(0.05, 0.08, width - 0.04), metal, 0, 0.05, 0)
      for (const s of [-1, 1]) part(door, new THREE.BoxGeometry(0.05, 2.2, 0.06), metal, 0, 1.12, s * (width / 2 - 0.05))
      part(door, new THREE.BoxGeometry(0.036, 0.09, width - 0.14), new THREE.MeshStandardMaterial({ color: 0xdfe9f2, roughness: 0.7 }), 0, 1.25, 0)
      part(door, new THREE.BoxGeometry(0.05, 0.05, width), metal, 0, 2.24, 0)
      part(door, new THREE.CylinderGeometry(0.014, 0.014, 0.3, 8), metal, -0.028, 1.05, width / 2 - 0.12)
      scene.add(door)
      door.updateMatrixWorld()
    }
    const camera = args[2] as THREE.Camera, now = performance.now(), delta = Math.min(0.05, (now - last) / 1000)
    last = now
    const is = Math.hypot(camera.position.x - x, camera.position.z - z) < 1.6
    if (is && !near) asked?.(allowed())
    near = is
    const want = is && allowed() ? 1 : 0
    slid += Math.sign(want - slid) * Math.min(Math.abs(want - slid), delta * 2.5)
    door.position.z = z - slid * width
    door.updateMatrixWorld()
  }
}
