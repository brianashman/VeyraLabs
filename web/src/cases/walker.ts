import * as THREE from 'three'
import { EYE, floorPlan } from '../night/walk'
import { createPlaceSound, type Deed, type Levels, type Scape } from '../places/sound'

/** Something in a place that can be aimed at and used. */
export type Aimable = { at: [number, number, number]; box: [number, number, number] }
export type Walkable<S extends Aimable> = {
  spots: S[]
  start: { x: number; z: number; yaw: number }
  /** Spots that are there for this job. All of them, if not said. */
  active?: (spot: S) => boolean
  /** The key an amber dot is kept under, for spots that have one. */
  dot: (spot: S) => string | undefined
  /** Spots that are outlined when aimed at, because they are small and close together. */
  framed?: (spot: S) => boolean
  /** Called every frame, for what blinks. */
  tick?: (now: number) => void
  /** What the place sounds like, and what using a spot sounds like. */
  sound?: Scape
  noise?: (spot: S) => Deed | undefined
}

/** Draws a place and lets it be walked through. The page is told what is in front of the eye and what was used. */
export function createWalk<S extends Aimable>(host: HTMLElement, make: (scene: THREE.Scene) => Walkable<S>, on: { aim: (spot?: S) => void; use: (spot: S) => void; locked: (yes: boolean) => void }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  let ratio = Math.min(window.devicePixelRatio, 1.5)
  renderer.setPixelRatio(ratio)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.92
  renderer.domElement.className = 'block h-full w-full touch-none'
  host.append(renderer.domElement)
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x0d121b)
  const camera = new THREE.PerspectiveCamera(72, 1, 0.05, 60)
  const place = make(scene)
  const start = place.start, active = place.active ?? (() => true)
  // What is solid enough to hide a thing from the eye, and to stop the walker.
  const solid = scene.children.filter((o) => o instanceof THREE.InstancedMesh && !o.userData.seeThrough)
  const plan = floorPlan(scene)
  const sound = place.sound && createPlaceSound(place.sound)
  const facing = new THREE.Vector3()
  const act = (spot: S) => {
    const deed = place.noise?.(spot)
    if (deed) sound?.did(deed, spot.at)
    on.use(spot)
  }
  const boxes = place.spots.map((spot) => ({ spot, box: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...spot.at), new THREE.Vector3(...spot.box)) }))

  // An amber mark over what can be read; it dims once it has been. The frame marks the port or socket aimed at.
  const dots = new Map(boxes.flatMap(({ spot }) => {
    const key = place.dot(spot)
    if (key === undefined) return []
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), new THREE.MeshBasicMaterial({ color: 0xefb85f }))
    dot.position.set(spot.at[0], spot.at[1] + spot.box[1] / 2 + 0.07, spot.at[2])
    scene.add(dot)
    return [[key, Object.assign(dot, { userData: { spot } })] as const]
  }))
  const frame = new THREE.Box3Helper(new THREE.Box3(), 0xffd27a)
  frame.visible = false
  scene.add(frame)

  camera.position.set(start.x, EYE, start.z)
  let yaw = start.yaw, pitch = -0.08, aimed: S | undefined, paused = false
  const held = new Set<string>()
  const ray = new THREE.Raycaster(), ahead = new THREE.Vector2(), hit = new THREE.Vector3()
  const locked = () => document.pointerLockElement === renderer.domElement
  const look = (dx: number, dy: number) => {
    yaw -= dx * 0.0022
    pitch = THREE.MathUtils.clamp(pitch - dy * 0.0022, -1.3, 1.3)
  }
  let dragging = false
  const move = (e: PointerEvent) => { if (!paused && (locked() || dragging)) look(e.movementX, e.movementY) }
  const down = () => {
    if (paused) return
    dragging = true
    if (locked()) { if (aimed) act(aimed) } else void Promise.resolve(renderer.domElement.requestPointerLock()).catch(() => {})
  }
  const up = () => { dragging = false }
  const key = (e: KeyboardEvent) => {
    if (paused || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement) return
    const name = e.key.toLowerCase()
    if ((name === 'e' || name === 'enter') && !e.repeat && aimed && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); act(aimed) }
    else if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(name)) { e.preventDefault(); held.add(name) }
  }
  const release = (e: KeyboardEvent) => held.delete(e.key.toLowerCase())
  const changed = () => on.locked(locked())
  renderer.domElement.addEventListener('pointerdown', down)
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('keydown', key)
  window.addEventListener('keyup', release)
  document.addEventListener('pointerlockchange', changed)

  const resize = new ResizeObserver(() => {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight)
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  })
  resize.observe(host)

  let last = performance.now()
  // A machine that cannot keep up draws fewer pixels. It never goes back up, so the picture does not pump.
  let gaps: number[] = [], settling = 30
  const keepUp = (gap: number) => {
    // A hidden tab's long gaps say nothing about the machine.
    if (gap > 1000 || settling-- > 0) return
    gaps.push(gap)
    if (gaps.length < 40) return
    const median = gaps.sort((a, b) => a - b)[20]
    gaps = []
    if (median < 24 || ratio <= 0.6) return
    ratio = Math.max(0.6, ratio * (median > 40 ? 0.65 : 0.8))
    renderer.setPixelRatio(ratio)
    renderer.setSize(Math.max(1, host.clientWidth), Math.max(1, host.clientHeight), false)
    settling = 10
  }
  renderer.setAnimationLoop((now) => {
    keepUp(now - last)
    const delta = Math.min(0.05, (now - last) / 1000)
    last = now
    if (!paused) {
      const forward = Number(held.has('w') || held.has('arrowup')) - Number(held.has('s') || held.has('arrowdown'))
      const side = Number(held.has('d')) - Number(held.has('a'))
      yaw += (Number(held.has('arrowleft')) - Number(held.has('arrowright'))) * delta * 2
      if (forward || side) {
        const speed = (2.8 * delta) / Math.hypot(forward, side)
        plan.step(camera.position, (-Math.sin(yaw) * forward + Math.cos(yaw) * side) * speed, (-Math.cos(yaw) * forward - Math.sin(yaw) * side) * speed)
      }
    }
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
    camera.getWorldDirection(facing)
    sound?.listen([camera.position.x, camera.position.y, camera.position.z], [facing.x, facing.y, facing.z])
    // The nearest thing under the middle of the view, within an arm and a step.
    ray.setFromCamera(ahead, camera)
    let best: (typeof boxes)[number] | undefined, far = 2.7
    for (const entry of boxes) {
      if (!active(entry.spot) || !ray.ray.intersectBox(entry.box, hit)) continue
      const d = hit.distanceTo(camera.position)
      if (d >= far) continue
      const inFront = ray.intersectObjects(solid, false)[0]
      if (inFront && inFront.distance < d - 0.14) continue
      far = d
      best = entry
    }
    frame.visible = !!best && !!place.framed?.(best.spot)
    if (best) frame.box.copy(best.box)
    if (best?.spot !== aimed) { aimed = best?.spot; on.aim(aimed) }
    place.tick?.(now)
    renderer.render(scene, camera)
  })

  return {
    /** After the place has changed: which dots show, all bright again. */
    redot: () => {
      for (const dot of dots.values()) {
        dot.visible = active(dot.userData.spot as S)
        ;(dot.material as THREE.MeshBasicMaterial).color.set(0xefb85f)
      }
    },
    /** While something is being read the walker stands still and the mouse is free. */
    pause: (yes: boolean) => {
      paused = yes
      held.clear()
      if (yes && locked()) document.exitPointerLock()
    },
    read: (id: string) => { (dots.get(id)?.material as THREE.MeshBasicMaterial | undefined)?.color.set(0x55606f) },
    sound: (next: Levels) => sound?.choose(next),
    /** For the playthrough: stand somewhere walkable and look at a spot. Returns how far the floor there is from where asked. */
    visit: (index: number, x: number, z: number) => {
      const [wx, wz] = plan.nearest(x, z, [start.x, start.z])
      camera.position.set(wx, EYE, wz)
      const [a, b, c] = place.spots[index].at
      yaw = Math.atan2(-(a - wx), -(c - wz))
      pitch = Math.atan2(b - EYE, Math.hypot(a - wx, c - wz))
      return Math.hypot(wx - x, wz - z)
    },
    /** For measuring: the heaviest view from anywhere walkable. Leaves the eye there. */
    busiest: () => {
      let worst = { calls: 0, triangles: 0, x: 0, z: 0, yaw: 0, score: -1 }
      const tried = new Set<string>()
      renderer.info.autoReset = false
      for (let x = -20; x <= 20; x += 1.5) for (let z = -20; z <= 20; z += 1.5) {
        const [wx, wz] = plan.nearest(x, z, [start.x, start.z])
        const key = `${wx.toFixed(1)} ${wz.toFixed(1)}`
        if (tried.has(key)) continue
        tried.add(key)
        camera.position.set(wx, EYE, wz)
        for (let k = 0; k < 8; k++) {
          camera.rotation.set(-0.08, (k * Math.PI) / 4, 0, 'YXZ')
          renderer.info.reset()
          renderer.render(scene, camera)
          const { calls, triangles } = renderer.info.render
          const score = calls * 1000 + triangles
          if (score > worst.score) worst = { calls, triangles, x: wx, z: wz, yaw: (k * Math.PI) / 4, score }
        }
      }
      renderer.info.autoReset = true
      camera.position.set(worst.x, EYE, worst.z)
      yaw = worst.yaw
      pitch = -0.08
      let meshes = 0, lights = 0
      scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes++; if ((o as THREE.PointLight).isPointLight) lights++ })
      return { ...worst, meshes, lights, shadows: renderer.shadowMap.enabled }
    },
    spots: place.spots,
    /** For screenshots: stand somewhere walkable and look at a point. */
    stand: (x: number, z: number, [a, b, c]: [number, number, number]) => {
      const [wx, wz] = plan.nearest(x, z, [start.x, start.z])
      camera.position.set(wx, EYE, wz)
      yaw = Math.atan2(-(a - wx), -(c - wz))
      pitch = Math.atan2(b - EYE, Math.hypot(a - wx, c - wz))
      return Math.hypot(wx - x, wz - z)
    },
    dispose: () => {
      renderer.setAnimationLoop(null)
      sound?.dispose()
      resize.disconnect()
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', release)
      document.removeEventListener('pointerlockchange', changed)
      if (locked()) document.exitPointerLock()
      scene.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose() })
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
