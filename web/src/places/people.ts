/**
 * The people of the 3D places. Shaped heads with faces that move (face.ts), softly lofted bodies (body.ts), one
 * material: every bone is one merged mesh with its colours in the corners.
 * The skeleton, the poses, the colours and the story's characters were first sketched with Gemini and rebuilt here.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { builder, cloth, frontOf, ribbon, ringAt, tube, type Ring } from './body'
import { makeFace, people } from './face'
import { move, type Mover, type Pose, type Props, type Way } from './motion'
export { spoke, type Pose } from './motion'
import { inHand } from './grips'
import { tinted } from './hair'
import { joints } from './handShape'
import type { Traits } from './head'

type V = [number, number, number]
export type Spec = {
  name: string
  height: number
  skin: string
  hair: string
  style: 'short' | 'cropped' | 'receding' | 'sidepart' | 'bun' | 'bob' | 'ponytail' | 'wavy' | 'curls' | 'bald'
  /** What sets their face apart, each about 1. */
  face?: Partial<Traits>; eyes?: string; lipstick?: number; stubble?: number; earrings?: string
  /** How full a beard is, 0 to 1.5; and a moustache by itself. */
  beard?: number; moustache?: boolean
  /** A wider or longer head, about 1. */
  wide?: number; long?: number
  /** How they go about things. */
  way?: Way
  /** Widths and thicknesses, as multiples of the head's height. */
  build?: Partial<Record<'shoulder' | 'chest' | 'waist' | 'hip' | 'arm' | 'thigh' | 'bust' | 'neck' | 'belly', number>>
  top: string; bottom: string; shoes: string
  coat?: string; jacket?: string; vest?: string; inner?: string
  shortSleeves?: boolean
  /** False for a round neck without a collar. */
  collar?: boolean
  /** The top button undone. */
  open?: boolean
  glasses?: string; lanyard?: string; stethoscope?: boolean; belt?: boolean; hardHat?: string; cap?: string
}

export type Person = Mover & { group: THREE.Group }

const shadeMaterial = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2, depthWrite: false })

export function createPerson(spec: Spec, options: { pose?: Pose; seat?: number } = {}): Person {
  // Everything is measured in heads: an adult is about seven of them tall.
  const u = (spec.height + 0.02) / (6.3 + 1.05 * (spec.long ?? 1)), b = spec.build ?? {}
  const shoulder = u * (b.shoulder ?? 1.8) * 1.1, chest = u * (b.chest ?? 1.5) * 0.86, waist = u * (b.waist ?? 1.26) * 0.86, hipW = u * (b.hip ?? 1.36), bust = b.bust ?? 0, belly = b.belly ?? 0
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
  const { bone, where, skin, add, hand, finish } = builder(group), palm = u * 0.72
  const hips = bone(group, 0, stood), torso = bone(hips, 0, u * 0.44)
  const head = bone(torso, 0, torsoH + neck * 0.8)
  const waistY = where(torso).y, up = (part: number) => waistY + torsoH * part
  const shades = (color: string, by: number) => `#${new THREE.Color(color).multiplyScalar(by).getHexString()}`

  const joint = { x: shoulder * 0.485 - armR * 1.16, y: up(0.826) }
  // The trunk from the seat to the neck, in the body's own space.
  const trunk: Ring[] = [
    [stood - u * 0.24, hipW * 0.34, depth * 0.28, depth * 0.33], [stood - u * 0.06, hipW * 0.475, depth * 0.41, depth * 0.47], [stood + u * 0.14, hipW * 0.485, depth * 0.42, depth * 0.47],
    [up(0.06), waist * 0.52, depth * (0.4 + belly * 0.17), depth * 0.39], [up(0.24), (waist * 0.6 + chest * 0.4) * 0.5, depth * (0.41 + belly * 0.24), depth * 0.38], [up(0.5), chest * 0.49, depth * (0.45 + bust * 0.08 + belly * 0.1), depth * 0.43],
    [up(0.63), chest * 0.52, depth * (0.47 + bust * 0.1), depth * 0.46], [up(0.75), chest * 0.55, depth * (0.43 + bust * 0.03), depth * 0.47], [up(0.855), joint.x * 1.1, depth * 0.35, depth * 0.43],
    [up(0.925), joint.x * 0.8, depth * 0.27, depth * 0.36], [up(0.97), joint.x * 0.47, depth * 0.23, depth * 0.31], [up(1.01), u * 0.21, u * 0.17, u * 0.23],
  ]
  const arms = ([-1, 1] as const).map((s) => {
    const arm = bone(torso, s * joint.x, joint.y - waistY, -u * 0.03), elbow = bone(arm, 0, -upper), wrist = bone(elbow, 0, -fore)
    // Halfway down the forearm, for the turn of the hand: it is spread along the arm and not all in the wrist.
    const roll = bone(elbow, 0, -fore * 0.55), fingers: THREE.Bone[] = []
    joints.forEach(([y, x, z], k) => {
      const last = k % 2 ? joints[k - 1] : undefined
      fingers.push(last ? bone(fingers[k - 1], (x - last[1]) * s * palm, (y - last[0]) * palm, (z - last[2]) * palm) : bone(wrist, x * s * palm, y * palm, z * palm))
    })
    return { arm, elbow, roll, wrist, fingers }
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
  const wrap = (color: string, off: number | ((y: number, ahead: number) => number), from: number, to: number, open?: (y: number) => number, fold = 0) => skin(cloth(trunk, off, from, to, open, fold), dyed(color), onTrunk)
  /** A strip on the chest: points are across as part of the chest's width, up as part of the trunk's height. */
  const strip = (color: string, path: [number, number, number][], off: number, thick?: number) =>
    skin(ribbon(trunk, path.map(([x, y, wide]) => [x * chest, up(y), wide * chest]), off, thick), color, onTrunk)

  const outer = spec.coat ?? spec.jacket, shirt = outer ? spec.inner ?? spec.top : spec.top
  wrap(spec.bottom, 0, stood - u * 0.24, waistY + u * 0.06)
  // A plain neckline is open in a small V, with the skin of the chest in it.
  const plain = spec.collar === false || spec.open
  // Under a jacket the back is never seen, so it is drawn in, well clear of the jacket's own.
  const under = (off: number) => (outer ? (_: number, ahead: number) => off - 0.022 * smoothstep(-ahead, -0.25, 0.15) : off)
  if (plain) wrap(spec.skin, under(-0.002), up(0.66), up(1.01))
  wrap(shirt, under(spec.belt || outer ? 0.003 : 0.008), spec.belt || outer ? waistY : stood + u * 0.16, up(plain ? 0.975 : 1.01), plain ? (y) => 0.52 * smoothstep(y, up(0.8), up(0.985)) : undefined, 0.002)
  let over = 0.004
  const neckR = u * Math.max(b.neck ?? 0.2, 0.19), neckTop = where(head).y + u * 0.32
  /** How thick the neck is, from inside the head (0) to down in the shoulders (1). */
  const neckAt = (k: number) => Math.min(neckR * (1 + 3.2 * Math.max(0, k - 0.3) ** 1.6), neckR + u * 0.085)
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
    const edge = (y: number) => y > up(low) ? 0.115 * smoothstep(y, up(low), up(0.8)) - 0.012 : -0.012 + (spec.coat ? 0 : 0.09) * smoothstep(up(low) - y, u * 0.85, u * 1.5)
    const gap = (y: number) => Math.atan2(edge(y) * chest, frontOf(trunk, 0, y))
    wrap(outer, 0.017, hem, up(1), gap, 0.002)
    for (const s of [-1, 1]) {
      // The lapel lies folded back along the edge, with its notch below the collar.
      strip(shades(outer, 1.16), [[s * 0.022, low, 0.01], [s * 0.115, 0.6, 0.13], [s * 0.19, 0.795, 0.2]], 0.028, 0.008)
      strip(shades(outer, 1.24), [[s * 0.185, 0.815, 0.13], [s * 0.172, 0.9, 0.105], [s * 0.165, 0.985, 0.085]], 0.031, 0.008)
      strip(shades(outer, 0.82), [[s * 0.27, 0.16, 0.2], [s * 0.27, 0.185, 0.2]], 0.024)
    }
    // Behind the neck the collar lies on the shoulders and runs down into the lapels.
    wrap(shades(outer, 1.2), (y) => 0.018 + 0.008 * smoothstep(y, up(0.95), up(0.965)) - 0.03 * smoothstep(y, up(0.98), up(1)), up(0.95), up(1), (y) => gap(y) + 0.3)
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
  if (spec.belt && !outer) {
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
  skin(tube([0, neckTop, 0], [0, 0.18, 0.36, 0.52, 0.66, 0.78].map((k) => {
    const wide = neckAt(k)
    return [k * u * 0.8, wide, wide * 1.02, lerp(u * 0.035, -u * 0.05, k)] as [number, number, number, number]
  })), (p, into) => into.copy(throat).multiplyScalar(lerp(0.96, 0.66, smoothstep(p.y, neckTop - u * 0.6, neckTop - u * 0.2))), (p) => {
    const k = smoothstep(p.y, neckTop - u * 0.62, neckTop - u * 0.12)
    return [[torso, 1 - k], [head, k]]
  })

  // Arms and hands have the tone of the face, which is a little warmer and darker than the plain skin.
  const flesh = new THREE.Color(spec.skin).lerp(new THREE.Color('#d8664c'), 0.07).multiplyScalar(0.94)
  const seed = [...spec.name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7)
  const face = makeFace(spec, u, head, material, seed)

  if (spec.coat) {
    // The coat's skirt hangs open at the front and goes with the thighs, so that it lies over the lap of somebody sitting.
    const long = thigh * 0.8, top = stood + u * 0.12
    const rings: Ring[] = [[top - long, hipW * 0.6, depth * 0.56, depth * 0.58], [top - long * 0.5, hipW * 0.56, depth * 0.5, depth * 0.54], [top, hipW * 0.495, depth * 0.43, depth * 0.48]]
    skin(cloth(rings, 0.02, top - long, top, (y) => -0.05 + 0.24 * smoothstep(top - y, u * 0.1, long), 0.002), dyed(spec.coat), (p) => {
      const k = 0.85 * smoothstep(top - p.y, 0, u * 0.45), side = smoothstep(p.x, -hipW * 0.16, hipW * 0.16)
      return [[hips, 1 - k], [legs[0].hip, k * (1 - side)], [legs[1].hip, k * side]]
    })
  }

  const sleeve = outer ?? spec.top, loose = outer ? 1.07 : 1
  arms.forEach(({ arm, elbow, roll, wrist, fingers }, i) => {
    const s = i ? 1 : -1, at = where(arm).toArray() as V, long = upper + fore
    const bends = (p: THREE.Vector3): [THREE.Bone, number][] => {
      const d = at[1] - p.y, k = smoothstep(d, upper - u * 0.2, upper + u * 0.2), r = smoothstep(d, upper + fore * 0.2, upper + fore * 0.62), w = smoothstep(d, upper + fore * 0.7, long + u * 0.02) * 0.92
      return [[arm, 1 - k], [elbow, k * (1 - r)], [roll, k * r * (1 - w)], [wrist, k * r * w]]
    }
    // Thick at the shoulder, bent cloth at the elbow, narrow at the wrist.
    const girth = (d: number) => armR * (d < upper ? lerp(1.02, 0.93, smoothstep(d, u * 0.1, upper)) : lerp(0.93, 0.68, smoothstep(d, upper + u * 0.15, long)))
    // The top of the sleeve leans in, so that it runs on from the slope of the shoulder.
    const rounded: [number, number, number, number, number][] = [0, 0.3, 0.6, 0.85].map((k) => [-armR * 0.72 * Math.cos(k * Math.PI / 2), armR * 1.02 * loose * Math.sin(k * Math.PI / 2) + 1e-4, armR * 1.06 * loose * Math.sin(k * Math.PI / 2) + 1e-4, 0, -s * armR * 0.75 * (1 - k) ** 1.5])
    const down = (from: number, to: number, by: number, n: number) => Array.from({ length: n }, (_, k) => { const d = lerp(from, to, k / (n - 1)); return [d, girth(d) * by, girth(d) * by * 1.04] as [number, number, number] })
    const crumple = (d: number, a: number) => 0.03 * Math.exp(-(((d - upper) / (u * 0.34)) ** 2)) * Math.sin(d * 95 + Math.cos(a) * 2) + 0.01 * Math.sin(d * 48 + a * 2)
    const end = spec.shortSleeves ? upper * 0.62 : long
    if (spec.shortSleeves) {
      skin(tube(at, [...down(upper * 0.4, long - u * 0.22, 0.94, 14), [long - u * 0.08, palm * 0.118, palm * 0.162], [long, palm * 0.105, palm * 0.153], [long + u * 0.06, palm * 0.09, palm * 0.137], [long + u * 0.1, palm * 0.07, palm * 0.11]]), (p, into) => into.copy(flesh).multiplyScalar(lerp(0.8, 1, smoothstep(at[1] - p.y, end * 0.95, end * 1.15))), bends)
      const cuff = girth(end) * 1.2
      skin(tube(at, [...rounded, ...down(armR * 0.1, end, 1.14, 9), [end + 0.002, cuff, cuff * 1.04], [end - u * 0.05, cuff * 0.84, cuff * 0.86]], (d, a) => 0.02 * Math.sin(d * 50 + a * 2)), dyed(sleeve), bends)
    } else {
      const cuff = girth(long) * loose * 1.12
      skin(tube(at, [...rounded, ...down(armR * 0.1, long - u * 0.1, loose, 22), [long - u * 0.03, cuff, cuff], [long, cuff * 0.99, cuff * 0.99], [long - u * 0.04, cuff * 0.82, cuff * 0.82]], crumple), dyed(sleeve), bends)
      if (outer) skin(tube([at[0], at[1], at[2]], [[long - u * 0.05, cuff * 0.84, cuff * 0.84], [long + u * 0.05, cuff * 0.86, cuff * 0.86], [long + u * 0.02, cuff * 0.7, cuff * 0.7]]), shirt, bends)
    }
    hand(s, palm, flesh, wrist, fingers)
  })

  legs.forEach(({ hip, ankle, knee }) => {
    const at = where(hip).toArray() as V, long = thigh + shin
    const rings: [number, number, number, number][] = Array.from({ length: 24 }, (_, k) => {
      const d = lerp(-u * 0.12, long + u * 0.06, k / 23)
      const r = d < thigh ? lerp(1.04, 0.72, smoothstep(d, 0, thigh * 1.05)) + 0.17 * (1 - smoothstep(d, 0, u * 0.55)) - 0.32 * (1 - smoothstep(d, -u * 0.12, u * 0.12)) : lerp(0.72, 0.56, smoothstep(d, thigh, thigh + shin * 0.7))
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

  // How far the belly comes forward, and how far the arms hang out to clear the sides.
  const front = Math.max(...trunk.slice(0, 7).map((r) => r[2]))
  // An arm hangs just clear of the widest part beside it.
  const beside = Math.max(ringAt(trunk, joint.y - upper)[1], ringAt(trunk, joint.y - upper * 0.7)[1]) + armR * (outer ? 1.02 : 0.9)
  const splay = Math.max(0, Math.asin(THREE.MathUtils.clamp((beside - joint.x) / upper, 0, 0.4)) - 0.06) + (spec.coat ? 0.05 : 0)
  const props = things(group, arms, palm, material)
  const mover = move({ group, hips, torso, head, arms, legs }, { upper, fore, palm, thigh, shin, foot, thick: thighR, eyes: u * 0.5, front, splay, seat: options.seat ?? 0.49 }, face, seed, options.pose ?? 'stand', props, spec.way)
  const made: Person = Object.assign(mover, { group })
  group.userData.typist = made.typist
  // For the check that arms stay out of the body: its rings, and what they are measured from.
  group.userData.trunk = { rings: trunk, waist: waistY, hips, torso, arms }
  group.userData.actor = made
  return made
}

/** What people work with. They are there all along and shown by what somebody is doing. */
function things(group: THREE.Object3D, arms: { wrist: THREE.Object3D }[], palm: number, material: THREE.Material): Props {
  const [right, left] = arms.map((a) => a.wrist)
  const made = (into: THREE.Object3D, parts: [color: string, shape: THREE.BufferGeometry, x: number, y: number, z: number][]) => {
    // One piece for each thing, however many colours it has.
    const shapes = parts.map(([color, shape, x, y, z]) => { const g = tinted(shape.translate(x, y, z), new THREE.Color(color)); return g.index ? g.toNonIndexed() : g })
    const g = new THREE.Mesh(mergeGeometries(shapes), material)
    g.receiveShadow = true
    g.visible = false
    into.add(g)
    return g
  }
  const slab = (w: number, h: number, d: number, r = 0.004) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 3, h / 3, d / 3))
  const lines = Array.from({ length: 7 }, (_, i): [string, THREE.BufferGeometry, number, number, number] => ['#8d97a3', new THREE.BoxGeometry(0.15 - (i % 3) * 0.03, 0.0006, 0.003), -(i % 3) * 0.015, 0.0078, 0.075 - i * 0.026])
  const pen = made(right, [['#23446f', new THREE.CylinderGeometry(0.0042, 0.0036, 0.13, 8), 0, 0.03, 0], ['#c9ced6', new THREE.ConeGeometry(0.0036, 0.014, 8).rotateX(Math.PI), 0, -0.042, 0]])
  inHand(pen, 'pen', -1, palm, 0.049)
  // A grip the hand closes round, with the scanner along the top of it.
  const scanner = made(right, [['#22272e', slab(0.028, 0.034, 0.115, 0.012), 0, 0, 0], ['#e0a321', slab(0.046, 0.13, 0.044, 0.015), 0, -0.02, 0.072], ['#c23b32', slab(0.036, 0.006, 0.03), 0, -0.086, 0.072]])
  inHand(scanner, 'scanner', -1, palm)
  const phone = made(left, [['#1e242b', slab(0.009, 0.145, 0.072, 0.004), 0, 0, 0], ['#5fa4e8', slab(0.002, 0.13, 0.064, 0.001), -0.0048, 0, 0]])
  inHand(phone, 'phone', 1, palm)
  const cup = made(right, [['#d9d4c8', new THREE.CylinderGeometry(0.037, 0.03, 0.095, 18), 0, 0, 0], ['#4a2f20', new THREE.CircleGeometry(0.033, 16).rotateX(-Math.PI / 2), 0, 0.0478, 0], ['#7a5a3c', new THREE.CylinderGeometry(0.0375, 0.034, 0.04, 18, 1, true), 0, 0.004, 0]])
  inHand(cup, 'cup', -1, palm)
  // It stands upright in a hand that reaches round it: the hand's own thumb side is up.
  cup.rotation.x = Math.PI / 2
  return {
    clipboard: made(group, [['#6b4a30', slab(0.23, 0.006, 0.31), 0, 0, 0], ['#eceae2', slab(0.205, 0.002, 0.27, 0.001), 0, 0.005, -0.008], ['#a9b0b8', slab(0.09, 0.014, 0.024), 0, 0.009, 0.14], ...lines]),
    parcel: made(group, [['#b08a5a', slab(0.28, 0.18, 0.21, 0.006), 0, 0, 0], ['#c9ae82', new THREE.BoxGeometry(0.281, 0.181, 0.045), 0, 0, 0], ['#f1efe8', new THREE.BoxGeometry(0.09, 0.001, 0.06), -0.07, 0.0912, -0.055], ['#23262b', new THREE.BoxGeometry(0.06, 0.0012, 0.018), -0.07, 0.0914, -0.05]]),
    pen, scanner, phone, cup,
  }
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
  priyaNair: { name: 'Priya Nair', height: 1.64, skin: '#9e6b4f', hair: '#1a1514', style: 'bun', top: '#2d5c8a', bottom: '#2c3440', shoes: '#1e1f24', vest: '#d9eb26', lanyard: '#1d69c2', belt: true, build: { shoulder: 1.62, chest: 1.36, waist: 1.14, hip: 1.38, arm: 0.18, thigh: 0.31, bust: 0.8, neck: 0.17 }, face: { jaw: 0.93, chin: 0.88, nose: 0.95, cheek: 1.1, lips: 1.25, eyes: 1.06, brow: 1.1, age: 0 }, eyes: '#3a2415', lipstick: 0.45, earrings: '#d9b56a', way: { quick: 1.35, upright: 0.03 } },
  efuaOsei: { name: 'Efua Osei', height: 1.68, skin: '#7a4c34', hair: '#1b1512', style: 'cropped', top: '#3b4a5e', bottom: '#2f3640', shoes: '#2a221c', vest: '#d9eb26', hardHat: '#e8e8e4', belt: true, build: { shoulder: 1.92, chest: 1.62, waist: 1.42, hip: 1.52, arm: 0.225, thigh: 0.36, bust: 0.7, neck: 0.2 }, face: { jaw: 1.04, chin: 1.05, nose: 1.15, cheek: 1.5, lips: 1.6, eyes: 0.98, brow: 0.9, age: 0.4 }, eyes: '#2f1d12', wide: 1.05, way: { tempo: 0.95, sway: 1.3 } },
  vicDoyle: { name: 'Vic Doyle', height: 1.81, skin: '#dfb497', style: 'short', top: '#4c6648', bottom: '#3a424a', shoes: '#3c2c20', shortSleeves: true, belt: true, hardHat: '#ebb922', build: { shoulder: 2.2, chest: 1.84, waist: 1.7, hip: 1.62, belly: 1, arm: 0.24, thigh: 0.37, neck: 0.25 }, hair: '#9a948c', face: { jaw: 1.14, chin: 1.2, nose: 1.4, cheek: 1.6, lips: 0.7, eyes: 0.9, brow: 1.5, age: 1.6 }, eyes: '#5f7d8c', moustache: true, stubble: 0.12, wide: 1.08, way: { tempo: 1.16, sway: 2, heavy: 1.5 } },
  danaCole: { name: 'Dana Cole', height: 1.7, skin: '#e2b59a', hair: '#8d5330', style: 'ponytail', top: '#6a4d7d', bottom: '#2d3b4e', shoes: '#2b2826', vest: '#f28c28', belt: true, build: { shoulder: 1.8, chest: 1.42, waist: 1.16, hip: 1.4, arm: 0.205, thigh: 0.34, bust: 0.7, neck: 0.18 }, face: { jaw: 1, chin: 1.05, nose: 0.8, cheek: 1.3, lips: 0.95, eyes: 1.02, brow: 0.8, age: 0 }, eyes: '#5d7a4a', way: { tempo: 0.9, quick: 1.2 } },
  driver: { name: 'Visiting driver', height: 1.77, skin: '#c69374', hair: '#3b302a', style: 'cropped', top: '#7a828e', jacket: '#2c3d54', bottom: '#3b4a5e', shoes: '#2a221c', cap: '#1e3c68', belt: true, build: { shoulder: 1.98, chest: 1.74, waist: 1.68, hip: 1.56, belly: 0.55, arm: 0.23, thigh: 0.36, neck: 0.24 }, face: { jaw: 1.1, chin: 1.12, nose: 1.25, cheek: 1.2, lips: 0.9, eyes: 0.92, brow: 1.45, age: 0.8 }, eyes: '#4a3524', beard: 1.1, wide: 1.05, way: { tempo: 1.1, sway: 1.6, heavy: 1.2, upright: -0.05 } },
  okafor: { name: 'Dr. Amara Okafor', height: 1.73, skin: '#6a422b', top: '#1f6e78', coat: '#eef1f5', bottom: '#2c3540', shoes: '#1f1d1c', stethoscope: true, style: 'cropped', hair: '#3d3834', build: { shoulder: 1.76, chest: 1.42, waist: 1.22, hip: 1.46, arm: 0.195, thigh: 0.33, bust: 0.9, neck: 0.172 }, face: { jaw: 0.95, chin: 0.95, nose: 1.1, cheek: 1.6, lips: 1.5, eyes: 1.02, brow: 0.9, age: 0.6 }, eyes: '#2a1a10', lipstick: 0.6, earrings: '#d6d2c8', long: 1.05, way: { upright: 0.06, tempo: 1.05 } },
  ana: { name: 'Ana Reyes', height: 1.62, skin: '#c8916d', hair: '#241c1a', top: '#8f3f58', bottom: '#2e333d', shoes: '#2b2022', lanyard: '#2b6cb0', glasses: '#4c382a', style: 'curls', build: { shoulder: 1.66, chest: 1.46, waist: 1.32, hip: 1.56, arm: 0.2, thigh: 0.35, bust: 1.1, neck: 0.176 }, face: { jaw: 1.08, chin: 1.02, nose: 0.85, cheek: 1.7, lips: 1.2, eyes: 1.1, brow: 1.05, age: 0 }, eyes: '#4a2f1c', lipstick: 0.5, wide: 1.05, long: 0.97, way: { two: true, sway: 1.3 } },
  sam: { name: 'Sam Lee', height: 1.76, skin: '#e0bc96', hair: '#1c1d22', style: 'sidepart', top: '#3c8e91', bottom: '#2d686b', shoes: '#dde3e8', shortSleeves: true, stethoscope: true, build: { shoulder: 1.84, chest: 1.4, waist: 1.16, hip: 1.22, arm: 0.19, thigh: 0.29, neck: 0.185 }, face: { jaw: 0.96, chin: 0.95, nose: 0.9, cheek: 0.8, lips: 0.95, eyes: 0.97, brow: 1.25, age: 0 }, eyes: '#2c1c12', long: 1.04, wide: 0.97, way: { tempo: 0.92, quick: 1.4, upright: -0.04 } },
  tomas: { name: 'Tomas', height: 1.79, skin: '#d5a88d', hair: '#4a3a2d', style: 'short', top: '#3d5a73', bottom: '#5e564a', shoes: '#2a2826', lanyard: '#d9721e', glasses: '#22262e', belt: true, build: { shoulder: 1.96, chest: 1.56, waist: 1.36, hip: 1.34, arm: 0.215, thigh: 0.33, neck: 0.21 }, face: { jaw: 1.02, chin: 1.05, nose: 1.2, cheek: 0.9, lips: 0.85, eyes: 0.95, brow: 1.3, age: 0.3 }, eyes: '#5b6f7c', beard: 0.55, way: { quick: 1.1, upright: -0.05 } },
  morgan: { name: 'J. Morgan', height: 1.71, skin: '#b57f5d', hair: '#382a22', style: 'wavy', top: '#3f7351', bottom: '#2f3842', shoes: '#332922', shortSleeves: true, lanyard: '#2e7d47', belt: true, build: { shoulder: 1.8, chest: 1.56, waist: 1.4, hip: 1.46, arm: 0.21, thigh: 0.345, bust: 0.6, neck: 0.19 }, face: { jaw: 1, chin: 0.95, nose: 1.05, cheek: 1.3, lips: 1.1, eyes: 1, brow: 1.15, age: 0.3 }, eyes: '#46301f', long: 1.03, way: { sway: 1.4 } },
  itAdmin: { name: 'IT administrator', height: 1.76, skin: '#d8b096', top: '#4e5f73', jacket: '#243040', bottom: '#222830', shoes: '#1f1e1e', glasses: '#2c3440', lanyard: '#2d76e3', style: 'bald', hair: '#4a3626', build: { shoulder: 1.9, chest: 1.6, waist: 1.5, hip: 1.42, arm: 0.21, thigh: 0.34, neck: 0.22 }, face: { jaw: 1.08, chin: 1.1, nose: 1.1, cheek: 0.8, lips: 0.8, eyes: 0.93, brow: 1.35, age: 0.5 }, eyes: '#4f6a78', beard: 1.4, way: { quick: 1.25, upright: -0.07 } },
  ibrahim: { name: 'Ibrahim Lindqvist', height: 1.84, skin: '#c99c7d', style: 'receding', top: '#6d8aa6', bottom: '#343c4a', shoes: '#3b261c', belt: true, hair: '#8b857d', build: { shoulder: 1.8, chest: 1.42, waist: 1.3, hip: 1.26, arm: 0.19, thigh: 0.29, neck: 0.19 }, face: { jaw: 0.94, chin: 1.02, nose: 1.45, cheek: 1.1, lips: 0.75, eyes: 0.92, brow: 1.5, age: 1.8 }, eyes: '#4b3a28', moustache: true, long: 1.08, wide: 0.96, way: { two: true, tempo: 1.18, upright: 0.05 } },
  manager: { name: 'Office manager', height: 1.66, open: true, face: { jaw: 0.98, chin: 0.92, nose: 0.9, cheek: 1, lips: 1, eyes: 1.04, brow: 0.85, age: 0 }, eyes: '#5a4330', lipstick: 0.6, earrings: '#d9b56a', skin: '#e2bda2', hair: '#8c7e74', style: 'bob', build: { shoulder: 1.68, chest: 1.4, waist: 1.24, hip: 1.44, bust: 1, neck: 0.186, arm: 0.2 }, top: '#cdd8e6', jacket: '#483440', bottom: '#2d282e', shoes: '#221e20', lanyard: '#a63852', glasses: '#7a5248' },
  // Visitors of the clinic, and its new nurse.
  mrsPatel: { name: 'Mrs Patel', height: 1.55, skin: '#a9724f', hair: '#b9b4ae', style: 'bun', top: '#8e4a63', coat: '#4f6f6a', bottom: '#3a3540', shoes: '#3b2a24', glasses: '#8a6a3a', earrings: '#d9b56a', build: { shoulder: 1.64, chest: 1.52, waist: 1.4, hip: 1.54, arm: 0.195, thigh: 0.34, bust: 1.1, neck: 0.18, belly: 0.3 }, face: { jaw: 1.02, chin: 0.9, nose: 1.15, cheek: 1.5, lips: 0.9, eyes: 0.94, brow: 0.8, age: 1.8 }, eyes: '#3a2415', wide: 1.04, long: 0.97, way: { tempo: 1.4, sway: 1.5, upright: -0.08 } },
  mrHughes: { name: 'Mr Hughes', height: 1.8, skin: '#dcae90', hair: '#d8d3ca', style: 'receding', top: '#6b7f4a', jacket: '#6a5138', bottom: '#4a4f58', shoes: '#3a2a20', build: { shoulder: 1.86, chest: 1.58, waist: 1.42, hip: 1.4, arm: 0.2, thigh: 0.31, neck: 0.2, belly: 0.3 }, face: { jaw: 0.98, chin: 1.08, nose: 1.5, cheek: 1, lips: 0.7, eyes: 0.88, brow: 1.7, age: 2 }, eyes: '#6f8ea0', beard: 0.6, long: 1.05, way: { tempo: 1.3, heavy: 1.2, upright: -0.1 } },
  youngPatient: { name: 'A young patient', height: 1.72, skin: '#6e4630', hair: '#14100f', style: 'curls', top: '#d08a2a', bottom: '#3a567c', shoes: '#e4e4e0', collar: false, build: { shoulder: 1.74, chest: 1.32, waist: 1.12, hip: 1.22, arm: 0.18, thigh: 0.285, neck: 0.178 }, face: { jaw: 0.93, chin: 0.9, nose: 1.05, cheek: 0.9, lips: 1.35, eyes: 1.08, brow: 1, age: 0 }, eyes: '#2a1a10', wide: 0.97, way: { tempo: 0.88, quick: 1.3, sway: 1.4, upright: -0.09 } },
  graceMbeki: { name: 'Grace Mbeki', height: 1.66, skin: '#5f3b28', hair: '#120e0d', style: 'ponytail', top: '#2b62a6', bottom: '#24508a', shoes: '#f0f0ee', shortSleeves: true, lanyard: '#e0b23c', earrings: '#e4e0d6', lipstick: 0.55, build: { shoulder: 1.72, chest: 1.44, waist: 1.2, hip: 1.48, arm: 0.195, thigh: 0.34, bust: 0.9, neck: 0.174 }, face: { jaw: 1, chin: 0.93, nose: 1, cheek: 1.6, lips: 1.5, eyes: 1.08, brow: 0.95, age: 0 }, eyes: '#2a1a10', way: { tempo: 0.94, quick: 1.2, upright: 0.05 } },
} satisfies Record<string, Spec>
