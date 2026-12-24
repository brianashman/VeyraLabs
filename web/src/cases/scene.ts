import * as THREE from 'three'
import { Kit, panel } from '../night/kit'
import { contactShadows, dress, glints, spare } from '../places/look'
import { painted, screenMaterial } from '../night/textures'
import { EYE, floorPlan } from '../night/walk'
import { createPlaceSound, type Deed } from '../places/sound'
import { loose } from '../places/loose'
import type { Evidence, Place } from './types'

const SANS = '"Source Sans 3 Variable", sans-serif'

function paper(scene: THREE.Scene, p: Evidence['sheet'], lines: string[]) {
  const width = 512, height = Math.round((width * p.h) / p.w), size = p.size
  const drawn = painted(width, height, (g) => {
    g.fillStyle = p.paper ?? '#eeece0'
    g.fillRect(0, 0, width, height)
    g.fillStyle = '#1c211f'
    g.textBaseline = 'top'
    lines.forEach((line, i) => {
      g.font = `${i ? 500 : 700} ${size}px ${SANS}`
      g.fillText(line, 22, 20 + i * size * 1.35, width - 40)
    })
  })
  const sheet = panel(scene, p.w, p.h, screenMaterial(drawn.texture, 0.85), new THREE.Vector3(...p.at), p.flat ? 0 : p.turn ?? 0)
  if (p.tilt) sheet.rotation.x = p.tilt
  if (p.flat) sheet.rotation.set(-Math.PI / 2, 0, p.turn ?? 0)
}

/** Draws one case and lets it be walked through. The page is told what is in front of the eye and what was used. */
export function createCaseScene(host: HTMLElement, place: Place, items: Evidence[], on: { aim: (item?: Evidence) => void; use: (item: Evidence) => void; locked: (yes: boolean) => void },
  /** Adds things that move by themselves: returns what to run every frame. */
  attach?: (scene: THREE.Scene, camera: THREE.Camera, play: (deed: Deed, at: [number, number, number]) => void) => (dt: number) => void) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
  renderer.domElement.className = 'block h-full w-full touch-none'
  host.append(renderer.domElement)
  const scene = new THREE.Scene()
  dress(renderer, scene, place.look)
  const sound = createPlaceSound(place.scape)
  const facing = new THREE.Vector3()
  const take = (item: Evidence) => {
    sound.did(item.id === 'console' || item.id === 'screen' ? 'computer' : 'paper', item.at)
    on.use(item)
  }
  const camera = new THREE.PerspectiveCamera(72, 1, 0.05, 60)
  const kit = new Kit()
  const people = place.build(kit, scene) ?? []
  kit.build(scene)
  // What was built, to tell whether a wall or a cabinet is between the eye and a sheet.
  const solid = scene.children.filter((o) => o instanceof THREE.InstancedMesh)
  for (const item of items) paper(scene, item.sheet, item.lines)
  const plan = floorPlan(scene)
  // After the walking plan, which is made from the built boxes only.
  contactShadows(scene, solid, place.look.floor)
  glints(scene, solid)
  const boxes = items.map((item) => ({ item, box: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...item.at), new THREE.Vector3(...item.box)) }))
  // A small mark over each thing that can be read; it dims once it has been.
  const dots = new Map(boxes.map(({ item }) => {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), new THREE.MeshBasicMaterial({ color: 0xefb85f, depthTest: true }))
    dot.position.set(item.at[0], item.at[1] + item.box[1] / 2 + 0.09, item.at[2])
    // People and things to handle need no mark: they are plain to see.
    dot.visible = !['talk', 'hand'].includes((item as { tool?: string }).tool ?? '')
    scene.add(dot)
    return [item.id, dot]
  }))

  camera.position.set(place.start.x, EYE, place.start.z)
  let yaw = place.start.yaw, pitch = -0.08, aimed: Evidence | undefined, paused = false
  const held = new Set<string>()
  const ray = new THREE.Raycaster(), ahead = new THREE.Vector2(), hit = new THREE.Vector3()
  let attending: THREE.Vector3 | undefined
  const moving = attach?.(scene, camera, sound.did)
  /** Turns gently to whoever is speaking and steps back, so their face stays above the words at the foot of the view. */
  const attend = (face: THREE.Vector3, delta: number) => {
    const dx = face.x - camera.position.x, dz = face.z - camera.position.z, far = Math.hypot(dx, dz)
    const ease = 1 - Math.exp(-delta * 5)
    if (far > 0.01 && far < 2.1) {
      const back = Math.min(2.1 - far, delta * 1.8) / far
      plan.step(camera.position, -dx * back, -dz * back)
    }
    const turn = Math.atan2(-dx, -dz) - yaw
    yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * ease
    // The face sits a third of the way from the middle of the view to its top.
    const up = Math.atan2(face.y - camera.position.y, far) - Math.atan(0.42 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)))
    pitch += (THREE.MathUtils.clamp(up, -1.3, 1.3) - pitch) * ease
  }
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
    if (locked()) { if (aimed) take(aimed) } else void Promise.resolve(renderer.domElement.requestPointerLock()).catch(() => {})
  }
  const up = () => { dragging = false }
  const key = (e: KeyboardEvent) => {
    if (paused || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement) return
    const name = e.key.toLowerCase()
    if ((name === 'e' || name === 'enter') && !e.repeat && aimed && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); take(aimed) }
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

  /** What can be read from where the eye is now: the nearest thing under the middle of the view, within reach. */
  const aimAt = () => {
    ray.setFromCamera(ahead, camera)
    let best: Evidence | undefined, far = 2.6
    for (const { item, box } of boxes) {
      if (!ray.ray.intersectBox(box, hit)) continue
      const d = hit.distanceTo(camera.position)
      if (d >= far) continue
      const inFront = ray.intersectObjects(solid, false)[0]
      // A sheet lies on what holds it, so something a few centimetres short of the box is not in the way.
      if (inFront && inFront.distance < d - 0.12) continue
      far = d
      best = item
    }
    return best
  }
  /** Stands the eye somewhere a walker can get to and from which this can be read. False if there is no such place. */
  const see = (id: string) => {
    const item = items.find((i) => i.id === id)
    if (!item) return false
    // Square in front of what is written first, and further back from a wide sheet.
    for (const r of [Math.max(1, item.sheet.w * 1.5), 1, 0.8, 1.3, 0.65, 1.6, 2]) for (let k = 0; k < 24; k++) {
      const a = (item.sheet.turn ?? 0) + (k / 24) * Math.PI * 2
      const [x, z] = plan.nearest(item.at[0] + Math.sin(a) * r, item.at[2] + Math.cos(a) * r, [place.start.x, place.start.z])
      const dx = item.at[0] - x, dz = item.at[2] - z
      camera.position.set(x, EYE, z)
      yaw = Math.atan2(-dx, -dz)
      pitch = THREE.MathUtils.clamp(Math.atan2(item.at[1] - EYE, Math.hypot(dx, dz)), -1.3, 1.3)
      camera.rotation.set(pitch, yaw, 0, 'YXZ')
      camera.updateMatrixWorld()
      if (aimAt()?.id === id) return true
    }
    return false
  }
  // Lets a test walk the case without a mouse.
  const stand = (x: number, z: number, turn: number, up = -0.1) => {
    ;[camera.position.x, camera.position.z] = plan.nearest(x, z, [place.start.x, place.start.z])
    yaw = turn
    pitch = up
  }
  // And time it: the graphics card's milliseconds for one frame, with nothing waiting on the display.
  const bench = (frames: number) => {
    const gl = renderer.getContext(), pixel = new Uint8Array(4), from = performance.now()
    for (let i = 0; i < frames; i++) renderer.render(scene, camera)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    return (performance.now() - from) / frames
  }
  Object.assign(host, { see, stand, bench, loose: () => loose(scene) })
  // Timed once the view has its size. The first frames build the shaders, so they are not counted.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    bench(2)
    spare(renderer, scene, bench(5))
    renderer.setSize(Math.max(1, host.clientWidth), Math.max(1, host.clientHeight), false)
  }))
  let wasLocked = false

  let last = performance.now()
  renderer.setAnimationLoop((now) => {
    const delta = Math.min(0.05, (now - last) / 1000)
    last = now
    if (!paused) {
      const forward = Number(held.has('w') || held.has('arrowup')) - Number(held.has('s') || held.has('arrowdown'))
      const side = Number(held.has('d')) - Number(held.has('a'))
      yaw += (Number(held.has('arrowleft')) - Number(held.has('arrowright'))) * delta * 2
      if (forward || side) {
        const speed = (2.6 * delta) / Math.hypot(forward, side)
        plan.step(camera.position, (-Math.sin(yaw) * forward + Math.cos(yaw) * side) * speed, (-Math.cos(yaw) * forward - Math.sin(yaw) * side) * speed)
      }
    }
    if (attending) attend(attending, delta)
    moving?.(delta)
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
    camera.getWorldDirection(facing)
    sound.listen([camera.position.x, camera.position.y, camera.position.z], [facing.x, facing.y, facing.z])
    for (const one of people) {
      // Someone close by looks up.
      one.lookAt(one.group.position.distanceToSquared(camera.position) < 9 ? camera.position : undefined)
      one.update(delta)
    }
    const best = aimAt()
    if (best !== aimed) { aimed = best; on.aim(best) }
    renderer.render(scene, camera)
  })

  return {
    /** How loud the place is. */
    sound: sound.choose,
    /** Looks at whoever is speaking until called with nothing. */
    attend: (face?: [number, number, number]) => { attending = face && new THREE.Vector3(...face) },
    /** Something that happens without a spot being used, such as a door. */
    did: sound.did,
    /** While something is being read the walker stands still and the mouse is free. */
    pause: (yes: boolean) => {
      paused = yes
      held.clear()
      if (yes && locked()) {
        wasLocked = true
        document.exitPointerLock()
      } else if (!yes && wasLocked) {
        // The mouse was taken to read, not let go by the reader, so it goes back.
        wasLocked = false
        void Promise.resolve(renderer.domElement.requestPointerLock()).catch(() => {})
      }
    },
    read: (id: Evidence['id']) => { (dots.get(id)?.material as THREE.MeshBasicMaterial | undefined)?.color.set(0x55606f) },
    dispose: () => {
      renderer.setAnimationLoop(null)
      sound.dispose()
      resize.disconnect()
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', release)
      document.removeEventListener('pointerlockchange', changed)
      if (locked()) document.exitPointerLock()
      scene.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose() })
      scene.environment?.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
