/**
 * The people of the 3D places. Shaped heads with faces that move (face.ts), softly lofted bodies (body.ts), one
 * material: every bone is one merged mesh with its colours in the corners.
 * The skeleton, the poses, the colours and the story's characters were first sketched with Gemini and rebuilt here.
 */
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { builder, cloth, frontOf, hand, ribbon, tube, type Ring } from './body'
import { makeFace, moodOf, people, type Mood } from './face'
import { tinted } from './hair'
import type { Traits } from './head'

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
  /** What sets their face apart, each about 1. */
  face?: Partial<Traits>; eyes?: string; lipstick?: number; stubble?: number; earrings?: string
  /** Widths and thicknesses, as multiples of the head's height. */
  build?: Partial<Record<'shoulder' | 'chest' | 'waist' | 'hip' | 'arm' | 'thigh' | 'bust' | 'neck', number>>
  top: string; bottom: string; shoes: string
  coat?: string; jacket?: string; vest?: string; inner?: string
  shortSleeves?: boolean
  /** False for a round neck without a collar. */
  collar?: boolean
  /** The top button undone. */
  open?: boolean
  glasses?: string; lanyard?: string; stethoscope?: boolean; belt?: boolean; hardHat?: string; cap?: string
}

/** `palm` is how far the hands are turned from facing the body to facing back. */
type Stance = { palm: number; torso: V; head: V; arm: [V, V]; elbow: [V, V]; hip: [V, V]; knee: [V, V] }
const still: Stance = { palm: 0.35, torso: [0, 0, 0], head: [0, 0, 0], arm: [[0.03, 0, -0.06], [0.03, 0, 0.06]], elbow: [[-0.14, 0, 0], [-0.14, 0, 0]], hip: [[0, 0, 0], [0, 0, 0]], knee: [[0, 0, 0], [0, 0, 0]] }
// Left comes first in every pair. The legs of the seated poses are worked out from the height of the seat.
const poses: Record<Pose, Stance> = {
  stand: still,
  sit: { ...still, palm: 1.5, torso: [0.02, 0, 0], arm: [[-0.46, 0, -0.04], [-0.46, 0, 0.04]], elbow: [[-0.94, 0, 0], [-0.94, 0, 0]] },
  type: { ...still, palm: 1.5, torso: [0.14, 0, 0], head: [0.16, 0, 0], arm: [[-0.7, 0, -0.04], [-0.7, 0, 0.04]], elbow: [[-0.9, 0, 0.12], [-0.9, 0, -0.12]] },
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
  // Everything is measured in heads: an adult is about seven of them tall.
  const u = spec.height / 7.05, b = spec.build ?? {}
  const shoulder = u * (b.shoulder ?? 1.8) * 1.1, chest = u * (b.chest ?? 1.5) * 0.86, waist = u * (b.waist ?? 1.26) * 0.86, hipW = u * (b.hip ?? 1.36), bust = b.bust ?? 0
  const armR = u * (b.arm ?? 0.2) * 1.06, thighR = u * (b.thigh ?? 0.33)
  const depth = u * 0.98, torsoH = u * 2.15, neck = u * 0.06
  const upper = u * 1.38, fore = u * 1.1, thigh = u * 1.62, shin = u * 1.56, foot = u * 0.3
  const stood = foot + shin + thigh
  const { smoothstep, lerp } = THREE.MathUtils

  const material = people()
  const group = new THREE.Group()
  group.name = spec.name
  // Not part of the room: placement and physics leave people out.
  group.userData.person = true
  const { bone, where, skin, add, finish } = builder(group)
  const hips = bone(group, 0, stood), torso = bone(hips, 0, u * 0.44)
  const head = bone(torso, 0, torsoH + neck * 0.8)
  const waistY = where(torso).y, up = (part: number) => waistY + torsoH * part
  const shades = (color: string, by: number) => `#${new THREE.Color(color).multiplyScalar(by).getHexString()}`

  const joint = { x: shoulder * 0.5 - armR * 1.16, y: up(0.838) }
  // The trunk from the seat to the neck, in the body's own space.
  const trunk: Ring[] = [
    [stood - u * 0.24, hipW * 0.4, depth * 0.34, depth * 0.38], [stood - u * 0.06, hipW * 0.475, depth * 0.41, depth * 0.47], [stood + u * 0.14, hipW * 0.485, depth * 0.42, depth * 0.47],
    [up(0.06), waist * 0.52, depth * 0.4, depth * 0.39], [up(0.24), (waist * 0.6 + chest * 0.4) * 0.5, depth * 0.41, depth * 0.38], [up(0.5), chest * 0.49, depth * (0.45 + bust * 0.08), depth * 0.43],
    [up(0.63), chest * 0.52, depth * (0.47 + bust * 0.1), depth * 0.46], [up(0.75), chest * 0.55, depth * (0.43 + bust * 0.03), depth * 0.47], [up(0.855), joint.x * 1.1, depth * 0.35, depth * 0.43],
    [up(0.925), joint.x * 0.88, depth * 0.27, depth * 0.36], [up(0.97), joint.x * 0.5, depth * 0.23, depth * 0.31], [up(1.01), u * 0.21, u * 0.17, u * 0.23],
  ]
  const arms = ([-1, 1] as const).map((s) => {
    const arm = bone(torso, s * joint.x, joint.y - waistY, -u * 0.03), elbow = bone(arm, 0, -upper), wrist = bone(elbow, 0, -fore)
    return { arm, elbow, wrist }
  })
  const legs = ([-1, 1] as const).map((s) => {
    const hip = bone(hips, s * hipW * 0.25), knee = bone(hip, 0, -thigh), ankle = bone(knee, 0, -shin)
    return { hip, knee, ankle }
  })

  /** Cloth on the trunk goes with the hips below the waist and the shoulders above it, and gives a little at the arms. */
  const onTrunk = (p: THREE.Vector3): [THREE.Bone, number][] => {
    const high = smoothstep(p.y, waistY - u * 0.3, waistY + u * 0.35)
    const give = 0.4 * smoothstep(Math.abs(p.x), joint.x - armR * 1.6, joint.x + armR) * smoothstep(p.y, joint.y - u * 0.75, joint.y - u * 0.1)
    return [[hips, 1 - high], [torso, high * (1 - give)], [arms[p.x < 0 ? 0 : 1].arm, high * give]]
  }
  /** Darker where cloth lies in its own shade: under the arms and down at the waist. */
  const seam = joint.x - armR * 0.72
  const dyed = (color: string, by = 1) => {
    const base = new THREE.Color(color).multiplyScalar(by)
    return (p: THREE.Vector3, into: THREE.Color) => into.copy(base).multiplyScalar(1 - 0.28 * smoothstep(Math.abs(p.x), joint.x - armR * 2.4, joint.x) * smoothstep(joint.y - p.y, -u * 0.05, u * 0.5) * (1 - smoothstep(joint.y - p.y, u * 0.9, u * 1.7))
      - 0.1 * Math.exp(-(((Math.abs(p.x) - seam) / 0.012) ** 2)) * smoothstep(p.y, joint.y - u * 0.7, joint.y - u * 0.3))
  }
  const wrap = (color: string, off: number | ((y: number) => number), from: number, to: number, open?: (y: number) => number, fold = 0) => skin(cloth(trunk, off, from, to, open, fold), dyed(color), onTrunk)
  /** A strip on the chest: points are across as part of the chest's width, up as part of the trunk's height. */
  const strip = (color: string, path: [number, number, number][], off: number, thick?: number) =>
    skin(ribbon(trunk, path.map(([x, y, wide]) => [x * chest, up(y), wide * chest]), off, thick), color, onTrunk)

  const outer = spec.coat ?? spec.jacket, shirt = outer ? spec.inner ?? spec.top : spec.top
  wrap(spec.bottom, 0, stood - u * 0.24, waistY + u * 0.06)
  // A plain neckline is open in a small V, with the skin of the chest in it.
  const plain = spec.collar === false || spec.open
  if (plain) wrap(spec.skin, -0.002, up(0.66), up(1.01))
  wrap(shirt, spec.belt || outer ? 0.003 : 0.008, spec.belt || outer ? waistY : stood + u * 0.16, up(plain ? 0.975 : 1.01), plain ? (y) => 0.52 * smoothstep(y, up(0.8), up(0.985)) : undefined, 0.002)
  let over = 0.004
  const neckR = u * (b.neck ?? 0.2), neckTop = where(head).y + u * 0.32
  /** How thick the neck is, from inside the head (0) to down in the shoulders (1). */
  const neckAt = (k: number) => neckR * (1 + 3.2 * Math.max(0, k - 0.3) ** 1.6)
  // A collar stands round the neck, higher behind, with two points in front.
  const collar = (color: string, tall: number, gap: number) => {
    const spots: number[] = [], index: number[] = [], N = 25
    for (const k of [0, 0.55, 1]) for (let i = 0; i < N; i++) {
      const a = lerp(gap, Math.PI * 2 - gap, i / (N - 1)), c = Math.cos(a), ends = smoothstep(Math.min(a, Math.PI * 2 - a), gap - 0.01, gap + 0.35)
      // Up close to the neck, then folded over and down on the outside.
      const y = up(0.955) + u * 0.085 * (0.5 - c * 0.5) + (k === 1 ? tall * lerp(0.1, 0.35, ends) : k ? tall : -u * 0.03), at = (neckTop - y) / (u * 0.8)
      const out = neckAt(at) + u * (k === 1 ? 0.04 : 0.018)
      spots.push(Math.sin(a) * out, y, c * out * 1.02 + lerp(u * 0.035, -u * 0.05, at))
    }
    for (let j = 0; j < 2; j++) for (let i = 0; i < N - 1; i++) { const p = j * N + i; index.push(p, p + 1, p + N, p + 1, p + N + 1, p + N) }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3))
    g.setIndex(index)
    g.computeVertexNormals()
    skin(g, color, () => [[torso, 1]])
  }
  if (spec.collar !== false) collar(shades(shirt, 1.06), u * 0.115, spec.open ? 0.62 : outer ? 0.42 : 0.3)
  if (outer) {
    over = 0.02
    const low = spec.coat ? 0.46 : 0.3, hem = stood - u * (spec.coat ? 0.1 : 0.3)
    // The gap at the front: a V down to the button, closed there, falling open again towards the hem.
    const edge = (y: number) => y > up(low) ? 0.115 * smoothstep(y, up(low), up(0.8)) - 0.012 : -0.012 + 0.09 * smoothstep(up(low) - y, u * 0.85, u * 1.5)
    const gap = (y: number) => Math.atan2(edge(y) * chest, frontOf(trunk, 0, y))
    wrap(outer, 0.017, hem, up(1), gap, 0.002)
    for (const s of [-1, 1]) {
      // The lapel lies folded back along the edge, with its notch below the collar.
      strip(shades(outer, 1.16), [[s * 0.022, low, 0.01], [s * 0.115, 0.6, 0.13], [s * 0.19, 0.795, 0.2]], 0.028, 0.008)
      strip(shades(outer, 1.24), [[s * 0.185, 0.815, 0.13], [s * 0.172, 0.9, 0.105], [s * 0.165, 0.985, 0.085]], 0.031, 0.008)
      strip(shades(outer, 0.82), [[s * 0.27, 0.16, 0.2], [s * 0.27, 0.185, 0.2]], 0.024)
    }
    // Behind the neck the collar lies on the shoulders and runs down into the lapels.
    wrap(shades(outer, 1.2), (y) => 0.027 - 0.03 * smoothstep(y, up(0.975), up(1)), up(0.938), up(1), (y) => gap(y) + 0.3)
    for (const y of [low - 0.03, low - 0.17]) add(torso, new THREE.SphereGeometry(u * 0.045, 10, 8).scale(1, 1, 0.45), shades(outer, 0.45), chest * 0.03, torsoH * y, frontOf(trunk, 0, up(y)) + 0.021)
  } else if (spec.top && !spec.vest) strip(shades(spec.top, 0.86), [[0, 0.08, 0.03], [0, 0.93, 0.03]], 0.013)
  if (spec.vest) {
    over = 0.032
    const gap = (y: number) => 0.02 + 0.34 * smoothstep(y, up(0.66), up(0.96))
    wrap(spec.vest, 0.026, up(0), up(0.95), gap, 0.003)
    for (const y of [0.2, 0.42]) wrap('#d6dee8', 0.0285, up(y), up(y + 0.045))
    for (const s of [-1, 1]) strip('#d6dee8', [[s * 0.28, 0.465, 0.07], [s * 0.27, 0.86, 0.07]], 0.031)
    strip('#3a414a', [[0, 0.01, 0.022], [0, 0.66, 0.022]], 0.031)
  }
  if (spec.belt) {
    wrap('#2b2119', 0.011, waistY - u * 0.02, waistY + u * 0.12)
    add(torso, new THREE.BoxGeometry(0.046, 0.034, 0.01), '#b8c0cc', 0, u * 0.05, frontOf(trunk, 0, waistY + u * 0.05) + 0.015)
  }
  if (spec.lanyard) {
    // From round the neck down to the card, lying on whatever is worn.
    for (const s of [-1, 1]) strip(spec.lanyard, [[s * 0.022, 0.53, 0.026], [s * 0.1, 0.8, 0.026], [s * 0.135, 0.97, 0.026]], over + 0.011)
    strip('#dfe3e6', [[0, 0.37, 0.15], [0, 0.515, 0.15]], over + 0.014)
    strip(spec.lanyard, [[0, 0.478, 0.15], [0, 0.505, 0.15]], over + 0.017)
    strip(shades(spec.skin, 0.8), [[-0.035, 0.405, 0.05], [-0.035, 0.462, 0.05]], over + 0.017)
  }
  if (spec.stethoscope) {
    for (const s of [-1, 1]) strip('#2c323b', [[s * 0.17, 0.6, 0.03], [s * 0.19, 0.84, 0.03], [s * 0.14, 0.97, 0.03]], over + 0.016, 0.01)
    add(torso, new THREE.SphereGeometry(0.024, 12, 8).scale(1, 1, 0.45), '#c4cdd6', chest * 0.17, torsoH * 0.585, frontOf(trunk, chest * 0.17, up(0.585)) + over + 0.012)
  }

  // The neck leans forward out of the shoulders and turns with the head.
  const throat = new THREE.Color(spec.skin)
  skin(tube([0, neckTop, 0], [0, 0.18, 0.36, 0.54, 0.7, 0.84, 1].map((k) => {
    const wide = neckAt(k)
    return [k * u * 0.8, wide, wide * 1.02, lerp(u * 0.035, -u * 0.05, k)] as [number, number, number, number]
  })), (p, into) => into.copy(throat).multiplyScalar(lerp(0.96, 0.66, smoothstep(p.y, neckTop - u * 0.6, neckTop - u * 0.2))), (p) => {
    const k = smoothstep(p.y, neckTop - u * 0.62, neckTop - u * 0.12)
    return [[torso, 1 - k], [head, k]]
  })

  const seed = [...spec.name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7)
  const face = makeFace(spec, u, head, material, seed)

  // Seated, the thighs rest on the seat and slope to where the feet reach the floor.
  const seatY = (options.seat ?? 0.49) + thighR * 0.8
  const slope = Math.asin(THREE.MathUtils.clamp((seatY - shin - foot) / thigh, -0.5, 0.8))
  if (spec.coat) {
    // The coat's skirt hangs open at the front and goes with the thighs, so that it lies over the lap of somebody sitting.
    const long = thigh * 0.8, top = stood + u * 0.05
    const rings: Ring[] = [[top - long, hipW * 0.6, depth * 0.56, depth * 0.58], [top - long * 0.5, hipW * 0.56, depth * 0.5, depth * 0.54], [top, hipW * 0.5, depth * 0.43, depth * 0.48]]
    skin(cloth(rings, 0.02, top - long, top, (y) => 0.1 + 0.16 * smoothstep(top - y, 0, long), 0.006), dyed(spec.coat, 0.96), (p) => {
      const k = 0.85 * smoothstep(top - p.y, 0, u * 0.45), side = smoothstep(p.x, -hipW * 0.16, hipW * 0.16)
      return [[hips, 1 - k], [legs[0].hip, k * (1 - side)], [legs[1].hip, k * side]]
    })
  }

  const sleeve = outer ?? spec.top, loose = outer ? 1.07 : 1
  let phone: THREE.Object3D | undefined
  arms.forEach(({ arm, elbow, wrist }, i) => {
    const s = i ? 1 : -1, at = where(arm).toArray() as V, long = upper + fore
    const bends = (p: THREE.Vector3): [THREE.Bone, number][] => {
      const k = smoothstep(at[1] - p.y, upper - u * 0.2, upper + u * 0.2)
      return [[arm, 1 - k], [elbow, k]]
    }
    // Thick at the shoulder, bent cloth at the elbow, narrow at the wrist.
    const girth = (d: number) => armR * (d < upper ? lerp(1.02, 0.93, smoothstep(d, u * 0.1, upper)) : lerp(0.93, 0.72, smoothstep(d, upper + u * 0.15, long)))
    // The top of the sleeve leans in, so that it runs on from the slope of the shoulder.
    const rounded: [number, number, number, number, number][] = [0, 0.3, 0.6, 0.85].map((k) => [-armR * 0.72 * Math.cos(k * Math.PI / 2), armR * 1.02 * loose * Math.sin(k * Math.PI / 2) + 1e-4, armR * 1.06 * loose * Math.sin(k * Math.PI / 2) + 1e-4, 0, -s * armR * 0.75 * (1 - k) ** 1.5])
    const down = (from: number, to: number, by: number, n: number) => Array.from({ length: n }, (_, k) => { const d = lerp(from, to, k / (n - 1)); return [d, girth(d) * by, girth(d) * by * 1.04] as [number, number, number] })
    const crumple = (d: number, a: number) => 0.03 * Math.exp(-(((d - upper) / (u * 0.34)) ** 2)) * Math.sin(d * 95 + Math.cos(a) * 2) + 0.01 * Math.sin(d * 48 + a * 2)
    const end = spec.shortSleeves ? upper * 0.62 : long
    if (spec.shortSleeves) {
      skin(tube(at, [...down(upper * 0.4, long, 0.94, 16)]), (p, into) => into.copy(throat).multiplyScalar(lerp(0.8, 1, smoothstep(at[1] - p.y, end * 0.95, end * 1.15))), bends)
      const cuff = girth(end) * 1.2
      skin(tube(at, [...rounded, ...down(armR * 0.1, end, 1.14, 9), [end + 0.002, cuff, cuff * 1.04], [end - u * 0.05, cuff * 0.84, cuff * 0.86]], (d, a) => 0.02 * Math.sin(d * 50 + a * 2)), dyed(sleeve), bends)
    } else {
      const cuff = girth(long) * loose * 1.12
      skin(tube(at, [...rounded, ...down(armR * 0.1, long - u * 0.1, loose, 22), [long - u * 0.03, cuff, cuff], [long, cuff * 0.99, cuff * 0.99], [long - u * 0.04, cuff * 0.82, cuff * 0.82]], crumple), dyed(sleeve), bends)
      if (outer) skin(tube([at[0], at[1], at[2]], [[long - u * 0.05, cuff * 0.84, cuff * 0.84], [long + u * 0.05, cuff * 0.86, cuff * 0.86], [long + u * 0.02, cuff * 0.7, cuff * 0.7]]), shirt, () => [[elbow, 1]])
    }
    add(wrist, new THREE.CylinderGeometry(armR * 0.56, armR * 0.56, u * 0.26, 14).scale(0.86, 1, 1.1), spec.skin, 0, u * 0.03, 0)
    hand(s, u * 1.18, (shape, x, y, z, turn, shade = 1) => add(wrist, shape, shades(spec.skin, shade), x, y, z, turn))
    if (s === 1) {
      phone = new THREE.Group()
      const box = (color: string, w: number, h: number, d: number, x: number) => {
        const m = new THREE.Mesh(tinted(new RoundedBoxGeometry(w, h, d, 2, w * 0.45), new THREE.Color(color)), material)
        m.position.x = x
        phone!.add(m)
      }
      box('#1e242b', 0.01, 0.145, 0.072, 0)
      box('#5fa4e8', 0.003, 0.13, 0.064, -0.005)
      phone.position.set(-u * 0.15, -u * 0.42, u * 0.05)
      wrist.add(phone)
    }
  })

  legs.forEach(({ hip, ankle, knee }) => {
    const at = where(hip).toArray() as V, long = thigh + shin
    const rings: [number, number, number, number][] = Array.from({ length: 24 }, (_, k) => {
      const d = lerp(-u * 0.12, long + u * 0.06, k / 23)
      const r = d < thigh ? lerp(1.04, 0.72, smoothstep(d, 0, thigh * 1.05)) : lerp(0.72, 0.56, smoothstep(d, thigh, thigh + shin * 0.7))
      return [d, thighR * r, thighR * r * 1.06, -u * 0.04 * smoothstep(d, thigh, thigh + shin * 0.4) * (1 - smoothstep(d, thigh + shin * 0.5, long))]
    })
    const crumple = (d: number, a: number) => 0.03 * Math.exp(-(((d - thigh) / (u * 0.35)) ** 2)) * Math.sin(d * 80 + Math.cos(a) * 2) + 0.045 * smoothstep(d, long - u * 0.4, long) * Math.sin(d * 100 + a) + 0.014 * Math.sin(d * 37 + a)
    skin(tube(at, rings, crumple), (p, into) => into.set(spec.bottom).multiplyScalar(1 - 0.3 * smoothstep(p.y, at[1] - u * 0.5, at[1]) * smoothstep(-Math.sign(at[0]) * (p.x - at[0]), 0, thighR)), (p) => {
      const d = at[1] - p.y, bent = smoothstep(d, thigh - u * 0.22, thigh + u * 0.22), held = 0.6 * (1 - smoothstep(d, -u * 0.1, u * 0.35))
      return [[hips, held], [hip, (1 - held) * (1 - bent)], [knee, (1 - held) * bent]]
    })
    const shoe = new RoundedBoxGeometry(thighR * 1.12, foot * 0.92, u * 1.02, 4, foot * 0.34), spots = shoe.attributes.position
    for (let i = 0; i < spots.count; i++) {
      // Low and round at the toe, high at the ankle, narrow at the heel.
      const k = spots.getZ(i) / (u * 0.54), y = spots.getY(i) + foot * 0.46
      spots.setY(i, y * lerp(1.05, 0.5, smoothstep(k, -0.35, 0.75)) - foot * 0.46)
      spots.setX(i, spots.getX(i) * (1 + 0.1 * Math.sin(k * 2.2) - 0.3 * smoothstep(k, 0.5, 1)))
    }
    shoe.computeVertexNormals()
    const out = Math.sign(at[0]) * 0.12
    add(ankle, shoe, spec.shoes, 0, -foot * 0.5, u * 0.2, [0, out, 0])
    const sole = new THREE.CylinderGeometry(1, 1, foot * 0.13, 20).scale(thighR * 0.6, 1, u * 0.55)
    add(ankle, sole, shades(spec.shoes, 0.5), 0, -foot * 0.93, u * 0.2, [0, out, 0])
  })
  finish(material, spec)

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
  const reachTo = new THREE.Vector3(), aside = new THREE.Vector3(), swivel = new THREE.Quaternion(), end = new THREE.Vector3()
  // Two bones to a point: the elbow opens to the distance, then the shoulder turns the whole arm onto it.
  /** Sitting with nothing to do, the hands lie on the desk where they were typing, or on the thighs. */
  const lap = [new THREE.Vector3(), new THREE.Vector3()]
  const reach = () => {
    const lower = fore + u * 0.6
    group.updateMatrixWorld(true)
    arms.forEach(({ arm, elbow }, i) => {
      if (keys && pose === 'sit') reachTo.set(...keys[i]).add(aside.set((i ? 0.05 : -0.05), 0.006, 0).applyQuaternion(group.quaternion))
      else if (keys) reachTo.set(keys[i][0] + Math.sin(time * (2.3 + i * 0.7)) * 0.025, keys[i][1] + Math.max(0, Math.sin(time * 11 + i * Math.PI)) * 0.022, keys[i][2])
      else legs[i].hip.localToWorld(reachTo.copy(lap[i].set((i ? -1 : 1) * thighR * 0.25, -thigh * 0.86, thighR * 1.12)))
      // Fingers lift and fall a little, never below the keys.
      // The hands drift along the keys as they type.
      torso.worldToLocal(reachTo).sub(arm.position)
      const far = THREE.MathUtils.clamp(reachTo.length(), Math.abs(upper - lower) + 0.001, upper + lower - 0.001)
      const bend = Math.PI - Math.acos(THREE.MathUtils.clamp((upper * upper + lower * lower - far * far) / (2 * upper * lower), -1, 1))
      end.set(0, -upper - lower * Math.cos(bend), lower * Math.sin(bend)).normalize()
      arm.quaternion.setFromUnitVectors(end, reachTo.normalize())
      // Elbows stand out a little from the sides.
      arm.quaternion.premultiply(swivel.setFromAxisAngle(reachTo, (i ? 1 : -1) * 0.32))
      elbow.rotation.set(-bend, 0, 0)
    })
  }
  const apply = (ease: number) => {
    const p = poses[pose], walking = pose === 'walk', step = Math.sin(time * rate)
    const seated = pose === 'sit' || pose === 'type'
    set(torso, p.torso, ease, Math.sin(time * 2.1) * 0.018, lean)
    set(head, p.head, ease, nod + face.chin(), yaw)
    arms.forEach(({ arm, elbow, wrist }, i) => {
      set(wrist, [0, (i ? -1 : 1) * p.palm, 0], ease)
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
    if (seated) hips.position.y = seatY
    else {
      // The hips drop by however much the straighter leg has been bent, which keeps that foot on the floor.
      const reach = (l: (typeof legs)[number]) => thigh * Math.cos(l.hip.rotation.x) + shin * Math.cos(l.hip.rotation.x + l.knee.rotation.x)
      hips.position.y = foot + Math.max(reach(legs[0]), reach(legs[1]))
    }
    if (pose === 'sit' || (pose === 'type' && keys)) reach()
  }
  apply(1)

  // For the placement check: what they are doing, and where their fingertips are.
  group.userData.typist = () => {
    group.updateMatrixWorld(true)
    return { pose, tips: arms.map(({ elbow }) => elbow.localToWorld(new THREE.Vector3(0, -fore - u * 0.6, 0)).toArray()) }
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
    if (!o.userData.person || !o.visible) return
    const joints: number[] = [...o.position.toArray()]
    o.traverse((j) => { if (j !== o && (j.type === 'Group' || j.type === 'Bone')) joints.push(j.quaternion.x, j.quaternion.y, j.quaternion.z) })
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
  manager: { name: 'Office manager', height: 1.66, open: true, face: { jaw: 0.98, chin: 0.92, nose: 0.9, cheek: 1, lips: 1, eyes: 1.04, brow: 0.85, age: 0 }, eyes: '#5a4330', lipstick: 0.6, earrings: '#d9b56a', skin: '#e2bda2', hair: '#8c7e74', style: 'bob', build: { shoulder: 1.68, chest: 1.4, waist: 1.24, hip: 1.44, bust: 1, neck: 0.186, arm: 0.2 }, top: '#cdd8e6', jacket: '#483440', bottom: '#2d282e', shoes: '#221e20', lanyard: '#a63852', glasses: '#7a5248' },
} satisfies Record<string, Spec>
