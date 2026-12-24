/**
 * The people of the 3D places. Blocky heads with small flat features and clean hair, rounded eight-sided bodies, one
 * material: every bone is one merged mesh with its colours in the corners, so a person is about fifteen draws.
 * The skeleton, the poses, the colours and the story's characters were first sketched with Gemini and rebuilt here.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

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
}

const shadeMaterial = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2, depthWrite: false })

export function createPerson(spec: Spec, options: { pose?: Pose; seat?: number } = {}): Person {
  const u = spec.height / 7.05, b = spec.build ?? {}
  const shoulder = u * (b.shoulder ?? 1.8), chest = u * (b.chest ?? 1.5), waist = u * (b.waist ?? 1.26), hipW = u * (b.hip ?? 1.36)
  const armR = u * (b.arm ?? 0.2), foreR = armR * 0.84, thighR = u * (b.thigh ?? 0.33), shinR = thighR * 0.8
  const depth = u * 0.92, torsoH = u * 2.15, neck = u * 0.3, headW = u * 0.78, headD = u * 0.84
  const upper = u * 1.22, fore = u * 1.1, thigh = u * 1.62, shin = u * 1.56, foot = u * 0.3
  const stood = foot + shin + thigh

  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: spec.coat ? THREE.DoubleSide : THREE.FrontSide })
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
    const c = new THREE.Color(color), n = shape.attributes.position.count, colors = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3)
    shape.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    let list = parts.get(on)
    if (!list) parts.set(on, (list = []))
    list.push(shape)
  }
  const box = (on: THREE.Object3D, color: string, w: number, h: number, d: number, x = 0, y = 0, z = 0, turn?: V) =>
    add(on, new THREE.BoxGeometry(w, h, d), color, x, y, z, turn)
  /** An eight-sided piece with a flat face to the front, from `y` up, `deep` times as deep as it is wide. */
  const round = (on: THREE.Object3D, color: string, below: number, above: number, height: number, y: number, deep = 1, x = 0, z = 0) => {
    const shape = new THREE.CylinderGeometry(above, below, height, 8, 1, false, Math.PI / 8)
    shape.scale(1, 1, deep)
    add(on, shape, color, x, y + height / 2, z)
  }

  const group = new THREE.Group()
  group.name = spec.name
  // Not part of the room: placement and physics leave people out.
  group.userData.person = true
  const hips = bone(group, 0, stood)
  const outer = spec.coat ?? spec.jacket
  const flat = depth / chest
  round(hips, spec.coat ?? spec.bottom, hipW * 0.5 * (spec.coat ? 1.1 : 1), waist * 0.5 * (spec.coat ? 1.1 : 1), u * 0.6, -u * 0.12, flat)
  const torso = bone(hips, 0, u * 0.44)

  // The body in three pieces; anything worn over it is the same shape, a little larger all round.
  const body = (color: string, grow: number, from = 0, to = 1) => {
    const at = [0, 0.55, 0.86, 1], wide = [waist, chest, shoulder * 0.94, shoulder * 0.5]
    for (let i = 0; i < 3; i++) {
      const a = Math.max(at[i], from), z = Math.min(at[i + 1], to)
      if (z <= a) continue
      const widthAt = (y: number) => wide[i] + (wide[i + 1] - wide[i]) * ((y - at[i]) / (at[i + 1] - at[i]))
      round(torso, color, (widthAt(a) / 2) * grow, (widthAt(z) / 2) * grow, (z - a) * torsoH, a * torsoH, flat * (i === 2 ? 0.9 : 1))
    }
  }
  body(spec.top, 1)
  if (outer) body(outer, 1.09, 0, 0.98)
  // The front of the chest, outside whatever is worn.
  const front = (chest / 2) * (outer ? 1.09 : spec.vest ? 1.1 : 1) * flat * 0.93
  if (outer) {
    box(torso, spec.inner ?? spec.top, chest * 0.2, torsoH * (spec.coat ? 0.4 : 0.8), 0.012, 0, torsoH * (spec.coat ? 0.73 : 0.5), front)
    for (const s of [-1, 1]) box(torso, outer, chest * 0.09, torsoH * 0.44, 0.014, s * chest * 0.14, torsoH * 0.74, front + 0.008, [0, 0, -s * 0.2])
    if (spec.coat) for (let i = 0; i < 3; i++) box(torso, '#8a929c', 0.016, 0.016, 0.01, chest * 0.04, torsoH * (0.16 + i * 0.14), front + 0.004)
  }
  if (spec.vest) {
    body(spec.vest, 1.12, 0.06, 0.84)
    for (const y of [0.24, 0.48]) round(torso, '#d6dee8', (waist + (chest - waist) * (y / 0.55)) * 0.566, (waist + (chest - waist) * (y / 0.55)) * 0.566, 0.03, y * torsoH, flat)
  }
  if (spec.belt) {
    round(torso, '#2b2119', waist * 0.54, waist * 0.54, 0.04, 0, flat)
    box(torso, '#b8c0cc', 0.05, 0.04, 0.012, 0, 0.02, (waist / 2) * 0.54 * flat * 1.9)
  }
  if (spec.lanyard) {
    for (const s of [-1, 1]) box(torso, spec.lanyard, 0.014, torsoH * 0.4, 0.008, s * 0.042, torsoH * 0.74, front + 0.016, [0, 0, s * 0.2])
    box(torso, '#eef2f6', 0.056, 0.078, 0.01, 0, torsoH * 0.5, front + 0.018)
  }
  if (spec.stethoscope) {
    for (const s of [-1, 1]) box(torso, '#2c323b', 0.016, torsoH * 0.3, 0.014, s * u * 0.3, torsoH * 0.82, front + 0.012, [0, 0, s * 0.12])
    box(torso, '#c4cdd6', 0.04, 0.04, 0.016, u * 0.3, torsoH * 0.65, front + 0.014)
    // Joined behind the neck.
    add(torso, new THREE.TorusGeometry(u * 0.3, 0.008, 4, 10, Math.PI), '#2c323b', 0, torsoH * 0.97, 0, [-Math.PI / 2, 0, 0])
    for (const s of [-1, 1]) box(torso, '#2c323b', 0.016, 0.014, front + 0.012, s * u * 0.3, torsoH * 0.97, (front + 0.012) / 2)
  }
  round(torso, spec.skin, u * 0.17, u * 0.16, neck * 1.3, torsoH * 0.96)

  // The head: a box, flat features, and hair that stops above the eyes.
  const head = bone(torso, 0, torsoH + neck * 0.8)
  const face = headD / 2 + 0.002, shade = `#${new THREE.Color(spec.skin).multiplyScalar(0.82).getHexString()}`
  box(head, spec.skin, headW, u * 0.72, headD, 0, u * 0.54)
  box(head, spec.skin, headW * 0.8, u * 0.14, headD * 0.86, 0, u * 0.12, headD * 0.04)
  for (const s of [-1, 1]) {
    box(head, '#1d1a19', headW * 0.11, u * 0.085, 0.006, s * headW * 0.2, u * 0.56, face)
    box(head, spec.hair, headW * 0.2, u * 0.035, 0.008, s * headW * 0.2, u * 0.67, face)
    box(head, spec.skin, 0.022, u * 0.2, headD * 0.16, s * (headW / 2 + 0.01), u * 0.52, -headD * 0.06)
  }
  box(head, shade, headW * 0.13, u * 0.17, u * 0.09, 0, u * 0.43, face)
  box(head, '#7d4a42', headW * 0.28, u * 0.035, 0.006, 0, u * 0.24, face)
  const hair = (w: number, h: number, d: number, x: number, y: number, z: number) => box(head, spec.hair, w, h, d, x, y, z)
  if (spec.hardHat) {
    round(head, spec.hardHat, headW * 0.62, headW * 0.4, u * 0.3, u * 0.78, 1.08)
    round(head, spec.hardHat, headW * 0.76, headW * 0.76, 0.02, u * 0.77, 1.08)
    hair(headW * 1.04, u * 0.3, 0.03, 0, u * 0.62, -headD / 2)
  } else {
    const long = spec.style === 'bob' || spec.style === 'wavy'
    const thin = spec.style === 'cropped' || spec.style === 'receding'
    const top = u * (thin ? 0.08 : 0.17)
    const deep = headD * (spec.style === 'receding' ? 0.62 : 1.06)
    hair(headW * 1.07, top, deep, 0, u * 0.89 + top / 2, -(headD * 1.06 - deep) / 2)
    const low = u * (long ? 0.12 : 0.45), high = u * 0.9
    hair(headW * 1.07, high - low, headD * 0.14, 0, (high + low) / 2, -headD / 2)
    for (const s of [-1, 1]) {
      // Over the ears for long hair, well clear of the eyes for all.
      const from = long ? low : u * 0.66
      hair(0.03, high - from, headD * (long ? 0.62 : 0.55), s * (headW / 2 + 0.012), (high + from) / 2, -headD * (long ? 0.2 : 0.22))
    }
    if (spec.style === 'sidepart') hair(headW * 0.7, u * 0.09, headD * 0.2, headW * 0.18, u * 0.86, headD * 0.46)
    if (spec.style === 'bun') hair(headW * 0.44, u * 0.3, headD * 0.3, 0, u * 0.8, -headD * 0.68)
    if (spec.style === 'ponytail') hair(headW * 0.24, u * 0.66, headD * 0.18, 0, u * 0.5, -headD * 0.66)
    if (spec.cap) {
      box(head, spec.cap, headW * 1.11, u * 0.2, headD * 1.1, 0, u * 1.02)
      box(head, spec.cap, headW * 0.86, 0.02, headD * 0.4, 0, u * 0.93, headD * 0.7)
    }
  }
  if (spec.glasses) {
    for (const s of [-1, 1]) {
      for (const y of [0.62, 0.5]) box(head, spec.glasses, headW * 0.26, 0.007, 0.006, s * headW * 0.2, u * y, face + 0.012)
      for (const x of [-0.13, 0.13]) box(head, spec.glasses, 0.007, u * 0.127, 0.006, s * headW * 0.2 + x * headW, u * 0.56, face + 0.012)
      box(head, spec.glasses, 0.006, 0.006, headD * 0.6, s * (headW / 2 + 0.018), u * 0.6, headD * 0.2)
    }
    box(head, spec.glasses, headW * 0.14, 0.006, 0.006, 0, u * 0.6, face + 0.012)
  }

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
    const arm = bone(torso, s * (shoulder * 0.47 - armR * 0.45), torsoH * 0.84)
    round(arm, sleeve, armR * 0.9, armR, upper + armR * 0.4, -upper)
    const elbow = bone(arm, 0, -upper)
    const skin = spec.shortSleeves ? spec.skin : sleeve
    round(elbow, skin, foreR * 0.72, foreR, fore + foreR * 0.5, -fore)
    const hand = bone(elbow, 0, -fore)
    box(hand, spec.skin, foreR * 1.2, u * 0.34, foreR * 0.7, 0, -u * 0.17)
    box(hand, spec.skin, foreR * 0.34, u * 0.2, foreR * 0.5, -s * foreR * 0.72, -u * 0.12, foreR * 0.2)
    if (s === 1) {
      phone = bone(hand, -0.01, -u * 0.3, 0.035)
      box(phone, '#1e242b', 0.07, 0.14, 0.01)
      box(phone, '#6cb4ff', 0.062, 0.128, 0.002, 0, 0, -0.007)
    }
    return { arm, elbow }
  })

  const legs = ([-1, 1] as const).map((s) => {
    const hip = bone(hips, s * hipW * 0.28)
    round(hip, spec.bottom, shinR * 1.05, thighR, thigh, -thigh)
    const knee = bone(hip, 0, -thigh)
    round(knee, spec.bottom, shinR * 0.76, shinR, shin + shinR * 0.6, -shin)
    const ankle = bone(knee, 0, -shin)
    box(ankle, spec.shoes, shinR * 1.7, foot * 0.8, u * 1.05, 0, -foot * 0.52, u * 0.2)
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
  let target: THREE.Vector3 | undefined, brisk = 1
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
    set(head, p.head, ease, nod, yaw)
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
    lookAt: (point) => { target = point },
    address: (point) => { spoken = point },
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
    },
  }
  group.userData.actor = made
  return made
}

/** Every person in a scene as the turns of their joints, so a test can see that they move. */
export function jointsNow(scene: THREE.Scene) {
  const found: number[][] = []
  scene.traverse((o) => {
    if (!o.userData.person || !o.visible) return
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
