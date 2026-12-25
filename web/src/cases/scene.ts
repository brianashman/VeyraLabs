import { talkEye } from '../places/converse'
import * as THREE from 'three'
import { jointsNow } from '../places/people'
import { feel, keyOf, roomKeys, elsewhere, takeMouse, pause } from '../places/feel'
import { evenTurn, reports } from '../places/evenTurn'
import { keepDrawing } from '../places/quality'
import { rateMeter } from '../places/rate'
import { inUse } from '../places/inUse'
import { everySoOften } from '../places/thrifty'
import { prepareRoom } from '../places/warm'
import { releaseRoom } from '../places/release'
import { Kit, panel } from '../night/kit'
import { contactShadows, dress, glints } from '../places/look'
import { createFinish } from '../places/finish'
import { painted, screenMaterial } from '../night/textures'
import { screenPicture } from '../screens/picture'
import { EYE, floorPlan } from '../night/walk'
import { createPlaceSound, type Deed } from '../places/sound'
import { loose } from '../places/loose'
import { settle, flicker, snug, typists, unseen } from '../stage/stage'
import { audit } from '../stage/audit'
import type { Thing } from '../places/things'
import { mover, type Actor } from '../places/actors'
import type { Evidence, Place, Visit } from './types'

const SANS = '"Source Sans 3 Variable", sans-serif'

function paper(scene: THREE.Scene, p: Evidence['sheet'], lines: string[]): THREE.Mesh {
  const width = 512, height = Math.round((width * p.h) / p.w)
  // Smaller writing where the sheet is too short for all of it, so no line is cut off.
  const size = Math.min(p.size, Math.floor((height - 30) / (1.35 * lines.length - 0.2)))
  const computer = p.desktop
  const drawn = computer ? screenPicture(() => ({ system: 'windows', name: computer, tiles: ['#2f7f73', '#8a6a2c', '#46628a'],
    panes: [{ title: lines[0], at: [8, 4, 84, 92], lines, size: Math.min(74, Math.floor(560 / (1.45 * lines.length))) }] })) : painted(width, height, (g) => {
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
  return sheet
}

/** What the eye can be on. */
export type Aimed = Evidence | Thing | { id: string; name: string; at: [number, number, number]; box: [number, number, number]; who: Actor }

/** Draws one case and lets it be walked through. The page is told what is in front of the eye and what was used. */
export function createCaseScene(host: HTMLElement, place: Place, items: Evidence[], on: { aim: (item?: Aimed) => void; talk?: (id: string) => void; use: (item: Evidence) => void; said?: (line: string) => void; locked: (yes: boolean) => void },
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
  // Whoever is being spoken to stands still and looks back.
  let talking: string | undefined
  // Someone who has something to say about what was just done turns to it and says so, a moment later.
  const startled = new Map<string, { at: THREE.Vector3; until: number }>()
  const turns = new Map<string, number>()
  let reaction: number | undefined
  const react = (id: string, at: [number, number, number], line: string) => {
    const found = place.reactions[id]
    const who = found && people.find((p) => p.id === found[0])
    if (!found || !who) return
    const n = turns.get(id) ?? 0
    turns.set(id, n + 1)
    window.clearTimeout(reaction)
    reaction = window.setTimeout(() => {
      startled.set(who.id, { at: new THREE.Vector3(...at), until: performance.now() + 2500 })
      on.said?.(`${line}  ·  ${who.name}: “${found[1 + (n % (found.length - 1))]}”`)
    }, 900)
  }
  const take = (item: Aimed) => {
    if ('who' in item) return on.talk?.(item.who.id)
    if ('deed' in item) {
      sound.did(item.deed, item.at)
      const line = item.use()
      react(item.id, item.at, line)
      return on.said?.(line)
    }
    sound.did(item.id === 'console' || item.id === 'screen' ? 'computer' : 'paper', item.at)
    on.use(item)
  }
  const camera = new THREE.PerspectiveCamera(72, 1, 0.05, 60)
  const kit = new Kit()
  const { people = [], things = [], callers = [], tick, set } = place.build(kit, scene) ?? {}
  const everyone = [...people, ...callers]
  kit.build(scene)
  const moves = people.map((who) => mover(who))
  // How far each has walked since their last footfall, and where they were.
  const strides = people.map((who) => ({ far: 0, x: who.person.group.position.x, z: who.person.group.position.z }))
  const persons = everyone.map((who): Aimed => ({ id: `person:${who.id}`, name: `Talk to ${who.name}`, at: [who.person.group.position.x, 0.95, who.person.group.position.z], box: [0.55, 1.6, 0.55], who }))
  // What was built, to tell whether a wall or a cabinet is between the eye and a sheet.
  // The sheets first, so that nothing is put on what is to be read.
  const sheets = new Map(items.map((item) => [item.id as string, { shown: item.lines.join('\n'), mesh: paper(scene, item.sheet, item.lines) }]))
  // The loose things are placed now that the room stands, and before anything is worked out from its boxes.
  const stage = settle(scene, host)
  // What the engine moved takes the place it can be used from with it.
  for (const thing of things) {
    const by = scene.userData.moved[thing.id]
    if (by) thing.at = [thing.at[0] + by[0], thing.at[1] + by[1], thing.at[2] + by[2]]
  }
  const solid = scene.children.filter((o) => o instanceof THREE.InstancedMesh && !o.userData.loose)
  /** Writes something new on a spot, such as a screen; with nothing, what was there on arriving. */
  const write = (id: string, lines?: string[]) => {
    const item = items.find((i) => i.id === id), had = sheets.get(id)
    const next = lines ?? item?.lines
    if (!item || !had || !next || had.shown === next.join('\n')) return
    scene.remove(had.mesh)
    had.mesh.geometry.dispose()
    const material = had.mesh.material as THREE.MeshBasicMaterial
    material.map?.dispose()
    material.dispose()
    sheets.set(id, { shown: next.join('\n'), mesh: paper(scene, item.sheet, next) })
  }
  const plan = floorPlan(scene)
  // After the walking plan, which is made from the built boxes only.
  contactShadows(scene, solid, place.look.floor)
  glints(scene, solid)
  const boxes = [...items, ...things, ...persons].map((item: Aimed) => ({ item, box: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...item.at), new THREE.Vector3(...item.box)) }))
  // Nothing to aim at where somebody will be who has not come yet.
  for (const b of boxes) if ('who' in b.item && !b.item.who.person.group.visible) b.box.makeEmpty()
  const finish = place.mood && createFinish(renderer, scene, camera, place.mood)
  // Set once it is known how much this machine can draw.
  let amount = () => 'full' as 'full' | 'light' | 'none'
  const draw = () => finish ? finish.render(amount()) : renderer.render(scene, camera)
  // Whatever the eye is on is outlined, which is how a thing that can be used shows itself.
  const outline = snug(scene)
  const frame = new THREE.Box3Helper(new THREE.Box3(), 0xefb85f)
  frame.visible = false
  scene.add(frame)

  camera.position.set(place.start.x, EYE, place.start.z)
  let yaw = place.start.yaw, pitch = -0.08, aimed: Aimed | undefined, paused = false, covered = false
  const held = new Set<string>()
  const ray = new THREE.Raycaster(), ahead = new THREE.Vector2(), hit = new THREE.Vector3(), size = new THREE.Vector3(), mouth = new THREE.Vector3()
  let attending: THREE.Vector3 | undefined
  /** While talking, the eye goes to where the face is best seen, and afterwards back to where the player stood. */
  let eyeAt: THREE.Vector3 | undefined, stoodAt: THREE.Vector3 | undefined
  const moving = attach?.(scene, camera, sound.did)
  /** The same for a face given as a point, in a room that moves its own people. */
  const attendAt = (face: THREE.Vector3, delta: number) => {
    const dx = face.x - camera.position.x, dz = face.z - camera.position.z, far = Math.hypot(dx, dz)
    const ease = 1 - Math.exp(-delta * 5)
    if (!eyeAt && far > 0.01 && far < 2.1) {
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
    if (locked()) { if (aimed) take(aimed) } else void takeMouse(renderer.domElement).catch(() => {})
  }
  const up = () => { dragging = false }
  const key = (e: KeyboardEvent) => {
    if (paused || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement) return
    const name = keyOf(e)
    if ((name === 'e' || name === 'enter') && !e.repeat && aimed && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); take(aimed) }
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

  const resize = new ResizeObserver(() => {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight)
    renderer.setSize(w, h, false)
    finish?.setSize(w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  })
  resize.observe(host)

  /** Turns gently to whoever is speaking and steps back, so their face stays above the words at the foot of the view. */
  const attend = (who: Actor, delta: number) => {
    const face = who.person.face(mouth)
    const dx = face.x - camera.position.x, dz = face.z - camera.position.z, far = Math.hypot(dx, dz)
    const ease = 1 - Math.exp(-delta * 5)
    if (far > 0.01 && far < 1.7) {
      const back = Math.min(1.7 - far, delta * 1.6) / far
      plan.step(camera.position, -dx * back, -dz * back)
    }
    const turn = Math.atan2(-dx, -dz) - yaw
    yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * ease
    // The face sits a third of the way from the middle of the view to its top.
    const up = Math.atan2(face.y - camera.position.y, far) - Math.atan(0.35 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / camera.zoom)
    pitch += (THREE.MathUtils.clamp(up, -1.3, 1.3) - pitch) * ease
  }
  /** What can be read from where the eye is now: the nearest thing under the middle of the view, within reach. */
  /** A spot with nothing to see at it just now, such as where somebody stands only some of the time. */
  let away: string | undefined
  const aimAt = () => {
    ray.setFromCamera(ahead, camera)
    let best: Aimed | undefined, far = 2.6
    for (const { item, box } of boxes) {
      if (item.id === away) continue
      if (!ray.ray.intersectBox(box, hit)) continue
      const d = hit.distanceTo(camera.position)
      if (d >= far) continue
      const inFront = ray.intersectObjects(solid, false)[0]
      // A sheet lies on what holds it, so something a few centimetres short of the box is not in the way.
      // A person shows over a counter even when their middle is behind it.
      if (inFront && inFront.distance < d - ('who' in item ? 0.45 : 0.12)) continue
      far = d
      best = item
    }
    return best
  }
  /** Stands the eye somewhere a walker can get to and from which this can be read. False if there is no such place. */
  const see = (id: string) => {
    const item = boxes.find((b) => b.item.id === id)?.item
    if (!item) return false
    const sheet = 'sheet' in item ? item.sheet as Evidence['sheet'] : undefined
    // Square in front of what is written first, and further back from a wide sheet.
    for (const r of [Math.max(1, (sheet?.w ?? 0.3) * 1.5), 1, 0.8, 1.3, 0.65, 1.6, 2]) for (let k = 0; k < 24; k++) {
      const a = (sheet?.turn ?? 0) + (k / 24) * Math.PI * 2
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
    for (let i = 0; i < frames; i++) draw()
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    return (performance.now() - from) / frames
  }
  const where = () => [camera.position.x, camera.position.z, yaw, pitch]
  const spotAt = (id: string) => boxes.find((b) => b.item.id === id)?.item.at
  Object.assign(host, { people: () => jointsNow(scene), see, stand, where, spotAt, free: plan.free, bench, stage, attend: (face: [number, number, number], from: [number, number, number]) => handle.attend(face, from), audit: () => audit(scene), unseen: () => flicker(scene).concat(typists(scene), unseen(scene, boxes.filter((b) => b.item.id !== away && !b.box.isEmpty()).map((b) => ({ name: 'who' in b.item ? 'person' : b.item.name, at: b.box.getCenter(new THREE.Vector3()).toArray(), box: b.box.getSize(new THREE.Vector3()).toArray() })))), loose: () => { const was = frame.visible; frame.visible = false; const found = loose(scene); frame.visible = was; return found } })
  let wasLocked = false

  const drawing = keepDrawing(renderer, scene, host, camera)
  const due = everySoOften()
  const meter = rateMeter(host, renderer, () => inUse.name)
  amount = drawing.finish
  // The lights and shadows of the chosen quality first: they are part of what the shaders are built for.
  drawing.frame(0)
  let ready = false
  const warmed = prepareRoom(renderer, scene, camera, drawing, draw, !!finish).then(() => { ready = true })
  let last = performance.now()
  renderer.setAnimationLoop((now) => {
    if (!ready) { last = now; return }
    // Behind the menu ten pictures a second show a changed setting, and say nothing about speed.
    if (pause.held && now - last < 100) return
    drawing.frame(pause.held ? Infinity : now - last)
    if (paused || pause.held) smooth.clear()
    else smooth.frame(now)
    renderer.toneMappingExposure = place.look.exposure * feel.brightness / 100
    if (camera.fov !== feel.fieldOfView) {
      camera.fov = feel.fieldOfView
      camera.updateProjectionMatrix()
    }
    const delta = Math.min(0.05, (now - last) / 1000)
    // What falls is given the time that really passed.
    const real = Math.min(0.25, (now - last) / 1000)
    last = now
    if (!paused) {
      const forward = Number(held.has('w') || held.has('arrowup')) - Number(held.has('s') || held.has('arrowdown'))
      const side = Number(held.has('d')) - Number(held.has('a'))
      yaw += (Number(held.has('arrowleft')) - Number(held.has('arrowright'))) * delta * 2
      if (forward || side) {
        const speed = (2.6 * feel.nightWalk * delta) / Math.hypot(forward, side)
        const { x, z } = camera.position
        plan.step(camera.position, (-Math.sin(yaw) * forward + Math.cos(yaw) * side) * speed, (-Math.cos(yaw) * forward - Math.sin(yaw) * side) * speed)
        // Something loose in the way is shoved along, and holds the walker until it has gone.
        if (stage.bump(camera.position, x, z)) camera.position.set(x, EYE, z)
      }
    }
    const goal = eyeAt ?? stoodAt
    if (goal) {
      camera.position.lerp(goal, 1 - Math.exp(-delta * 5))
      // Walking off, or having arrived, puts the player back on their own feet.
      if (!eyeAt && (camera.position.distanceTo(goal) < 0.03 || !paused && ['w', 'a', 's', 'd'].some((k) => held.has(k)))) { camera.position.copy(goal); stoodAt = undefined }
    }
    if (attending) attendAt(attending, delta)
    moving?.(delta)
    // Drawing in is done with the lens, so a desk in the way does not stop it.
    const zoom = eyeAt ? 1.3 : 1
    if (Math.abs(camera.zoom - zoom) > 0.002) {
      camera.zoom += (zoom - camera.zoom) * (1 - Math.exp(-delta * 4))
      camera.updateProjectionMatrix()
    }
    const speaker = talking ? everyone.find((p) => p.id === talking) : undefined
    if (speaker) attend(speaker, delta)
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
    camera.getWorldDirection(facing)
    stage.update(real, camera, renderer, paused)
    sound.listen([camera.position.x, camera.position.y, camera.position.z], [facing.x, facing.y, facing.z])
    for (const thing of things) thing.update?.(delta)
    tick?.(delta, camera.position)
    people.forEach((who, i) => {
      const { group } = who.person
      const heard = startled.get(who.id)
      const noise = heard && heard.until > now ? heard.at : undefined
      moves[i](delta, talking === who.id ? camera.position : noise)
      // Someone close by looks up.
      who.person.lookAt(noise ?? (group.position.distanceToSquared(camera.position) < 9 ? camera.position : undefined), !!noise)
      const stride = strides[i]
      stride.far += Math.hypot(group.position.x - stride.x, group.position.z - stride.z)
      stride.x = group.position.x
      stride.z = group.position.z
      if (stride.far > 0.6) {
        stride.far = 0
        sound.did('step', [group.position.x, 0, group.position.z])
      }
      who.person.update(delta)
      // Nobody is walked through.
      const dx = camera.position.x - group.position.x, dz = camera.position.z - group.position.z, near = Math.hypot(dx, dz)
      if (near > 0 && near < 0.42) plan.step(camera.position, (dx / near) * (0.42 - near), (dz / near) * (0.42 - near))
      const aim = boxes.find((b) => 'who' in b.item && b.item.who === who)!
      aim.box.setFromCenterAndSize(hit.set(group.position.x, 0.95, group.position.z), size.set(0.55, 1.6, 0.55))
    })
    for (const who of callers) {
      const { group } = who.person
      const aim = boxes.find((b) => 'who' in b.item && b.item.who === who)!
      // Nobody can be spoken to who is not there.
      if (group.visible) aim.box.setFromCenterAndSize(hit.set(...(aim.item.at = [group.position.x, 0.95, group.position.z])), size.set(0.55, 1.6, 0.55))
      else aim.box.makeEmpty()
    }
    const best = aimAt()
    frame.visible = !!best && !paused && !eyeAt && feel.aimOutline
    if (best) frame.box.copy(outline(boxes.find((b) => b.item === best)!.box))
    if (best !== aimed) { aimed = best; on.aim(best) }
    // Nothing is painted that a whole screen lies over.
    if (!covered && due()) {
      draw()
      meter.frame(now)
      host.dataset.drawn = 'true'
    }
  })

  const handle = {
    /** How loud the place is. */
    sound: sound.choose,
    /** Looks at whoever is speaking until called with nothing. */
    /** Takes one spot away until another is named. */
    without: (id?: string) => { away = id },
    attend: (face?: [number, number, number], from?: [number, number, number]) => {
      attending = face && new THREE.Vector3(...face)
      eyeAt = from && new THREE.Vector3(...from)
      if (eyeAt && !stoodAt) stoodAt = camera.position.clone()
    },
    /** Something that happens without a spot being used, such as a door. */
    did: sound.did,
    /** The phone in the visitor's pocket. */
    buzz: () => sound.did('ring', [camera.position.x, 1, camera.position.z]),
    /** A screen fills the view, so the room need not be drawn. */
    cover: (yes: boolean) => { covered = yes },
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
        void takeMouse(renderer.domElement).catch(() => {})
      }
    },
    /** Sends someone to try things out. False if they are already on their way. */
    send: (done: () => void, who = place.tries.who) => moves[people.findIndex((p) => p.id === who)]?.send(who === place.tries.who ? place.tries.path : place.errands?.[who] ?? [], done) ?? false,
    write,
    set: (visit: Visit) => set?.(visit),
    /** A message has arrived: two soft notes, not a ringing telephone. */
    message: () => sound.did('card', [camera.position.x, 1, camera.position.z]),
    /** Says who is being spoken to, or nobody. */
    /** Somebody is being talked to: they turn to the player, and the eye goes to where their face is clear to see. */
    talk: (id?: string) => {
      const before = everyone.find((p) => p.id === talking), who = everyone.find((p) => p.id === id)
      before?.person.address(undefined)
      talking = id
      eyeAt = undefined
      if (!who) return
      const eye = talkEye(who.person, stoodAt ?? camera.position, solid)
      if (!eye) return
      eyeAt = eye
      stoodAt ??= camera.position.clone()
      who.person.address(eye)
    },
    dispose: () => {
      renderer.setAnimationLoop(null)
      window.clearTimeout(reaction)
      sound.dispose()
      stage.dispose()
      finish?.dispose()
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
  return handle
}
