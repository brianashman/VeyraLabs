/**
 * The people of the 3D places. Shaped heads with faces that move (face.ts), softly lofted bodies (body.ts), one
 * material: every bone is one merged mesh with its colours in the corners.
 * The skeleton, the poses, the colours and the story's characters were first sketched with Gemini and rebuilt here.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { frontOf, limb, loft, ribbon, type Ring } from './body'
import { makeFace, moodOf, type Mood } from './face'

/** The last line anybody said on screen: whoever is being talked to is the one saying it. */
let line = { text: '', at: 0 }
export const spoke = (text: string) => { line = { text, at: performance.now() } }

type V = [number, number, number]
export type Pose = 'stand' | 'sit' | 'type' | 'lean' | 'phone' | 'armsCrossed' | 'walk'
export type Spec = {
  name: string
  height: number
  skin: string
  hair: string
  style: 'short' | 'cropped' | 'receding' | 'sidepart' | 'bun' | 'bob' | 'ponytail' | 'wavy'
  /** Widths and thicknesses, as multiples of the head's height. */
  build?: Partial<Record<'shoulder' | 'chest' | 'waist' | 'hip' | 'arm' | 'thigh', number>>
  top: string; bottom: string; shoes: string
  coat?: string; jacket?: string; vest?: string; inner?: string
  shortSleeves?: boolean
  glasses?: string; lanyard?: string; stethoscope?: boolean; belt?: boolean; hardHat?: string; cap?: string
}

type Stance = { torso: V; head: V; arm: [V, V]; elbow: [V, V]; hip: [V, V]; knee: [V, V] }
const still: Stance = { torso: [0, 0, 0], head: [0, 0, 0], arm: [[0.03, 0, -0.07], [0.03, 0, 0.07]], elbow: [[-0.14, 0, 0], [-0.14, 0, 0]], hip: [[0, 0, 0], [0, 0, 0]], knee: [[0, 0, 0], [0, 0, 0]] }
// Left comes first in every pair. The legs of the seated poses are worked out from the height of the seat.
const poses: Record<Pose, Stance> = {
  stand: still,
  sit: { ...still, torso: [0.02, 0, 0], arm: [[-0.46, 0, -0.04], [-0.46, 0, 0.04]], elbow: [[-0.94, 0, 0], [-0.94, 0, 0]] },
  type: { ...still, torso: [0.14, 0, 0], head: [0.16, 0, 0], arm: [[-0.7, 0, -0.04], [-0.7, 0, 0.04]], elbow: [[-0.9, 0, 0.12], [-0.9, 0, -0.12]] },
  lean: { ...still, torso: [0.14, 0.06, 0.02], head: [-0.08, -0.05, 0], arm: [[-0.28, 0, -0.1], [-0.36, 0, 0.12]], elbow: [[-0.46, 0, 0], [-0.7, 0, 0]], hip: [[-0.1, 0, -0.04], [0.1, 0, 0.03]], knee: [[0.12, 0, 0], [0.02, 0, 0]] },
  phone: { ...still, torso: [0.04, 0, 0], head: [0.34, 0, 0], arm: [[-0.06, 0, -0.08], [-0.34, 0, 0.04]], elbow: [[-0.3, 0, 0], [-1.45, 0, -0.35]] },
  armsCrossed: { ...still, torso: [-0.03, 0, 0], arm: [[-0.28, 0, -0.05], [-0.36, 0, 0.05]], elbow: [[-1.66, 0, 1.3], [-1.5, 0, -1.3]] },
  walk: { ...still, torso: [0.05, 0, 0], head: [-0.03, 0, 0], elbow: [[-0.28, 0, 0], [-0.28, 0, 0]] },
}

export type Person = {
  group: THREE.Group
  walkSpeed: number
  /** Where their face is now, in the world. */
  face: (into: THREE.Vector3) => THREE.Vector3
  /** How briskly they walk: 1 is a stroll. */
  pace: (times: number) => void
  setPose: (pose: Pose) => void
  /** Where the hands go while typing, left then right, in the world. The arms are bent to reach. */
  typeOn: (hands: [V, V]) => void
  /** Turns the head towards a point in the scene, or lets it rest. */
  lookAt: (point?: THREE.Vector3) => void
  /** Turns head and shoulders to whoever is talking to them, until told otherwise. */
  address: (point: THREE.Vector3 | undefined) => void
  update: (seconds: number) => void
  /** How they feel, on their face. */
  setMood: (mood: Mood) => void
  /** Moves their mouth for a line, and takes the mood it sounds like. */
  say: (text: string) => void
}

const shadeMaterial = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2, depthWrite: false })

export function createPerson(spec: Spec, options: { pose?: Pose; seat?: number } = {}): Person {
  const u = spec.height / 7.05, b = spec.build ?? {}
  const shoulder = u * (b.shoulder ?? 1.8), chest = u * (b.chest ?? 1.5), waist = u * (b.waist ?? 1.26), hipW = u * (b.hip ?? 1.36)
  const armR = u * (b.arm ?? 0.2), foreR = armR * 0.84, thighR = u * (b.thigh ?? 0.33), shinR = thighR * 0.8
  const depth = u * 0.92, torsoH = u * 2.15, neck = u * 0.3
  const upper = u * 1.22, fore = u * 1.1, thigh = u * 1.62, shin = u * 1.56, foot = u * 0.3
  const stood = foot + shin + thigh

  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, side: THREE.DoubleSide })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n  float most = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b));\n  if (most > 0.5) gl_FragColor.rgb *= (0.5 + (most - 0.5) / (1.0 + (most - 0.5) * 3.2)) / most;')
  }
  material.customProgramCacheKey = () => 'person'
  const parts = new Map<THREE.Object3D, THREE.BufferGeometry[]>()
  const bone = (into: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group()
    g.position.set(x, y, z)
    into.add(g)
    return g
  }
  const add = (on: THREE.Object3D, shape: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0, turn?: V) => {
    if (turn) shape.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)))
    shape.translate(x, y, z)
    shape.deleteAttribute('uv')
    // Rounded pieces come without an index, and only like pieces can be merged.
    if (shape.index) shape = shape.toNonIndexed()
    const c = new THREE.Color(color), n = shape.attributes.position.count, colors = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3)
    shape.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    let list = parts.get(on)
    if (!list) parts.set(on, (list = []))
    list.push(shape)
  }
  const box = (on: THREE.Object3D, color: string, w: number, h: number, d: number, x = 0, y = 0, z = 0, turn?: V) =>
    add(on, new THREE.BoxGeometry(w, h, d), color, x, y, z, turn)

  const group = new THREE.Group()
  group.name = spec.name
  // Not part of the room: placement and physics leave people out.
  group.userData.person = true
  const hips = bone(group, 0, stood)
  const outer = spec.coat ?? spec.jacket
  const flat = depth / chest
  const trunk: Ring[] = [[-0.02, waist * 0.5, depth * 0.4], [0.25, (waist + chest) * 0.25, depth * 0.45], [0.55, chest * 0.5, depth * 0.52], [0.74, chest * 0.52, depth * 0.52],
    [0.86, shoulder * 0.46, depth * 0.47], [0.93, shoulder * 0.38, depth * 0.42], [0.98, shoulder * 0.24, depth * 0.33], [1.02, u * 0.27, u * 0.26]].map(([y, w, d]) => [y * torsoH, w, d] as Ring)
  const worn = (color: string, grow: number, from = 0, to = 1.02) => add(torso, loft(trunk, grow, from * torsoH, to * torsoH), color)
  /** A strip on the chest: points are across as part of the chest's width, up as part of the trunk's height. */
  const strip = (color: string, path: [number, number, number][], off: number, grow = 1) =>
    add(torso, ribbon(trunk, path.map(([x, y, wide]) => [x * chest, y * torsoH, wide * chest]), off, grow), color)
  const wrap = spec.coat ? 1.08 : 1
  add(hips, loft([[-u * 0.12, hipW * 0.43, depth * 0.37], [-u * 0.02, hipW * 0.47, depth * 0.41], [u * 0.16, hipW * 0.48, depth * 0.42], [u * 0.5, waist * 0.485, depth * 0.39]], wrap), spec.coat ?? spec.bottom)
  const torso = bone(hips, 0, u * 0.44)
  worn(outer ?? spec.top, 1)
  const clothes = outer ? 1.012 : 1
  if (outer) {
    // Open at the front down a V, with the shirt in it and a lapel folded back along each edge.
    const low = spec.coat ? 0.5 : 0.34
    strip(spec.inner ?? spec.top, [[0, low, 0.02], [0, 0.82, 0.2], [0, 0.985, 0.22]], 0.004)
    for (const s of [-1, 1]) {
      strip(`#${new THREE.Color(outer).multiplyScalar(1.18).getHexString()}`, [[s * 0.012, low, 0.012], [s * 0.14, 0.8, 0.11], [s * 0.17, 0.86, 0.075], [s * 0.13, 0.985, 0.04]], 0.009)
      strip(spec.inner ?? spec.top, [[s * 0.03, 0.9, 0.012], [s * 0.085, 0.985, 0.07]], 0.011)
    }
    for (let i = 0; i < 2; i++) add(torso, new THREE.SphereGeometry(0.011, 8, 6), '#c9ced6', chest * 0.012, torsoH * (low - 0.08 - i * 0.14), frontOf(trunk, chest * 0.012, torsoH * (low - 0.08 - i * 0.14)) + 0.006)
  } else {
    for (const s of [-1, 1]) strip(`#${new THREE.Color(spec.top).multiplyScalar(1.25).getHexString()}`, [[s * 0.01, 0.93, 0.02], [s * 0.11, 0.99, 0.08]], 0.006)
  }
  if (spec.vest) {
    worn(spec.vest, 1.06, 0.08, 0.86)
    for (const y of [0.24, 0.46]) worn('#d6dee8', 1.07, y, y + 0.035)
    // Open at the neck and zipped below it.
    strip(spec.top, [[0, 0.62, 0.01], [0, 0.865, 0.24]], 0.006, 1.06)
    strip('#3a414a', [[0, 0.09, 0.018], [0, 0.63, 0.018]], 0.008, 1.06)
  }
  if (spec.belt) {
    worn('#2b2119', 1.03, -0.01, 0.045)
    add(torso, new THREE.BoxGeometry(0.05, 0.035, 0.012), '#b8c0cc', 0, torsoH * 0.02, frontOf(trunk, 0, 0) * 1.03 + 0.006)
  }
  if (spec.lanyard) {
    // From round the neck down to the card, lying on whatever is worn.
    const over = spec.vest ? 1.06 : clothes
    for (const s of [-1, 1]) strip(spec.lanyard, [[s * 0.085, 1, 0.022], [s * 0.1, 0.84, 0.022], [s * 0.018, 0.56, 0.022]], 0.014, over)
    strip('#eef2f6', [[0, 0.44, 0.13], [0, 0.56, 0.13]], 0.017, over)
    strip(spec.lanyard, [[0, 0.525, 0.11], [0, 0.545, 0.11]], 0.019, over)
  }
  if (spec.stethoscope) {
    for (const s of [-1, 1]) strip('#2c323b', [[s * 0.1, 1.0, 0.026], [s * 0.19, 0.86, 0.026], [s * 0.17, 0.66, 0.026]], 0.016, clothes)
    add(torso, new THREE.SphereGeometry(0.024, 10, 8).scale(1, 1, 0.45), '#c4cdd6', chest * 0.17, torsoH * 0.65, frontOf(trunk, chest * 0.17, torsoH * 0.65) + 0.022)
  }
  // The neck, broad where it goes into the collar.
  add(torso, new THREE.LatheGeometry([[u * 0.27, 0], [u * 0.19, u * 0.09], [u * 0.165, u * 0.22], [u * 0.175, u * 0.5]].map(([x, y]) => new THREE.Vector2(x, y)), 18), spec.skin, 0, torsoH * 0.98)

  const head = bone(torso, 0, torsoH + neck * 0.8)
  const seed = [...spec.name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7)
  const face = makeFace(spec, u, head, material, (shape, color, x, y, z, turn) => add(head, shape, color, x, y, z, turn), seed)

  // Seated, the thighs rest on the seat and slope to where the feet reach the floor.
  const seatY = (options.seat ?? 0.49) + thighR * 0.8
  const slope = Math.asin(THREE.MathUtils.clamp((seatY - shin - foot) / thigh, -0.5, 0.8))
  // A coat's skirt is one piece open down the front. Sitting, it lies over the lap instead.
  let skirt: [THREE.Object3D, THREE.Object3D] | undefined
  if (spec.coat) {
    const hang = bone(hips), lap = bone(hips)
    const long = thigh * 0.86 + u * 0.2
    const shape = new THREE.CylinderGeometry(waist * 0.55, hipW * 0.68, long, 12, 1, true, 0.24, Math.PI * 2 - 0.48)
    shape.scale(1, 1, flat * 1.12)
    add(hang, shape, spec.coat, 0, u * 0.2 - long / 2)
    lap.rotation.x = slope - Math.PI / 2
    for (const s of [-1, 1]) {
      box(lap, spec.coat, hipW * 0.5, thigh * 0.82, 0.014, s * hipW * 0.3, -thigh * 0.41, thighR * 1.1)
      box(lap, spec.coat, 0.014, thigh * 0.82, thighR * 1.8, s * hipW * 0.55, -thigh * 0.41, thighR * 0.2)
    }
    skirt = [hang, lap]
  }

  const sleeve = outer ?? spec.top
  let phone: THREE.Object3D | undefined
  const arms = ([-1, 1] as const).map((s) => {
    const arm = bone(torso, s * (shoulder * 0.44 - armR * 0.25), torsoH * 0.845)
    add(arm, limb(armR * 1.04, armR * 0.84, upper), sleeve)
    const elbow = bone(arm, 0, -upper)
    const skin = spec.shortSleeves ? spec.skin : sleeve
    add(elbow, limb(foreR, foreR * 0.68, fore), skin)
    if (!spec.shortSleeves) add(elbow, new THREE.CylinderGeometry(foreR * 0.82, foreR * 0.8, u * 0.07, 14), spec.inner ?? spec.top, 0, -fore + u * 0.02)
    const hand = bone(elbow, 0, -fore)
    // A palm, four fingers a little curled, and a thumb.
    add(hand, new THREE.SphereGeometry(1, 12, 10).scale(foreR * 0.66, u * 0.11, foreR * 0.36), spec.skin, 0, -u * 0.09)
    for (let i = 0; i < 4; i++) add(hand, new THREE.CapsuleGeometry(foreR * 0.14, u * (i === 0 || i === 3 ? 0.1 : 0.13), 3, 8), spec.skin, (i - 1.5) * foreR * 0.31, -u * 0.21, foreR * 0.08, [-0.28, 0, 0])
    add(hand, new THREE.CapsuleGeometry(foreR * 0.17, u * 0.09, 3, 8), spec.skin, -s * foreR * 0.68, -u * 0.11, foreR * 0.18, [-0.3, 0, -s * 0.6])
    if (s === 1) {
      phone = bone(hand, -0.01, -u * 0.3, 0.035)
      box(phone, '#1e242b', 0.07, 0.14, 0.01)
      box(phone, '#6cb4ff', 0.062, 0.128, 0.002, 0, 0, -0.007)
    }
    return { arm, elbow }
  })

  const legs = ([-1, 1] as const).map((s) => {
    const hip = bone(hips, s * hipW * 0.28)
    add(hip, limb(thighR, shinR * 1.02, thigh), spec.bottom)
    const knee = bone(hip, 0, -thigh)
    add(knee, limb(shinR, shinR * 0.74, shin), spec.bottom)
    const ankle = bone(knee, 0, -shin)
    add(ankle, new RoundedBoxGeometry(shinR * 1.7, foot * 0.8, u * 1.05, 3, foot * 0.3), spec.shoes, 0, -foot * 0.52, u * 0.2)
    box(ankle, '#1e1c1b', shinR * 1.8, foot * 0.22, u * 1.1, 0, -foot * 0.89, u * 0.2)
    return { hip, knee, ankle }
  })

  for (const [on, list] of parts) {
    const mesh = new THREE.Mesh(mergeGeometries(list), material)
    // The room's shadows are worked out once and people move, so they carry a soft shade of their own instead.
    mesh.receiveShadow = true
    on.add(mesh)
    for (const g of list) g.dispose()
  }

  const blob = new THREE.Mesh(new THREE.CircleGeometry(u * 1.05, 16).rotateX(-Math.PI / 2), shadeMaterial)
  blob.position.y = 0.016
  group.add(blob)

  let pose: Pose = options.pose ?? 'stand', time = spec.height * 7, yaw = 0, nod = 0
  let target: THREE.Vector3 | undefined, brisk = 1, heard = 0
  /** Somebody being talked to turns head and shoulders to whoever it is. */
  let spoken: THREE.Vector3 | undefined, lean = 0
  const now = new Map<THREE.Object3D, THREE.Vector3>()
  const stride = 0.44, rate = 5
  const eye = new THREE.Vector3()

  const set = (on: THREE.Object3D, to: V, ease: number, x = 0, y = 0) => {
    let v = now.get(on)
    if (!v) now.set(on, (v = new THREE.Vector3(...to)))
    v.lerp(eye.set(...to), ease)
    on.rotation.set(v.x + x, v.y + y, v.z)
  }
  let keys: [V, V] | undefined
  const reachTo = new THREE.Vector3(), end = new THREE.Vector3()
  // Two bones to a point: the elbow opens to the distance, then the shoulder turns the whole arm onto it.
  const reach = () => {
    const lower = fore + u * 0.3
    group.updateMatrixWorld(true)
    arms.forEach(({ arm, elbow }, i) => {
      const at = keys![i]
      // Fingers lift and fall a little, never below the keys.
      // The hands drift along the keys as they type.
      torso.worldToLocal(reachTo.set(at[0] + Math.sin(time * (2.3 + i * 0.7)) * 0.025, at[1] + Math.max(0, Math.sin(time * 11 + i * Math.PI)) * 0.022, at[2])).sub(arm.position)
      const far = THREE.MathUtils.clamp(reachTo.length(), Math.abs(upper - lower) + 0.001, upper + lower - 0.001)
      const bend = Math.PI - Math.acos(THREE.MathUtils.clamp((upper * upper + lower * lower - far * far) / (2 * upper * lower), -1, 1))
      end.set(0, -upper - lower * Math.cos(bend), lower * Math.sin(bend)).normalize()
      arm.quaternion.setFromUnitVectors(end, reachTo.normalize())
      elbow.rotation.set(-bend, 0, 0)
    })
  }
  const apply = (ease: number) => {
    const p = poses[pose], walking = pose === 'walk', step = Math.sin(time * rate)
    const seated = pose === 'sit' || pose === 'type'
    set(torso, p.torso, ease, Math.sin(time * 2.1) * 0.018, lean)
    set(head, p.head, ease, nod + face.chin(), yaw)
    arms.forEach(({ arm, elbow }, i) => {
      set(arm, p.arm[i], ease, walking ? (i ? 1 : -1) * step * 0.36 : 0)
      set(elbow, p.elbow[i], ease, pose === 'type' ? Math.sin(time * 11 + i * 2) * 0.04 : 0)
    })
    legs.forEach(({ hip, knee, ankle }, i) => {
      const swing = walking ? (i ? -1 : 1) * step * stride : 0
      const bend = walking ? Math.max(0, (i ? 1 : -1) * Math.cos(time * rate)) * 0.56 : 0
      set(hip, seated ? [slope - Math.PI / 2, 0, 0] : p.hip[i], ease, swing)
      set(knee, seated ? [Math.PI / 2 - slope, 0, 0] : p.knee[i], ease, bend)
      ankle.rotation.x = seated ? 0 : -(hip.rotation.x + knee.rotation.x)
    })
    if (phone) phone.visible = pose === 'phone'
    if (skirt) { skirt[0].visible = !seated; skirt[1].visible = seated }
    if (seated) hips.position.y = seatY
    else {
      // The hips drop by however much the straighter leg has been bent, which keeps that foot on the floor.
      const reach = (l: (typeof legs)[number]) => thigh * Math.cos(l.hip.rotation.x) + shin * Math.cos(l.hip.rotation.x + l.knee.rotation.x)
      hips.position.y = foot + Math.max(reach(legs[0]), reach(legs[1]))
    }
    if (pose === 'type' && keys) reach()
  }
  apply(1)

  // For the placement check: what they are doing, and where their fingertips are.
  group.userData.typist = () => {
    group.updateMatrixWorld(true)
    return { pose, tips: arms.map(({ elbow }) => elbow.localToWorld(new THREE.Vector3(0, -fore - u * 0.3, 0)).toArray()) }
  }

  const made: Person = {
    group,
    walkSpeed: (2 * (thigh + shin) * Math.sin(stride)) / (Math.PI / rate),
    face: (into) => head.localToWorld(into.set(0, u * 0.5, 0)),
    setPose: (next) => { pose = next },
    typeOn: (hands) => { keys = hands; apply(1) },
    pace: (times) => { brisk = times },
    setMood: (mood) => { face.setMood(mood) },
    say: (text) => { face.setMood(moodOf(text)); face.say(text) },
    lookAt: (point) => { target = point },
    address: (point) => {
      // Left to themselves again, they calm down.
      if (spoken && !point) face.setMood('calm')
      spoken = point
    },
    update: (seconds) => {
      time += seconds * (pose === 'walk' ? brisk : 1)
      let turn = 0, tip = 0
      // Nobody stands like a post: now and then the head turns and comes back.
      if (!target && pose !== 'walk') turn = 0.45 * Math.sin(time * 0.9) * Math.max(0, Math.sin(time * 0.31))
      if (target) {
        const local = group.worldToLocal(eye.copy(target))
        const angle = Math.atan2(local.x, local.z)
        // Only someone in front is looked at; nobody's head goes round.
        if (Math.abs(angle) < 1.9) {
          turn = THREE.MathUtils.clamp(angle, -0.8, 0.8)
          tip = THREE.MathUtils.clamp(-Math.atan2(local.y - (hips.position.y + u * 0.44 + torsoH + u), Math.hypot(local.x, local.z)), -0.3, 0.3)
        }
      }
      const ease = 1 - Math.exp(-seconds * 4)
      let round = 0
      if (spoken) {
        const local = group.worldToLocal(eye.copy(spoken))
        const angle = Math.atan2(local.x, local.z)
        round = THREE.MathUtils.clamp(angle * 0.6, -0.9, 0.9)
        turn = THREE.MathUtils.clamp(angle - round, -0.9, 0.9)
        tip = THREE.MathUtils.clamp(-Math.atan2(local.y - (hips.position.y + u * 0.44 + torsoH + u), Math.hypot(local.x, local.z)), -0.3, 0.3)
      }
      lean += (round - lean) * ease
      yaw += (turn - yaw) * ease
      nod += (tip - nod) * ease
      apply(1 - Math.exp(-seconds * 9))
      if (spoken && line.at !== heard && performance.now() - line.at < 1500) { heard = line.at; made.say(line.text) }
      face.update(seconds, spoken ?? target)
    },
  }
  group.userData.actor = made
  return made
}

/** Every person in a scene as the turns of their joints, so a test can see that they move. */
export function jointsNow(scene: THREE.Scene) {
  const found: number[][] = []
  scene.traverse((o) => {
    if (!o.userData.person) return
    const joints: number[] = [...o.position.toArray()]
    o.traverse((j) => { if (j !== o && j.type === 'Group') joints.push(j.quaternion.x, j.quaternion.y, j.quaternion.z) })
    found.push(joints)
  })
  return found
}

/** The story's twelve: the warehouse's, the clinic's and the security room's. */
export const cast = {
  priyaNair: { name: 'Priya Nair', height: 1.64, skin: '#9e6b4f', hair: '#1a1514', style: 'bun', top: '#2d5c8a', bottom: '#2c3440', shoes: '#1e1f24', vest: '#d9eb26', lanyard: '#1d69c2', belt: true },
  efuaOsei: { name: 'Efua Osei', height: 1.68, skin: '#7a4c34', hair: '#1b1512', style: 'cropped', top: '#3b4a5e', bottom: '#2f3640', shoes: '#2a221c', vest: '#d9eb26', hardHat: '#e8e8e4', belt: true },
  vicDoyle: { name: 'Vic Doyle', height: 1.81, skin: '#dfb497', hair: '#6d5e52', style: 'short', build: { shoulder: 2.1, chest: 1.8, waist: 1.64, hip: 1.54, arm: 0.23, thigh: 0.36 }, top: '#4c6648', bottom: '#3a424a', shoes: '#3c2c20', shortSleeves: true, belt: true, hardHat: '#ebb922' },
  danaCole: { name: 'Dana Cole', height: 1.7, skin: '#e2b59a', hair: '#8d5330', style: 'ponytail', build: { shoulder: 1.72, chest: 1.4, waist: 1.16 }, top: '#6a4d7d', bottom: '#2d3b4e', shoes: '#2b2826', vest: '#f28c28', belt: true },
  driver: { name: 'Visiting driver', height: 1.77, skin: '#c69374', hair: '#3b302a', style: 'cropped', build: { shoulder: 2.05, chest: 1.76, waist: 1.68, hip: 1.6, thigh: 0.36 }, top: '#7a828e', jacket: '#2c3d54', bottom: '#3b4a5e', shoes: '#2a221c', cap: '#1e3c68', belt: true },
  okafor: { name: 'Dr. Amara Okafor', height: 1.73, skin: '#6a422b', hair: '#171210', style: 'bun', top: '#1f6e78', coat: '#eef1f5', bottom: '#2c3540', shoes: '#1f1d1c', stethoscope: true },
  ana: { name: 'Ana Reyes', height: 1.62, skin: '#c8916d', hair: '#241c1a', style: 'bob', build: { shoulder: 1.7, chest: 1.46, hip: 1.5 }, top: '#8f3f58', bottom: '#2e333d', shoes: '#2b2022', lanyard: '#2b6cb0', glasses: '#4c382a' },
  sam: { name: 'Sam Lee', height: 1.76, skin: '#e0bc96', hair: '#1c1d22', style: 'sidepart', build: { shoulder: 1.8, chest: 1.44, waist: 1.18, hip: 1.26, thigh: 0.3 }, top: '#3c8e91', bottom: '#2d686b', shoes: '#dde3e8', shortSleeves: true, stethoscope: true },
  tomas: { name: 'Tomas', height: 1.79, skin: '#d5a88d', hair: '#4a3a2d', style: 'short', top: '#3d5a73', bottom: '#5e564a', shoes: '#2a2826', lanyard: '#d9721e', glasses: '#22262e', belt: true },
  morgan: { name: 'J. Morgan', height: 1.71, skin: '#b57f5d', hair: '#382a22', style: 'wavy', build: { chest: 1.58, waist: 1.36 }, top: '#3f7351', bottom: '#2f3842', shoes: '#332922', shortSleeves: true, lanyard: '#2e7d47', belt: true },
  itAdmin: { name: 'IT administrator', height: 1.76, skin: '#d8b096', hair: '#3f3228', style: 'short', top: '#4e5f73', jacket: '#243040', bottom: '#222830', shoes: '#1f1e1e', glasses: '#2c3440', lanyard: '#2d76e3' },
  ibrahim: { name: 'Ibrahim Lindqvist', height: 1.84, skin: '#c99c7d', hair: '#5c4b3c', style: 'receding', top: '#6d8aa6', bottom: '#343c4a', shoes: '#3b261c', belt: true },
  manager: { name: 'Office manager', height: 1.66, skin: '#e2bda2', hair: '#8c7e74', style: 'bob', build: { chest: 1.58, waist: 1.44, hip: 1.58 }, top: '#e4e8ee', jacket: '#483440', bottom: '#2d282e', shoes: '#221e20', lanyard: '#a63852', glasses: '#7a5248' },
} satisfies Record<string, Spec>
