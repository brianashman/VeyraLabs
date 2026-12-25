import { jointsNow, type Person } from '../places/people'
import { talkEye } from '../places/converse'
import * as THREE from 'three'
import { feel, keyOf, roomKeys, elsewhere, takeMouse, pause } from '../places/feel'
import { evenTurn, reports } from '../places/evenTurn'
import { keepDrawing } from '../places/quality'
import { rateMeter } from '../places/rate'
import { inUse } from '../places/inUse'
import { everySoOften } from '../places/thrifty'
import { prepareRoom } from '../places/warm'
import { releaseRoom } from '../places/release'
import { createFinish, type Mood } from '../places/finish'
import { EYE, floorPlan } from '../night/walk'
import { loose } from '../places/loose'
import { audit } from '../stage/audit'
import { settle, flicker, snug, typists, unseen } from '../stage/stage'
import { createPlaceSound, type Deed, type Levels, type Scape } from '../places/sound'

/** Something in a place that can be aimed at and used. */
export type Aimable = { at: [number, number, number]; box: [number, number, number] }
export type Walkable<S extends Aimable> = {
  spots: S[]
  start: { x: number; z: number; yaw: number }
  /** Spots that are there for this job. All of them, if not said. */
  active?: (spot: S) => boolean
  /** Called every frame, for what blinks. */
  tick?: (now: number) => void
  /** Frees what the place made for itself. */
  dispose?: () => void
  /** What the place sounds like, and what using a spot sounds like. */
  sound?: Scape
  noise?: (spot: S) => Deed | undefined
  /** How far the place reaches, if it is larger than the night office. */
  bounds?: Parameters<typeof floorPlan>[1]
  /** Where something that opens is shut just now. */
  shut?: (x: number, z: number) => boolean
  /** Drawn with the finishing passes, in this mood. */
  mood?: Mood
  /** What needs the renderer or the built boxes: reflections, and the darkening where things stand on the floor. */
  finish?: (renderer: THREE.WebGLRenderer, solid: THREE.Object3D[]) => void
}

/** Draws a place and lets it be walked through. The page is told what is in front of the eye and what was used. */
export function createWalk<S extends Aimable>(host: HTMLElement, make: (scene: THREE.Scene, body: { camera: THREE.Camera; play: (deed: Deed, at: [number, number, number]) => void }) => Walkable<S>, on: { aim: (spot?: S) => void; use: (spot: S) => void; locked: (yes: boolean) => void }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.92
  renderer.domElement.className = 'block h-full w-full touch-none'
  host.append(renderer.domElement)
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x0d121b)
  const camera = new THREE.PerspectiveCamera(72, 1, 0.05, 60)
  // Set once the place is made, and heard from then on.
  let sound: ReturnType<typeof createPlaceSound> | undefined
  const place = make(scene, { camera, play: (deed, at) => sound?.did(deed, at) })
  const start = place.start, active = place.active ?? (() => true)
  // The loose things are placed now that the place stands, and before anything is worked out from its boxes.
  const stage = settle(scene, host)
  // For tests: every person's joints as they are now.
  Object.assign(host, { people: () => jointsNow(scene) })
  // What is solid enough to hide a thing from the eye, and to stop the walker.
  const solid = scene.children.filter((o) => o instanceof THREE.InstancedMesh && !o.userData.seeThrough && !o.userData.loose)
  const plan = floorPlan(scene, place.bounds)
  place.finish?.(renderer, solid)
  sound = place.sound && createPlaceSound(place.sound)
  const facing = new THREE.Vector3()
  const act = (spot: S) => {
    const deed = place.noise?.(spot)
    if (deed) sound?.did(deed, spot.at)
    on.use(spot)
  }
  const boxes = place.spots.map((spot) => ({ spot, box: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...spot.at), new THREE.Vector3(...spot.box)) }))
  const outline = snug(scene)

  const frame = new THREE.Box3Helper(new THREE.Box3(), 0xffd27a)
  frame.visible = false
  scene.add(frame)

  camera.position.set(start.x, EYE, start.z)
  let yaw = start.yaw, pitch = -0.08, aimed: S | undefined, paused = false, covered = false
  const held = new Set<string>()
  /** While somebody is being talked to the eye goes where their face is clear to see, and afterwards back. */
  let talking: Person | undefined, eyeAt: THREE.Vector3 | undefined, stoodAt: THREE.Vector3 | undefined
  const mouth = new THREE.Vector3()
  const ray = new THREE.Raycaster(), ahead = new THREE.Vector2(), hit = new THREE.Vector3()
  const locked = () => document.pointerLockElement === renderer.domElement
  const look = (dx: number, dy: number) => {
    const turn = 0.0022 * feel.nightLook
    yaw -= dx * turn
    pitch = THREE.MathUtils.clamp(pitch - dy * turn * (feel.invertLook ? -1 : 1), -1.3, 1.3)
  }
  let dragging = false
  const smooth = evenTurn(look)
  const move = (e: PointerEvent) => {
    if (paused || !(locked() || dragging)) return
    if (feel.evenMouse && locked()) reports(e, smooth.add)
    else look(e.movementX, e.movementY)
  }
  const down = () => {
    // A click in the room takes the keys back from whatever had them.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    if (paused) return
    dragging = true
    if (locked()) { if (aimed) act(aimed) } else void takeMouse(renderer.domElement).catch(() => {})
  }
  const up = () => { dragging = false }
  const key = (e: KeyboardEvent) => {
    if (paused || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement) return
    const name = keyOf(e)
    if ((name === 'e' || name === 'enter') && !e.repeat && aimed && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); act(aimed) }
    else if (['w', 's', 'a', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(name)) { e.preventDefault(); held.add(name) }
    else if (!e.repeat && stage.key(name, camera)) e.preventDefault()
  }
  const release = (e: KeyboardEvent) => held.delete(keyOf(e))
  const changed = () => on.locked(locked())
  renderer.domElement.addEventListener('pointerdown', down)
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  const offKeys = roomKeys(key)
  // Focus gone elsewhere: nobody keeps walking on a key that is still down.
  const strayed = (e: FocusEvent) => { if (elsewhere(e.target)) held.clear() }
  const lost = () => held.clear()
  document.addEventListener('focusin', strayed)
  window.addEventListener('blur', lost)
  window.addEventListener('keyup', release)
  document.addEventListener('pointerlockchange', changed)

  const finish = place.mood && createFinish(renderer, scene, camera, place.mood)
  const resize = new ResizeObserver(() => {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight)
    renderer.setSize(w, h, false)
    finish?.setSize(w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  })
  resize.observe(host)

  /** What can change while the place is open. */
  const asSet = () => {
    renderer.toneMappingExposure = 0.92 * feel.brightness / 100
    if (camera.fov === feel.fieldOfView) return
    camera.fov = feel.fieldOfView
    camera.updateProjectionMatrix()
  }
  let last = performance.now()
  const drawing = keepDrawing(renderer, scene, host, camera)
  const due = everySoOften()
  const meter = rateMeter(host, renderer, () => inUse.name)
  const draw = () => finish ? finish.render(drawing.finish()) : renderer.render(scene, camera)
  // The lights and shadows of the chosen quality first: they are part of what the shaders are built for.
  drawing.frame(0)
  camera.rotation.set(pitch, yaw, 0, 'YXZ')
  let ready = false
  const warmed = prepareRoom(renderer, scene, camera, drawing, draw, !!finish).then(() => { ready = true })
  renderer.setAnimationLoop((now) => {
    if (!ready) { last = now; return }
    // Behind the menu ten pictures a second show a changed setting, and say nothing about speed.
    if (pause.held && now - last < 100) return
    drawing.frame(pause.held ? Infinity : now - last)
    if (paused || pause.held) smooth.clear()
    else smooth.frame(now)
    asSet()
    const delta = Math.min(0.05, (now - last) / 1000)
    // What falls is given the time that really passed.
    const real = Math.min(0.25, (now - last) / 1000)
    last = now
    if (!paused) {
      const forward = Number(held.has('w') || held.has('arrowup')) - Number(held.has('s') || held.has('arrowdown'))
      const side = Number(held.has('d')) - Number(held.has('a'))
      yaw += (Number(held.has('arrowleft')) - Number(held.has('arrowright'))) * delta * 2
      if (forward || side) {
        const speed = (2.8 * feel.nightWalk * delta) / Math.hypot(forward, side)
        const { x, z } = camera.position
        plan.step(camera.position, (-Math.sin(yaw) * forward + Math.cos(yaw) * side) * speed, (-Math.cos(yaw) * forward - Math.sin(yaw) * side) * speed)
        // Walking into it stops there; anyone already inside its reach may step back out.
        if (place.shut?.(camera.position.x, camera.position.z) && !place.shut(x, z)) camera.position.set(x, EYE, z)
        // Something loose in the way is shoved along, and holds the walker until it has gone.
        else if (stage.bump(camera.position, x, z)) camera.position.set(x, EYE, z)
      }
    }
    const goal = eyeAt ?? stoodAt
    if (goal) {
      camera.position.lerp(goal, 1 - Math.exp(-real * 5))
      // Walking off, or having arrived, puts the player back on their own feet.
      if (!eyeAt && (camera.position.distanceTo(goal) < 0.03 || !paused && ['w', 'a', 's', 'd'].some((k) => held.has(k)))) { camera.position.copy(goal); stoodAt = undefined }
    }
    const zoom = eyeAt ? 1.3 : 1
    if (Math.abs(camera.zoom - zoom) > 0.002) {
      camera.zoom += (zoom - camera.zoom) * (1 - Math.exp(-real * 4))
      camera.updateProjectionMatrix()
    }
    if (talking && eyeAt) {
      const face = talking.face(mouth), ease = 1 - Math.exp(-real * 5)
      const turned = Math.atan2(camera.position.x - face.x, camera.position.z - face.z)
      yaw += Math.atan2(Math.sin(turned - yaw), Math.cos(turned - yaw)) * ease
      // The face sits above the words at the foot of the view.
      const up = Math.atan2(face.y - camera.position.y, Math.hypot(face.x - camera.position.x, face.z - camera.position.z)) - Math.atan(0.35 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / camera.zoom)
      pitch += (THREE.MathUtils.clamp(up, -1.3, 1.3) - pitch) * ease
    }
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
    camera.getWorldDirection(facing)
    stage.update(real, camera, renderer, paused)
    sound?.listen([camera.position.x, camera.position.y, camera.position.z], [facing.x, facing.y, facing.z])
    // The nearest thing under the middle of the view, within an arm and a step.
    ray.setFromCamera(ahead, camera)
    let best: (typeof boxes)[number] | undefined, far = 2.7
    for (const entry of boxes) {
      // Somebody who walks about is aimed at where they are now.
      if ((entry.spot as { moves?: boolean }).moves) entry.box.setFromCenterAndSize(new THREE.Vector3(...entry.spot.at), new THREE.Vector3(...entry.spot.box))
      if (!active(entry.spot) || !ray.ray.intersectBox(entry.box, hit)) continue
      const d = hit.distanceTo(camera.position)
      if (d >= far) continue
      const inFront = ray.intersectObjects(solid, false)[0]
      if (inFront && inFront.distance < d - 0.14) continue
      far = d
      best = entry
    }
    // What is aimed at is outlined, which is how a thing that can be used shows itself.
    frame.visible = !!best && feel.aimOutline && !eyeAt
    if (best) frame.box.copy(outline(best.box))
    if (best?.spot !== aimed) { aimed = best?.spot; on.aim(aimed) }
    place.tick?.(now)
    // Nothing is painted that a whole screen lies over.
    if (!covered && due()) {
      draw()
      meter.frame(now)
      host.dataset.drawn = 'true'
    }
  })

  return {
    /** Every person's joints as they are now. */
    people: () => jointsNow(scene),
    stage,
    /** Talk to whoever stands nearest a spot; with none, step back. */
    converse: (at?: [number, number, number]) => {
      talking?.address(undefined)
      talking = undefined
      eyeAt = undefined
      if (!at) return
      let near = 1.2
      const nearby: Person[] = []
      scene.traverse((o) => {
        const actor = o.userData.actor as Person | undefined
        if (!actor || !o.visible) return
        const where = o.getWorldPosition(mouth), far = Math.hypot(where.x - at[0], where.z - at[2])
        if (far < near) { near = far; nearby.unshift(actor) }
      })
      talking = nearby[0]
      if (!talking) return
      eyeAt = talkEye(talking, stoodAt ?? camera.position, solid)
      if (!eyeAt) return
      stoodAt ??= camera.position.clone()
      talking.address(eyeAt)
    },
    /** Usable spots with nothing to see at them, for tools/stage-check.mjs. */
    audit: () => audit(scene),
    unseen: () => {
      const was = frame.visible
      frame.visible = false
      const found = unseen(scene, place.spots.filter((spot) => active(spot)).map((spot) => ({ name: `${"name" in spot && spot.name ? spot.name : JSON.stringify(spot).slice(0, 60)}`, at: spot.at, box: spot.box })))
      const hands = typists(scene)
      frame.visible = was
      return found.concat(hands, flicker(scene))
    },
    /** A screen fills the view, so the room need not be drawn. */
    cover: (yes: boolean) => { covered = yes },
    /** While something is being read the walker stands still and the mouse is free. */
    pause: (yes: boolean) => {
      paused = yes
      held.clear()
      if (yes && locked()) document.exitPointerLock()
    },
    sound: (next: Levels) => sound?.choose(next),
    /** A made sound once, and one that goes on until told to stop. */
    made: (name: string, at: [number, number, number], level?: number) => sound?.made(name, at, level),
    loop: (id: string, name: string, at: [number, number, number] | null, on: boolean, level?: number) => sound?.loop(id, name, at, on, level),
    /** Parts of the place can lose their noise, and things nobody touched can be heard. */
    silence: (which: (at: [number, number, number] | readonly [number, number, number]) => boolean) => sound?.silence(which),
    heard: (deed: Deed, at?: [number, number, number]) => sound?.did(deed, at ?? [camera.position.x, camera.position.y, camera.position.z]),
    /** For the playthrough: stand somewhere walkable and look at a spot. Returns how far the floor there is from where asked. */
    visit: (index: number, x: number, z: number) => {
      const [wx, wz] = plan.nearest(x, z, [start.x, start.z])
      camera.position.set(wx, EYE, wz)
      const [a, b, c] = place.spots[index].at
      yaw = Math.atan2(-(a - wx), -(c - wz))
      pitch = Math.atan2(b - EYE, Math.hypot(a - wx, c - wz))
      return Math.hypot(wx - x, wz - z)
    },
    /** What has nothing under or behind it, for tools/floating.mjs. The markers over things are left out. */
    loose: () => {
      // The outline and whatever is in the hand are not part of the place.
      const was = frame.visible
      frame.visible = camera.visible = false
      const found = loose(scene)
      frame.visible = was
      camera.visible = true
      return found
    },
    /** For pictures taken from the same spot twice: stand here, look there, and count what was drawn. */
    look: (x: number, z: number, tx: number, ty: number, tz: number) => {
      camera.position.set(x, EYE, z)
      yaw = Math.atan2(-(tx - x), -(tz - z))
      pitch = Math.atan2(ty - EYE, Math.hypot(tx - x, tz - z))
      camera.rotation.set(pitch, yaw, 0, 'YXZ')
      renderer.info.reset()
      renderer.render(scene, camera)
      const { calls, triangles } = renderer.info.render
      return { calls, triangles }
    },
    /** For measuring: the heaviest view from anywhere walkable. Leaves the eye there. */
    busiest: () => {
      let worst = { calls: 0, triangles: 0, x: 0, z: 0, yaw: 0, score: -1 }
      const tried = new Set<string>()
      renderer.info.autoReset = false
      for (let x = -22; x <= 22; x += 1.5) for (let z = -46; z <= 22; z += 1.5) {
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
    /** For measuring: the graphics card's milliseconds for one frame, with nothing waiting on the display. */
    bench: (frames: number) => {
      const gl = renderer.getContext(), pixel = new Uint8Array(4)
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      const from = performance.now()
      for (let i = 0; i < frames; i++) draw()
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      return { ms: (performance.now() - from) / frames, width: renderer.domElement.width, height: renderer.domElement.height }
    },
    /** For checks: whether the walker may stand there, and the doors of the place. */
    free: plan.free,
    doorways: () => (scene.userData.doorways ?? []) as { x: number; z: number; width: number; along: 'x' | 'z' }[],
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
      stage.dispose()
      finish?.dispose()
      place.dispose?.()
      resize.disconnect()
      renderer.domElement.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      offKeys()
      document.removeEventListener('focusin', strayed)
      window.removeEventListener('blur', lost)
      window.removeEventListener('keyup', release)
      document.removeEventListener('pointerlockchange', changed)
      if (locked()) document.exitPointerLock()
      meter.dispose()
      renderer.domElement.remove()
      // Not while shaders are still being built: the wait for them looks at what would be gone.
      void warmed.then(() => {
        releaseRoom(scene)
        renderer.dispose()
      })
    },
  }
}
