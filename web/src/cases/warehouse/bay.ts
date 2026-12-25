/** What moves in the bay: the lorry at door one, the parcels, the forklift with Efua on it, and the cable tracer. */
import * as THREE from 'three'
import createCableTracer from './tracerModel'
import { cast, createPerson } from '../../places/people'
import { createForklift, createLorry } from './dock'
import { painted, screenMaterial } from '../../night/textures'

export type BayView = {
  labelled: number; loaded: number; arrived: boolean; left: boolean; loading: boolean; morning: boolean
  /** What the board over the floor says: the time, when the lorry goes, and what is not working. */
  clock: string; leaves: string; labels: boolean; scanners: boolean; lastCall: boolean
  /** Dana has given up waiting and is coming to find you. */
  fetching: boolean
  /** Parcels that have come down to the bench and have no label yet. */
  unlabelled: number
}
export type Tracer = { inHand: boolean; sender?: [number, number, number]; turn?: number; signal: 0 | 1 | 2 }

/** Where the tracer lies when nobody has it. */
export const BENCH: [number, number, number] = [2.1, 0.975, -4.24]
const card = 0xa47c50
/** How far across the yard the lorry is when it is not at the dock. */
const AWAY = 11

export function createBay(scene: THREE.Scene, camera: THREE.Camera) {
  // The lorry at door one, with room aboard for seven stacks of six.
  const lorry = createLorry()
  scene.add(lorry.group)
  let out = AWAY
  lorry.at(out)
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
  const aboard = Array.from({ length: 42 }, (_, i) => parcel(lorry.group, -0.55, 0.12 + Math.floor(i / 7) * 0.245, -0.9 + (i % 7) * 0.3))

  // Labelled parcels waiting beside the belt, and a few riding it to the door.
  const waiting = Array.from({ length: 42 }, (_, i) => parcel(scene, -3.55 + (i % 7) * 0.24, 0.12 + Math.floor(i / 21) * 0.25, 5.72 + (Math.floor(i / 7) % 3) * 0.29))
  const riding = [0, 1, 2, 3].map((i) => parcel(scene, -4.8 - i * 0.45, 1.02, 6.6))

  let view: BayView = { labelled: 0, loaded: 0, arrived: false, left: false, loading: false, morning: false, clock: '', leaves: '', labels: true, scanners: true, lastCall: false, unlabelled: 0, fetching: false }

  // What has no label heaps up in front of the bench, plain cardboard, and goes again as the printer catches up.
  const plain = new THREE.MeshStandardMaterial({ color: 0x8f6a40, roughness: 0.9 })
  const heap = Array.from({ length: 42 }, (_, i) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.24, 0.31), plain)
    p.position.set(4.3 + (i % 3) * 0.36 + (Math.floor(i / 9) % 2) * 0.05, 0.12 + Math.floor(i / 9) * 0.245, 2.35 + (Math.floor(i / 3) % 3) * 0.36)
    p.rotation.y = ((i * 7) % 5 - 2) * 0.07
    p.castShadow = p.receiveShadow = true
    p.visible = false
    scene.add(p)
    return p
  })

  // The dispatch board, high on the back wall where it is seen from anywhere on the floor.
  const board = painted(1024, 400, (g, w, h) => {
    const v = view, bad = '#ff6b5e', good = '#7fe0a0', ink = '#eef2f4'
    g.fillStyle = '#0c1014'
    g.fillRect(0, 0, w, h)
    const line = (text: string, y: number, color: string, size = 58, x = 36) => { g.fillStyle = color; g.font = `700 ${size}px "Source Sans 3 Variable", sans-serif`; g.fillText(text, x, y, w - x - 20) }
    line(`DOOR 1 · ${v.clock}`, 72, ink)
    line(v.left ? 'LORRY GONE' : v.lastCall ? `LAST CALL · GOES ${v.leaves}` : `LORRY GOES ${v.leaves}`, 72, v.lastCall && !v.left ? bad : ink, 58, 420)
    line(`LABELLED ${Math.floor(v.labelled)}/42`, 176, v.labels ? good : bad, 72)
    line(v.labels ? 'PRINTER OK' : 'PRINTER OFFLINE', 176, v.labels ? good : bad, 54, 560)
    line(`ABOARD ${Math.floor(v.loaded)}/42`, 276, v.scanners ? good : bad, 72)
    line(v.scanners ? 'SCANNERS OK' : 'SCANNERS OFFLINE', 276, v.scanners ? good : bad, 54, 560)
    const short = 42 - Math.floor(v.loaded)
    if (v.left) {
      g.fillStyle = short ? '#8e1f17' : '#1d5c38'
      g.fillRect(0, 100, w, h - 100)
      line('LORRY GONE', 236, '#fff', 132)
      return line(short ? `${short} PARCELS LEFT BEHIND` : 'ALL PARCELS ABOARD', 348, '#fff', 66)
    }
    line(v.left ? (short ? `${short} PARCELS LEFT BEHIND` : 'ALL PARCELS GONE') : v.unlabelled >= 1 ? `${Math.floor(v.unlabelled)} WAITING FOR A LABEL` : 'BENCH CLEAR', 366, v.left ? (short ? bad : good) : v.unlabelled >= 8 ? '#ffc34a' : ink, 54)
  })
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.45, 0.96), screenMaterial(board.texture, 0.95))
  screen.position.set(3.2, 2.24, -0.36)
  // Its casing, which reaches back to the wall.
  const casing = new THREE.Mesh(new THREE.BoxGeometry(2.51, 1.02, 0.065), new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.6 }))
  casing.position.set(3.2, 2.24, -0.3975)
  scene.add(screen, casing)
  let painting = ''

  // Red lamps that blink where something is dead: on the printer, the scanner charging table and the pillar's access point.
  const alarm = new THREE.MeshBasicMaterial({ color: 0xff3b2e, fog: false })
  const lampAt = (x: number, y: number, z: number, size = 0.05) => {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(size / 2, 10, 8), alarm)
    lamp.position.set(x, y, z)
    scene.add(lamp)
    return lamp
  }
  const printerAlarm = [lampAt(6.05, 1.177, 3.45, 0.06)]
  const scannerAlarm = [lampAt(-5.92, 1.024, 0.43), lampAt(-5.28, 1.024, 0.43), lampAt(0, 2.5, 3.72, 0.11)]
  for (const l of [...printerAlarm, ...scannerAlarm]) l.visible = false

  // The forklift and its driver, who shuttles parcels to the belt while there are any to take.
  const truck = createForklift(), lift = truck.group
  const efua = createPerson(cast.efuaOsei, { pose: 'drive', seat: 0.5 })
  efua.group.position.set(0, 0.47, 0.18)
  efua.group.rotation.y = Math.PI
  lift.add(efua.group)
  const carried = parcel(lift, 0, 0.19, -1.45)
  const HOME = new THREE.Vector3(3, 0, 7.6), BELT = new THREE.Vector3(-1.6, 0, 7.55)
  lift.position.copy(HOME)
  lift.rotation.y = -0.5
  scene.add(lift)

  // The tracer: probe and sender lie together on the bench until one is taken or clipped on.
  const tracer = createCableTracer(THREE)
  const bench = new THREE.Vector3(...BENCH)
  tracer.probe.userData.object = 'tracer probe'
  tracer.sender.userData.object = 'tracer sender'
  scene.add(tracer.probe, tracer.sender)

  let held: Tracer = { inHand: false, signal: 0 }
  let driving = 0, at = 0, belt = 0, time = 0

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
      heap.forEach((p, i) => { p.visible = next.morning && i < Math.floor(next.unlabelled) })
      screen.visible = next.morning
      const says = JSON.stringify([next.clock, next.leaves, Math.floor(next.labelled), Math.floor(next.loaded), next.labels, next.scanners, next.lastCall, next.left, Math.floor(next.unlabelled)])
      if (says !== painting) { painting = says; board.paint() }
    },
    trace(next: Tracer) { held = next; place() },
    tick(dt: number) {
      // The lorry backs in across the yard, and pulls out the same way.
      const want = view.arrived && !view.left ? 0 : AWAY
      out += THREE.MathUtils.clamp(want - out, -dt * 1.5, dt * 1.1)
      lorry.at(out)
      lorry.group.visible = out < AWAY - 0.1
      time += dt
      const blink = time % 1 < 0.6
      for (const l of printerAlarm) l.visible = view.morning && !view.labels && blink
      for (const l of scannerAlarm) l.visible = view.morning && !view.scanners && blink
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
      truck.beacon(working, time)
      efua.update(dt)
    },
    /** Where the forklift is just now, for its noise. */
    lift: () => lift.position.toArray() as [number, number, number],
  }
}
