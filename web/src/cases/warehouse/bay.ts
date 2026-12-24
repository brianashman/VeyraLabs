/** What moves in the bay: the lorry at door two, the parcels, the forklift with Efua on it, and the cable tracer. */
import * as THREE from 'three'
import createCableTracer from './tracerModel'
import { Kit } from '../../night/kit'
import { cast, createPerson } from '../../places/people'

export type BayView = { labelled: number; loaded: number; arrived: boolean; left: boolean; loading: boolean; morning: boolean }
export type Tracer = { inHand: boolean; sender?: [number, number, number]; turn?: number; signal: 0 | 1 | 2 }

/** Where the tracer lies when nobody has it. */
export const BENCH: [number, number, number] = [2.1, 0.975, -4.24]
const card = 0xa47c50, DOOR = { x: -6.78, z: 6.2 }

export function createBay(scene: THREE.Scene, camera: THREE.Camera) {
  // The trailer's open back, filling the doorway, with room for seven stacks of six.
  const lorry = new THREE.Group()
  const shell = new Kit()
  shell.box(-0.09, 0, 0, 0.02, 2.2, 2.2, 0x59616b)
  shell.box(0.02, 0.86, 0, 0.22, 0.04, 2.1, 0x8b9197, { surface: 'metal' })
  for (const z of [-1.1, 1.1]) shell.box(0.02, 0, z, 0.24, 2.2, 0.09, 0xb9bec4, { surface: 'metal' })
  shell.box(0.02, 2.14, 0, 0.24, 0.09, 2.2, 0xb9bec4, { surface: 'metal' })
  shell.box(0.02, 0, 0, 0.24, 0.09, 2.2, 0x565c63, { surface: 'metal' })
  for (const z of [-0.85, 0.85]) shell.box(0.15, 0.02, z, 0.03, 0.09, 0.24, 0xb0362c, { surface: 'glow', power: 1.4 })
  shell.build(lorry, false)
  const box = new THREE.BoxGeometry(0.22, 0.24, 0.27), brown = new THREE.MeshStandardMaterial({ color: card, roughness: 0.85 }), white = new THREE.MeshStandardMaterial({ color: 0xf1efe6, roughness: 0.6 })
  const label = new THREE.BoxGeometry(0.004, 0.09, 0.13)
  const parcel = (into: THREE.Object3D, x: number, y: number, z: number) => {
    const g = new THREE.Group()
    const sticker = new THREE.Mesh(label, white)
    sticker.position.set(0.113, 0, 0)
    g.add(new THREE.Mesh(box, brown), sticker)
    g.position.set(x, y, z)
    into.add(g)
    return g
  }
  const aboard = Array.from({ length: 42 }, (_, i) => parcel(lorry, 0.04, 0.99 + Math.floor(i / 7) * 0.19, -0.9 + (i % 7) * 0.3))
  for (const p of aboard) p.scale.setScalar(0.75)
  lorry.position.set(DOOR.x - 1.4, 0, DOOR.z)
  scene.add(lorry)

  // Labelled parcels waiting beside the belt, and a few riding it to the door.
  const waiting = Array.from({ length: 42 }, (_, i) => parcel(scene, -3.55 + (i % 7) * 0.24, 0.12 + Math.floor(i / 21) * 0.25, 5.72 + (Math.floor(i / 7) % 3) * 0.29))
  const riding = [0, 1, 2, 3].map((i) => parcel(scene, -4.8 - i * 0.45, 1.02, 6.6))

  // The forklift and its driver, who shuttles parcels to the belt while there are any to take.
  const lift = new THREE.Group()
  const made = new Kit()
  made.box(0, 0.25, 0, 0.9, 0.65, 1.4, 0xd99a1f, { surface: 'satin' })
  for (const u of [-0.48, 0.48]) for (const v of [-0.45, 0.45]) made.box(u, 0, v, 0.16, 0.44, 0.44, 0x14161a)
  for (const u of [-0.4, 0.4]) for (const v of [-0.1, 0.55]) made.box(u, 0.9, v, 0.05, 1.15, 0.05, 0x4a5259, { surface: 'metal' })
  made.box(0, 2.05, 0.22, 0.95, 0.05, 0.75, 0x4a5259, { surface: 'metal' })
  for (const u of [-0.28, 0.28]) { made.box(u, 0, -0.78, 0.07, 1.9, 0.07, 0x8b9197, { surface: 'metal' }); made.box(u, 0.08, -1.25, 0.12, 0.05, 0.9, 0x8b9197, { surface: 'metal' }) }
  made.box(0, 0.9, 0.35, 0.42, 0.1, 0.4, 0x2d3236)
  made.build(lift, false)
  const efua = createPerson(cast.efuaOsei, { pose: 'sit', seat: 0.5 })
  efua.group.position.set(0, 0.5, 0.3)
  efua.group.rotation.y = Math.PI
  lift.add(efua.group)
  const carried = parcel(lift, 0, 0.3, -1.3)
  const HOME = new THREE.Vector3(3, 0, 7.6), BELT = new THREE.Vector3(-1.6, 0, 7.55)
  lift.position.copy(HOME)
  lift.rotation.y = -0.5
  scene.add(lift)

  // The tracer: probe and sender lie together on the bench until one is taken or clipped on.
  const tracer = createCableTracer(THREE)
  const bench = new THREE.Vector3(...BENCH)
  scene.add(tracer.probe, tracer.sender)

  let view: BayView = { labelled: 0, loaded: 0, arrived: false, left: false, loading: false, morning: false }
  let held: Tracer = { inHand: false, signal: 0 }
  let driving = 0, at = 0, belt = 0

  const place = () => {
    const { probe, sender } = tracer
    if (held.inHand) {
      camera.add(probe)
      probe.position.set(0.17, -0.15, -0.4)
      probe.rotation.set(0.12, 0.22, 0)
      probe.scale.setScalar(0.85)
    } else {
      scene.add(probe)
      probe.position.copy(bench)
      probe.rotation.set(0, 0.4, 0)
      probe.scale.setScalar(1.3)
    }
    if (held.sender) {
      // Clipped on the socket it stays, whoever walks off with the probe.
      scene.add(sender)
      sender.position.set(...held.sender)
      sender.rotation.set(Math.PI / 2, held.turn ?? 0, 0, 'YXZ')
      sender.translateY(0.035)
      sender.scale.setScalar(1.2)
    } else if (held.inHand) {
      camera.add(sender)
      sender.position.set(0.25, -0.17, -0.42)
      sender.rotation.set(0.5, -0.3, 0)
      sender.scale.setScalar(0.65)
    } else {
      scene.add(sender)
      sender.position.set(bench.x + 0.11, bench.y, bench.z)
      sender.rotation.set(0, -0.2, 0)
      sender.scale.setScalar(1.3)
    }
    probe.userData.setState(!held.inHand || !held.sender ? 'off' : held.signal === 2 ? 'signalStrong' : 'tone')
  }
  place()

  return {
    show(next: BayView) {
      view = next
      aboard.forEach((p, i) => { p.visible = i < Math.floor(next.loaded) })
      waiting.forEach((p, i) => { p.visible = next.morning && i < Math.floor(next.labelled - next.loaded) })
      for (const p of riding) p.visible = next.loading
      lift.visible = true
    },
    trace(next: Tracer) { held = next; place() },
    tick(dt: number) {
      // The lorry backs in from behind the wall, and pulls out the same way.
      const want = view.arrived && !view.left ? DOOR.x : DOOR.x - 1.4
      lorry.position.x += THREE.MathUtils.clamp(want - lorry.position.x, -dt * 0.6, dt * 0.6)
      lorry.visible = lorry.position.x > DOOR.x - 1.3
      if (view.loading) {
        belt = (belt + dt * 0.45) % 0.45
        riding.forEach((p, i) => { p.position.x = -4.75 - i * 0.45 - belt })
      }
      const working = view.morning && !view.left && view.labelled - view.loaded >= 1
      // Out to the belt, a pause to set down, and back.
      if (working || driving % 1 > 0.01) driving = (driving + dt / 9) % 1
      const there = THREE.MathUtils.smoothstep(driving < 0.5 ? driving * 2.6 : (1 - driving) * 2.6, 0, 1)
      lift.position.lerpVectors(HOME, BELT, there)
      // Forks forward on the way out: it turns from where it is parked.
      at = THREE.MathUtils.lerp(-0.5, Math.PI / 2, THREE.MathUtils.clamp(there * 2.5, 0, 1))
      lift.rotation.y = at
      carried.visible = working && driving < 0.45
      efua.update(dt)
    },
    /** Where the forklift is just now, for its noise. */
    lift: () => lift.position.toArray() as [number, number, number],
  }
}
