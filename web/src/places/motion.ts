/**
 * How people move: poses, walking, typing, turning to somebody, and the small movements nobody is without. A skeleton
 * at rest stands with its arms down, facing +z, every joint unturned.
 */
import * as THREE from 'three'
import { moodOf, type Face, type Mood } from './face'
import { hold, touching, wristFor } from './grips'
import { chance } from './hair'
import { fans, postures, type PostureName } from './handShape'

const { clamp, lerp, smoothstep } = THREE.MathUtils
type V = [number, number, number]
export type Pose = 'stand' | 'sit' | 'type' | 'lean' | 'phone' | 'armsCrossed' | 'walk' | 'pockets' | Job
/** Work done with both hands: writing on a clipboard, standing or seated; scanning a parcel; lifting one; at the wheel; on the phone; with a cup of coffee. */
export type Job = 'write' | 'note' | 'scan' | 'lift' | 'drive' | 'phone' | 'cup'
export type Props = Partial<Record<'phone' | 'cup' | 'clipboard' | 'pen' | 'scanner' | 'parcel', THREE.Object3D>>
/** How somebody goes about things, each about 1: `tempo` a slower step, `sway` and `heavy` in it, `quick` hands, `upright` in radians, `two` fingers. */
export type Way = { tempo?: number; sway?: number; heavy?: number; quick?: number; upright?: number; two?: boolean }
const shown: Partial<Record<Pose, (keyof Props)[]>> = { phone: ['phone'], cup: ['cup'], write: ['clipboard', 'pen'], note: ['clipboard', 'pen'], scan: ['parcel', 'scanner'], lift: ['parcel'] }
const jobs = new Set<Pose>(['write', 'note', 'scan', 'lift', 'drive', 'phone', 'cup']), seats = new Set<Pose>(['sit', 'type', 'note', 'drive'])

export type Skeleton = {
  group: THREE.Object3D
  hips: THREE.Object3D; torso: THREE.Object3D; head: THREE.Object3D
  /** The one at -x comes first in every pair. */
  arms: { arm: THREE.Object3D; elbow: THREE.Object3D; roll: THREE.Object3D; wrist: THREE.Object3D; fingers: THREE.Object3D[] }[]
  legs: { hip: THREE.Object3D; knee: THREE.Object3D; ankle: THREE.Object3D }[]
}
/** Poses in which the hands are put somewhere: every job, in the pockets, and round each other. */
const handy = new Set<Pose>([...jobs, 'pockets', 'armsCrossed'])

/** Lengths in metres. `palm` is from the wrist to the fingertips; `eyes` from the head's joint up to the eyes, `front` how far the belly comes forward; `splay` is how far the arms hang out from the sides, as an angle. */
export type Size = { upper: number; fore: number; palm: number; thigh: number; shin: number; foot: number; thick: number; eyes: number; seat: number; front: number; splay: number }

/** `palm` is how far the hands are turned from facing the body to facing back. */
type Stance = { palm: number; torso: V; head: V; arm: [V, V]; elbow: [V, V]; hip: [V, V]; knee: [V, V] }
const still: Stance = { palm: 0.2, torso: [0, 0, 0], head: [0, 0, 0], arm: [[0.07, 0, -0.05], [0.05, 0, 0.05]], elbow: [[-0.31, 0, 0], [-0.26, 0, 0]], hip: [[0, 0, -0.03], [0, 0, 0.03]], knee: [[0, 0, 0], [0, 0, 0]] }
const poses: Record<Pose, Stance> = {
  stand: still,
  sit: { ...still, palm: 1.5, torso: [0.03, 0, 0] },
  type: { ...still, palm: 1.5, torso: [0.05, 0, 0] },
  lean: { ...still, torso: [0.14, 0.06, 0.02], head: [-0.08, -0.05, 0], arm: [[-0.08, 0, -0.06], [-0.13, 0, 0.06]], elbow: [[-0.34, 0, 0], [-0.46, 0, 0]], hip: [[-0.1, 0, -0.04], [0.1, 0, 0.03]], knee: [[0.12, 0, 0], [0.02, 0, 0]] },
  phone: { ...still, torso: [0.04, 0, 0], head: [0.06, 0, 0] }, cup: still, pockets: { ...still, torso: [-0.02, 0, 0] },
  armsCrossed: { ...still, torso: [-0.03, 0, 0] },
  write: { ...still, torso: [0.03, 0, 0] }, note: { ...still, torso: [0.08, 0, 0] }, scan: { ...still, torso: [0.05, 0, 0] }, lift: still, drive: { ...still, torso: [-0.03, 0, 0] },
  walk: { ...still, torso: [0.05, 0, 0], head: [-0.03, 0, 0], elbow: [[-0.34, 0, 0], [-0.34, 0, 0]] },
}

/** The last line anybody said on screen: whoever is being talked to is the one saying it. */
let line = { text: '', at: 0 }
export const spoke = (text: string) => { line = { text, at: performance.now() } }

/** What somebody's eyes are on. */
export type Focus = 'hands' | 'you' | 'aside' | 'screen' | 'keys' | 'paper' | 'ahead' | 'around'

export type Mover = {
  walkSpeed: number
  /** Where their face is now, in the world. */
  face: (into: THREE.Vector3) => THREE.Vector3
  /** How briskly they walk: 1 is a stroll. */
  pace: (times: number) => void
  setPose: (pose: Pose) => void
  /** Where the hands go while typing, left then right, and the mouse if there is one, in the world. */
  typeOn: (hands: [V, V], mouse?: V) => void
  /** Something near them they may notice, such as whoever walks past. A `sudden` one, such as a noise, is looked at whatever they are doing. */
  lookAt: (point?: THREE.Vector3, sudden?: boolean) => void
  /** Somebody talks to them: they finish what their hands are doing, then turn to them, until told otherwise. */
  address: (point: THREE.Vector3 | undefined) => void
  update: (seconds: number) => void
  setMood: (mood: Mood) => void
  /** Moves their mouth for a line, and takes the mood it sounds like. */
  say: (text: string) => void
  /** The chair they sit in, if it can turn with them. */
  sitIn: (chair: THREE.Object3D) => void
  /** What they are doing, and where the fingertips on the keys are, for the placement check; `miss` is how far a hand is from where it should be. */
  typist: () => { pose: Pose; tips: number[][]; eyes: Focus; miss: number }
}

/** How far a head turns on its shoulders, and the shoulders over the hips of somebody sitting. Further round, the chair turns or the feet step. */
const NECK = 1, WAIST = 0.3
/**
 * How a mood shows in the whole body: how far they lean in, how long they rest between runs of typing, how fast the
 * keys go, and how quickly everything else does.
 */
const manner: Record<Mood, { lean: number; rest: [number, number]; keys: number; pace: number }> = {
  calm: { lean: -0.11, rest: [1.4, 4], keys: 1.25, pace: 0.8 },
  busy: { lean: 0.18, rest: [0.35, 1], keys: 0.75, pace: 1.5 },
  worried: { lean: 0.05, rest: [1.8, 4.5], keys: 1.35, pace: 1.1 },
  angry: { lean: 0.08, rest: [0.8, 2], keys: 0.85, pace: 1.2 },
}
/** One walking cycle, in seconds, how much of it a foot is on the ground, and how far a cycle goes in leg lengths. */
const CYCLE = 1.04, STANCE = 0.62, REACH = 1.04
/** How the sole is tipped through a cycle: the heel lands first, rolls flat, lifts off over the toes and swings through. */
const soles = [[0, 0.2], [0.1, 0], [0.34, 0], [0.62, -0.6], [0.74, -0.42], [0.88, 0.08], [1, 0.2]]
function sole(p: number) {
  const i = Math.max(1, soles.findIndex((s) => s[0] >= p)), [a, b] = [soles[i - 1], soles[i]]
  return lerp(a[1], b[1], smoothstep(p, a[0], b[0]))
}

export function move(on: Skeleton, size: Size, face: Face, seed: number, start: Pose, props: Props = {}, way: Way = {}): Mover {
  const { group, hips, torso, head, arms, legs } = on
  const { upper, fore, palm, thigh, shin, foot } = size, torsoTop = head.position.y
  // Seated, the thighs rest on the seat and slope to where the feet reach the floor.
  const seatY = size.seat + size.thick * 0.8
  const slope = Math.asin(clamp((seatY - shin - foot) / thigh, -0.5, 0.8))

  /** A slow wander between -1 and 1 that never quite repeats, different for everybody. */
  const drift = (rate: number, k: number) => Math.sin(time * rate + seed * 1.7 + k * 2.3) * 0.6 + Math.sin(time * rate * 0.43 + seed + k * 5.1) * 0.4
  let pose = start, time = seed * 3.1, yaw = 0, nod = 0, tilt = 0
  let target: THREE.Vector3 | undefined, spoken: THREE.Vector3 | undefined
  let brisk = 1, heard = 0, lean = 0, keys: [V, V] | undefined, mouse: V | undefined
  /** How much each of these is going on, 0 to 1, so that one runs into the next. */
  let walked = start === 'walk' ? 1 : 0, sat = seats.has(start) ? 1 : 0, holding = handy.has(start) ? 1 : 0, jobTime = seed % 7, squat = 0, worked = start === 'type' ? 1 : 0
  let steps = seed, side = seed % 2 ? 1 : -1, weight = 0, rested = 1, stirAt = time + 8 + (seed % 7) * 6, shiftAt = time + 60 + (seed % 9) * 25, startled = 0, telling = 0
  const any = chance(seed + 3), between = (from: number, to: number) => from + (to - from) * any()
  /** Where the eyes rest: what on, until when, and the point, in the person's own space. The head follows by `share`. */
  let focus: Focus = 'around', focusEnds = 0, share = 1, before = '', movedAt = -9
  const at = new THREE.Vector3(), eyesOn = new THREE.Vector3(), offset = new THREE.Vector3(), other = new THREE.Vector3()
  /** Hands stop a moment after somebody speaks and start again a moment after they leave. */
  let chair: THREE.Object3D | undefined, swung = 0, away = 0, lowered = 0, rolled = 0, faced = group.rotation.y, spin = 0
  let liftedAt = -9
  let paused = false
  let stopAt = 0, resumeAt = 0, noticed = -99, breakEnds = 0, sudden = false
  let mood: Mood = 'calm'

  const now = new Map<THREE.Object3D, THREE.Vector3>(), eye = new THREE.Vector3(), goal = new THREE.Vector3()
  const set = (joint: THREE.Object3D, to: V, ease: number, x = 0, y = 0, z = 0) => {
    let v = now.get(joint)
    if (!v) now.set(joint, (v = new THREE.Vector3(...to)))
    v.lerp(eye.set(...to), ease)
    joint.rotation.set(v.x + x, v.y + y, v.z + z)
  }

  const reachTo = new THREE.Vector3(), back = new THREE.Vector3(), aside = new THREE.Vector3(), swivel = new THREE.Quaternion(), end = new THREE.Vector3()
  /** Where each wrist is and how it is turned, in the person's own space, on its way to what it holds. */
  const wrists = [0, 1].map(() => ({ at: new THREE.Vector3(), turn: new THREE.Quaternion() })), wanted = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), turning = new THREE.Quaternion(), held = [hold(), hold()]
  let handsSet = false
  /**
   * Seated, the hands are on something: the keys, the desk beside them while listening, or the thighs. Each arm is two
   * bones to a point: the elbow opens to the distance, then the shoulder turns the whole arm onto it.
   */
  const placed = new THREE.Vector3(), armWas = new THREE.Quaternion(), wristWas = new THREE.Quaternion(), task = new THREE.Vector3(0, 1, 0.4), slant = new THREE.Euler(-0.55, 0, 0), spot = new THREE.Vector3()
  /** What a hand does for the work being done. The thing worked on is put in place too. */
  const grip = (i: number) => {
    const s = i ? 1 : -1, big = (thigh + shin) / 3.18, waist = hips.position.y + torso.position.y, h = held[i]
    if (pose === 'write' || pose === 'note') {
      // Lines of writing, then a look up. The board lies on the left hand, its edge under the thumb.
      const at = pose === 'note' ? spot.set(0.05, waist + big * 0.36, size.front + 0.3) : spot.set(0.03, waist + big * 0.86, size.front + 0.25 + Math.max(0, size.front - 0.135) * 0.5)
      const line = (jobTime * 0.42 * (way.quick ?? 1)) % 6, along = line % 1
      props.clipboard?.position.copy(at)
      props.clipboard?.rotation.copy(slant)
      task.copy(at)
      if (i) {
        h.posture = 'under'; h.touch = 'palm'
        h.at.set(0.062, -0.004, -0.045)
        h.fingers.set(-0.9, 0, 0.42)
        h.palm.set(0, 1, 0)
      } else {
        h.posture = 'pen'; h.touch = 'tip'
        // Small quick strokes along the line, and back to start the next.
        h.at.set(lerp(-0.07, 0.05, along < 0.85 ? along / 0.85 : (1 - along) / 0.15), 0.008 + (along > 0.85 ? 0.006 : 0.0015 * Math.max(0, Math.sin(jobTime * 9))), 0.07 - Math.floor(line) * 0.022 + 0.004 * Math.sin(jobTime * 23))
        h.fingers.set(0.13, 0.26, 0.96)
        h.palm.set(0.56, -0.71, -0.42)
      }
      for (const v of [h.at, h.fingers, h.palm]) v.applyEuler(slant)
      h.at.add(at)
      return
    }
    if (pose === 'scan') {
      // The parcel lies on one hand and is turned on it now and then; the other points the scanner at its label.
      const quarter = Math.floor(jobTime / 8) + smoothstep(jobTime % 8, 5.9, 7.1), at = spot.set(0.05, waist + big * 0.42, size.front + 0.18)
      props.parcel?.position.copy(at)
      props.parcel?.rotation.set(0, -quarter * Math.PI, 0)
      task.copy(at)
      if (i) {
        h.posture = 'under'; h.touch = 'palm'
        h.at.set(at.x + 0.05, at.y - 0.091, at.z + 0.01)
        h.fingers.set(-0.92, 0, 0.35)
        h.palm.set(0, 1, 0)
      } else {
        h.posture = 'handle'; h.touch = 'fist'
        h.at.set(at.x - 0.19 + 0.025 * Math.sin(jobTime * 0.9), at.y + 0.25 + 0.01 * Math.sin(jobTime * 1.7), at.z - 0.05)
        h.fingers.set(0.5, -0.8, 0.22)
        h.palm.set(0.85, 0.5, 0)
      }
      return
    }
    if (pose === 'lift') {
      // Down for it with the knees, up close to the body, set down high, and a moment's rest.
      const t = (jobTime / (way.tempo ?? 1)) % 8, low = 1 - smoothstep(t, 1.2, 3) + smoothstep(t, 6.4, 8), high = smoothstep(t, 3.6, 4.8) * (1 - smoothstep(t, 5.4, 6.6))
      squat = low * big * 0.95
      const at = spot.set(0, lerp(lerp(waist + big * 0.35, big * 1.68, low), waist + big * 1.05, high), size.front + lerp(lerp(0.17, 0.27, low), 0.27, high))
      props.parcel?.position.copy(at)
      props.parcel?.rotation.set(0, 0, 0)
      task.copy(at)
      h.posture = 'side'; h.touch = 'palm'
      h.at.set(s * 0.141, at.y - 0.02, at.z + 0.01)
      h.fingers.set(0, -0.45, 0.89)
      h.palm.set(-s, 0, 0)
      return
    }
    if (pose === 'pockets') {
      // Down in the front pockets, which go with the hips.
      const { x, y } = hips.position
      h.posture = 'side'; h.touch = 'palm'
      h.at.set(x + legs[i].hip.position.x * 1.38, y - big * 0.08, size.front * 0.36)
      h.fingers.set(-s * 0.2, -0.95, 0.22)
      h.palm.set(-s * 0.8, 0, -0.6)
      return
    }
    if (pose === 'armsCrossed') {
      // The right forearm lies over the left, its hand on the other arm; the left hand is tucked in behind the right arm.
      const wide = arms[1].arm.position.x
      h.posture = 'lie'; h.touch = 'palm'
      h.at.set(i ? -wide * 0.7 : wide * 0.98, waist + big * (i ? 0.9 : 0.84), size.front + (i ? 0.004 : 0.085))
      h.fingers.set(-s * 0.9, i ? 0.16 : 0.3, i ? -0.4 : -0.35)
      h.palm.set(s * 0.3, i ? 0 : -0.2, -1)
      // They go with the shoulders.
      for (const v of [h.at, h.fingers, h.palm]) v.applyAxisAngle(up, torso.rotation.y)
      h.at.x += hips.position.x
      return
    }
    if (pose === 'phone') {
      // Held up to read, the other arm hanging or its hand under the elbow.
      const at = task.set(0.07, waist + big * 1.22 + 0.006 * drift(0.7, 30), size.front + 0.2)
      h.posture = 'phone'; h.touch = 'phone'
      h.at.copy(at)
      h.palm.set(-0.07, 0.5, -0.85)
      h.fingers.set(-0.863, 0.43, 0.25)
      return
    }
    if (pose === 'cup') {
      // A sip now and then; between them the cup is held at the chest.
      const t = (jobTime / (way.tempo ?? 1)) % 13, sip = smoothstep(t, 8, 9.4) * (1 - smoothstep(t, 10.8, 12.2))
      h.posture = 'cup'; h.touch = 'cup'
      h.at.set(lerp(-0.09, -0.02, sip), lerp(waist + big * 0.92, waist + torsoTop + size.eyes * 0.5, sip), lerp(size.front + 0.16, size.front + 0.1, sip))
      h.fingers.set(0.45, 0.35 * sip, 0.88)
      h.palm.set(0.88, 0, -0.45)
      task.set(0, waist + big * 1.6, 5)
      return
    }
    // At the wheel: small corrections, both hands closed round the rim.
    const steer = 0.28 * drift(0.8, 20) + 0.1 * drift(2.1, 21), a = steer + (i ? 0.25 : Math.PI - 0.25)
    task.set(0, waist + big * 1.2, 6)
    h.posture = 'wheel'; h.touch = 'fist'
    h.at.set(Math.cos(a) * 0.17, waist + big * 0.42 + Math.sin(a) * 0.17 * 0.55, size.front + 0.32 + Math.sin(a) * 0.17 * 0.8)
    h.fingers.set(0, -0.45, 0.89)
    h.palm.set(-Math.cos(a), -Math.sin(a) * 0.55, -Math.sin(a) * 0.8)
  }
  /** Typing, stroke by stroke: words of a few keys, runs of a few words, then a rest to read or a reach for the mouse. */
  let strokeAt = 0, word = 0, words = 3, handAt = 0, posture = 0, mouseEnds = -9, toMouse = 0
  const pressed = [0, 1].map(() => [-9, -9, -9, -9, -9]), drifted = [new THREE.Vector2(), new THREE.Vector2()], overTo = [new THREE.Vector2(), new THREE.Vector2()]
  const strokes = (seconds: number, working: boolean) => {
    if (!working) { strokeAt = time + 0.35; mouseEnds = Math.min(mouseEnds, time) }
    const { rest, keys: pace } = manner[mood], quick = (pace * (way.two ? 1.9 : 1)) / (way.quick ?? 1)
    while (time >= strokeAt) {
      if (time < mouseEnds) {
        // A click or two while the hand is there.
        if (time > mouseEnds - 1.6) pressed[0][0] = time
        strokeAt = Math.min(mouseEnds + 0.3, time + between(0.5, 1.4))
      } else if (word > 0) {
        if (any() < 0.66) handAt = 1 - handAt
        const pick = any(), finger = way.two ? 0 : pick < 0.42 ? 0 : pick < 0.74 ? 1 : pick < 0.92 ? 2 : 3
        pressed[handAt][finger] = strokeAt
        strokeAt += quick * (0.085 + any() ** 2 * 0.17)
        word--
      } else {
        word = 2 + Math.floor(any() * 7)
        // A thumb on the space bar ends each word, mostly the same one.
        if (words > 0) pressed[any() < 0.85 ? 0 : 1][4] = strokeAt
        // The hands shift a key or so along between words, never up.
        for (const to of overTo) to.set((any() - 0.5) * 0.03, (any() - 0.5) * 0.016)
        if (words-- > 0) strokeAt += quick * between(0.13, 0.34)
        else {
          words = 1 + Math.floor(any() * 5)
          if (mouse && any() < 0.4) mouseEnds = strokeAt + between(2.2, 4.2)
          strokeAt += between(...rest)
        }
      }
    }
    toMouse += ((time < mouseEnds ? 1 : 0) - toMouse) * (1 - Math.exp(-seconds * 6))
    drifted.forEach((o, i) => o.lerp(overTo[i], 1 - Math.exp(-seconds * 5)))
  }
  /** Every finger on its way to how it should be bent: near joint and far joint of four fingers, then the thumb's four. */
  const bends = [0, 1].map(() => [...postures.rest.fingers.flat(), ...postures.rest.thumb, 0])
  const curl = (i: number, name: PostureName, ease: number) => {
    const s = i ? 1 : -1, to = postures[name], now = bends[i], { fingers } = arms[i]
    for (let k = 0; k < 8; k++) now[k] += (to.fingers[k >> 1][k & 1] + (name === 'rest' ? drift(0.4, 40 + k + i * 9) * 0.035 : 0) - now[k]) * ease
    for (let k = 0; k < 4; k++) now[8 + k] += ((to.thumb[k] ?? 0) - now[8 + k]) * ease
    for (let k = 0; k < 5; k++) {
      // A key goes down a few millimetres, from the knuckle.
      const since = time - pressed[i][k], down = smoothstep(since, 0, 0.045) * (1 - smoothstep(since, 0.06, 0.17))
      if (k < 4) {
        fingers[k * 2].rotation.set(fans[k], 0, -s * (now[k * 2] + down * 0.12))
        fingers[k * 2 + 1].rotation.z = -s * now[k * 2 + 1]
      } else {
        fingers[8].rotation.set(now[8], 0, -s * (now[9] + down * 0.14))
        fingers[9].rotation.set(now[10], 0, s * now[11])
      }
    }
  }
  const reach = (ease: number) => {
    // Put somewhere else at once, the hands are there at once too.
    if (placed.distanceTo(group.position) > 0.3) handsSet = false
    placed.copy(group.position)
    group.updateMatrixWorld(true)
    arms.forEach((joint, i) => {
      const { arm, elbow, roll, wrist } = joint, s = i ? 1 : -1, h = held[i], working = handy.has(pose)
      // One hand is enough for a phone or a cup.
      if (free(i)) { curl(i, 'rest', ease); return }
      const lap = (to: THREE.Vector3, along: number) => group.worldToLocal(legs[i].hip.localToWorld(to.set(-s * size.thick * 0.1, -thigh * along, size.thick * 1.04)))
      if (working) grip(i)
      else if (keys && pose !== 'walk') {
        const over = toMouse > 0.5 && !i
        h.posture = away > 0.4 ? 'lie' : over ? 'mouse' : worked > 0.3 ? 'keys' : 'lie'
        h.touch = over ? 'mouse' : 'keys'
        reachTo.set(...keys[i])
        reachTo.add(aside.set(s * lerp(0.03, 0, worked) + drifted[i].x * worked, 0.004, drifted[i].y * worked).applyQuaternion(group.quaternion))
        if (!i && mouse && toMouse > 0.001) {
          // Over to the mouse in a low arc, and resting on it.
          const lift = 0.02 * Math.sin(Math.PI * clamp(toMouse, 0, 1))
          reachTo.lerp(aside.set(mouse[0] + drift(1.3, 11) * 0.004, mouse[1], mouse[2] + 0.02 + drift(1.1, 12) * 0.004), smoothstep(toMouse, 0, 1))
          reachTo.y += lift
        }
        group.worldToLocal(reachTo)
        h.fingers.set(-s * 0.1, -0.16, 1)
        h.palm.set(0, -1, -0.16)
        if (away > 0.001) {
          // Off the desk: up and back first, and down to the lap only once the chair has turned clear of it.
          back.set(s * 0.19, reachTo.y + 0.07, 0.36)
          reachTo.lerp(back, smoothstep(away, 0, 1)).lerp(lap(aside, 0.8), smoothstep(lowered, 0, 1))
        }
        h.at.copy(reachTo)
      } else {
        // The palm on the thigh, the fingers towards the knee and a little in.
        h.posture = 'lie'; h.touch = 'lie'
        lap(h.at, 0.72)
        h.fingers.copy(lap(aside, 1)).sub(h.at).normalize()
        h.palm.set(0, -1, 0)
        h.fingers.x -= s * 0.22
      }
      // Speaking, one hand lifts off now and then to go with the words.
      if (!working) h.at.y += telling * smoothstep(drift(1.7, i * 3), 0.1, 0.7) * (i ? 1 : 0.6) * 0.06
      curl(i, h.posture, ease)
      const w = wrists[i]
      wristFor(h, s, palm, turning, wanted)
      if (!handsSet) { w.at.copy(wanted); w.turn.copy(turning) }
      const quick = Math.min(1, ease * (worked > 0.9 || working ? 2.5 : 1))
      w.at.lerp(wanted, quick)
      w.turn.slerp(turning, quick)
      armWas.copy(arm.quaternion)
      wristWas.copy(wrist.quaternion)
      const bentBefore = elbow.rotation.x
      torso.worldToLocal(group.localToWorld(goal.copy(w.at))).sub(arm.position)
      const far = clamp(goal.length(), Math.abs(upper - fore) + 0.001, upper + fore - 0.001)
      const bend = Math.PI - Math.acos(clamp((upper * upper + fore * fore - far * far) / (2 * upper * fore), -1, 1))
      end.set(0, -upper - fore * Math.cos(bend), fore * Math.sin(bend)).normalize()
      arm.quaternion.setFromUnitVectors(end, goal.normalize())
      // Elbows stand out a little from the sides.
      arm.quaternion.premultiply(swivel.setFromAxisAngle(goal, s * (lerp(lerp(0.3, 0.06, away), 0.42, lowered) + size.splay * (1 - away) + Math.max(0, size.front - 0.125) * 7 + (pose === 'armsCrossed' ? 0.85 : pose === 'lift' ? 0.3 : working ? 0.3 : keys ? 0.2 : 0.78))))
      elbow.rotation.set(-bend, 0, 0)
      // The hand is turned as it should be in the person's own space, whatever the arm does.
      wrist.quaternion.copy(swivel.copy(torso.quaternion).premultiply(hips.quaternion).multiply(arm.quaternion).multiply(elbow.quaternion).invert()).multiply(w.turn)
      if (working && holding < 0.999) {
        // Taken up from however the arms were.
        arm.quaternion.copy(armWas.slerp(arm.quaternion, holding))
        elbow.rotation.x = lerp(bentBefore, elbow.rotation.x, holding)
        wrist.quaternion.copy(wristWas.slerp(wrist.quaternion, holding))
      }
      twist(roll, wrist)
    })
    handsSet = true
  }
  /** Half of a hand's turn is taken up in the forearm. */
  const twist = (roll: THREE.Object3D, wrist: THREE.Object3D) => {
    const { y, w } = wrist.quaternion, turn = 2 * Math.atan2(y, w)
    roll.rotation.y = Math.atan2(Math.sin(turn), Math.cos(turn)) * 0.5
  }
  /** Whether a hand has nothing to do with what is being done. */
  const free = (i: number) => (pose === 'phone' && !i) || (pose === 'cup' && !!i)

  /**
   * Where somebody standing has their feet, in the world. A foot stays exactly there while the body sways over it or
   * turns, and when the body has come too far round, one foot at a time is lifted and set down where it belongs.
   */
  type Foot = { at: THREE.Vector3; yaw: number; from: THREE.Vector3; fromYaw: number; to: THREE.Vector3; toYaw: number; since: number }
  let feet: Foot[] | undefined, height = 0
  const STEP = 0.28, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
  /** Where a foot belongs for a body turned to `yaw`: under its hip, one a little ahead of the other. */
  const home = (i: number, yaw: number, into: THREE.Vector3) => {
    const x = legs[i].hip.position.x * 1.12, z = (i ? 1 : -1) * 0.035 * (seed % 2 ? 1 : -1)
    return into.set(group.position.x + x * Math.cos(yaw) + z * Math.sin(yaw), group.position.y + foot, group.position.z - x * Math.sin(yaw) + z * Math.cos(yaw))
  }
  const stand = (seconds: number) => {
    const yaw = group.rotation.y
    if (feet && feet[0].at.distanceTo(group.position) > 1) feet = undefined
    if (!feet) {
      // Coming to a stop, the feet are where the last step left them.
      const here = walked > 0.5 && seconds > 0
      feet = legs.map(({ ankle }, i) => {
        const at = here ? ankle.getWorldPosition(new THREE.Vector3()).setY(group.position.y + foot) : home(i, yaw, new THREE.Vector3())
        return { at, yaw, from: at.clone(), fromYaw: yaw, to: at.clone(), toYaw: yaw, since: 9 }
      })
    }
    // Set down ahead of the turn, so that the body arrives over it.
    const ahead = yaw + clamp(spin * STEP * 1.1, -0.7, 0.7)
    if (feet.every((f) => f.since >= STEP)) {
      const off = feet.map((f, i) => Math.abs(wrap(ahead - f.toYaw)) * 0.2 + home(i, ahead, goal).distanceTo(f.to)), worse = off[0] > off[1] ? 0 : 1
      if (off[worse] > 0.075) {
        const f = feet[worse]
        f.from.copy(f.at); f.fromYaw = f.yaw; f.toYaw = ahead; f.since = 0
        home(worse, ahead, f.to)
      }
    }
    for (const f of feet) {
      if (f.since >= STEP) continue
      f.since += seconds
      const k = smoothstep(f.since, 0, STEP)
      f.at.lerpVectors(f.from, f.to, k)
      f.at.y += Math.sin(Math.min(1, f.since / STEP) * Math.PI) ** 2 * 0.035
      f.yaw = f.fromYaw + wrap(f.toYaw - f.fromYaw) * k
    }
    return feet
  }
  const turned = new THREE.Quaternion(), flat = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1)
  /** Bends a leg so that its ankle is at a planted foot, with the sole flat and turned as the foot is. */
  const plant = ({ hip, knee, ankle }: Skeleton['legs'][number], f: Foot, share: number) => {
    const to = hips.worldToLocal(goal.copy(f.at)).sub(hip.position), yaw = wrap(f.yaw - group.rotation.y - hips.rotation.y)
    to.applyAxisAngle(Y, -yaw)
    const d = Math.min(thigh + shin - 0.002, to.length())
    const bent = Math.PI - Math.acos(clamp((thigh * thigh + shin * shin - d * d) / (2 * thigh * shin), -1, 1))
    const up = Math.acos(clamp((thigh * thigh + d * d - shin * shin) / (2 * thigh * d), -1, 1))
    turned.setFromAxisAngle(Y, yaw)
    flat.copy(turned)
    turned.multiply(swivel.setFromAxisAngle(Z, Math.atan2(to.x, -to.y))).multiply(swivel.setFromAxisAngle(X, -Math.atan2(to.z, Math.hypot(to.x, to.y)) - up))
    hip.quaternion.slerp(turned, share)
    knee.rotation.x = lerp(knee.rotation.x, bent, share)
    ankle.quaternion.slerp(swivel.copy(hip.quaternion).multiply(knee.quaternion).invert().multiply(turned.setFromAxisAngle(Z, -hips.rotation.z)).multiply(flat), share)
  }

  const apply = (ease: number, seconds: number) => {
    // Nobody leans over keys they are not using.
    const p = poses[pose === 'type' && worked < 0.5 ? 'sit' : pose], seated = seats.has(pose), cycle = (steps / (CYCLE * (way.tempo ?? 1))) % 1, step = -Math.cos(cycle * Math.PI * 2) * walked
    const loose = (1 - walked) * (1 - sat), breath = Math.sin(time * 1.55), calm = mood === 'worried' ? 1.5 : 1
    // On two feet the weight goes from one leg to the other: the hips move over it and tip, the shoulders tip back.
    const over = weight * loose
    const heavy = mood === 'worried' ? 0.05 : mood === 'angry' ? -0.03 : 0
    set(torso, p.torso, ease, breath * 0.012 * calm + heavy + squat * 2.1 + posture * lerp(0.35, 1, sat) - startled * 0.09 + drift(0.5, 1) * 0.012 * (1 - walked), lean + step * 0.06 * (way.sway ?? 1) + drift(0.31, 2) * 0.03 * (1 - walked), -over * 0.085 - Math.sin(cycle * Math.PI * 2) * 0.018 * ((way.sway ?? 1) - 0.6) * walked + drift(0.27, 3) * 0.012 * sat)
    set(head, p.head, ease, nod + face.chin() - breath * 0.006 - heavy * 0.6 - squat * 1.3 - posture * lerp(0.35, 0.75, sat) - startled * 0.06, yaw - step * 0.04, tilt + over * 0.02)
    arms.forEach(({ arm, elbow, roll, wrist }, i) => {
      const s = i ? 1 : -1, swing = (i ? 1 : -1) * step
      const wave = telling * loose * smoothstep(drift(1.6, i * 3), 0.05, 0.7) * (i ? 1 : 0.5) * (pose === 'stand' ? 1 : 0)
      set(wrist, [0, -s * p.palm, 0], ease, 0, wave * s * 0.5)
      set(arm, p.arm[i], ease, swing * 0.3 + drift(0.6, i) * 0.014 - wave * 0.32 - over * s * 0.02, 0, s * (breath * 0.008 + 0.012 + size.splay))
      twist(roll, wrist)
      if (!handy.has(pose) && !(seated && (keys || pose === 'sit'))) curl(i, 'rest', ease)
      set(elbow, p.elbow[i], ease, Math.min(0, swing * 0.16) - wave * 0.95 + drift(0.5, 4 + i) * 0.02 * loose)
    })
    const across = over * 0.045 + Math.sin(cycle * Math.PI * 2) * 0.012 * (way.sway ?? 1) * walked
    const leg = thigh + shin, tall: number[] = []
    // Walking, the hips rise and fall in one smooth wave: highest over the standing leg, lowest with both feet down.
    const carried = foot + leg * (0.978 - 0.004 * ((way.heavy ?? 1) - 1) + 0.012 * Math.cos(4 * Math.PI * (cycle - 0.29)))
    legs.forEach(({ hip, knee, ankle }, i) => {
      const s = i ? 1 : -1
      const idle = Math.max(0, -s * over) * 0.13
      set(hip, seated ? [slope - Math.PI / 2, s * 0.05, 0] : p.hip[i], ease, -idle, 0, -across / leg - over * 0.065)
      set(knee, seated ? [Math.PI / 2 - slope, 0, 0] : p.knee[i], ease, idle * 2)
      let tip = 0
      tall.push(thigh * Math.cos(hip.rotation.x) + shin * Math.cos(hip.rotation.x + knee.rotation.x))
      if (walked > 0) {
        // Where the foot is, from the ground up: still on it while it stands, then through the air to the next place.
        const own = (cycle + (i ? 0.5 : 0)) % 1, far = REACH * leg, front = far * STANCE * 0.44, pitch = sole(own)
        const q = (own - STANCE) / (1 - STANCE), rear = front - far * STANCE, run = far * (1 - STANCE)
        // In the air it leaves and lands at the speed of the ground, so that there is no jerk at either end.
        const z = q < 0 ? front - far * own : (2 * q ** 3 - 3 * q * q + 1) * rear + (q ** 3 - 2 * q * q + q) * -run + (3 * q * q - 2 * q ** 3) * front + (q ** 3 - q * q) * -run
        const ball = foot * 1.75, heel = foot * 0.5
        // The ankle goes round whichever part of the sole is down: the ball as the heel lifts, the heel as it lands.
        const pivot = pitch < 0 ? ball : -heel, sin = Math.sin(-pitch), cos = Math.cos(pitch)
        const y = foot * cos + pivot * sin + (q > 0 ? 0.035 * Math.sin(q * Math.PI) ** (q > 0.5 ? 1.4 : 2) : 0)
        const dz = z + pivot * (1 - cos) + foot * sin - hip.position.x * Math.sin(step * 0.07), dy = carried - y
        const d = Math.min(leg - 0.002, Math.hypot(dz, dy))
        const bent = Math.PI - Math.acos(clamp((thigh * thigh + shin * shin - d * d) / (2 * thigh * shin), -1, 1))
        const up = Math.acos(clamp((thigh * thigh + d * d - shin * shin) / (2 * thigh * d), -1, 1))
        hip.rotation.x = lerp(hip.rotation.x, -Math.atan2(dz, dy) - up, walked)
        knee.rotation.x = lerp(knee.rotation.x, bent, walked)
        tip = lerp(tip, pitch, walked)
      }
      // The sole is held to the ground however the leg stands.
      ankle.rotation.set(seated ? 0 : -(hip.rotation.x + knee.rotation.x) - tip, 0, -hip.rotation.z - over * 0.065)
      // The hips turn with each step, the legs keep going straight ahead, so that a planted foot does not twist.
      if (walked > 0) hip.quaternion.premultiply(swivel.setFromAxisAngle(Y, step * 0.07))
    })
    hips.rotation.set(0, -step * 0.07, over * 0.065)
    // Standing, the hips drop by however much the straighter leg is bent, which keeps that foot on the floor.
    if (pose !== 'lift') squat = 0
    let standing = lerp(foot + Math.max(...tall), carried, walked)
    if (pose !== 'walk' && !seated && sat < 0.05) {
      const planted = stand(seconds)
      // As high as both legs allow without either letting go of the ground, and never quite straight.
      const reachable = planted.map((f, i) => {
        const wide = group.worldToLocal(goal.copy(f.at)).sub(legs[i].hip.position)
        return foot + Math.sqrt(Math.max(0.1, (leg * 0.996) ** 2 - (wide.x - across) ** 2 - wide.z ** 2))
      })
      standing = lerp(Math.min(...reachable), carried, walked) - squat
      height += (standing - height) * (seconds && height ? 1 - Math.exp(-seconds * 12) : 1)
      height = Math.min(height, ...reachable)
      hips.position.set(across, height, 0)
      hips.updateWorldMatrix(true, false)
      legs.forEach((l, i) => plant(l, planted[i], 1))
      standing = height
    } else { feet = undefined; height = 0 }
    sat += ((seated ? 1 : 0) - sat) * (seconds ? 1 - Math.exp(-seconds * 6) : 1)
    if (Math.abs(sat - (seated ? 1 : 0)) < 0.002) sat = seated ? 1 : 0
    hips.position.set(across, lerp(standing, seatY, sat), 0)
    if (handy.has(pose) || (seated && (keys || pose === 'sit'))) reach(ease)
    else handsSet = false
  }
  /** Only what is being used is in the hands. */
  const show = () => { for (const [name, thing] of Object.entries(props)) thing.visible = !!shown[pose]?.includes(name as keyof Props) }
  show()
  apply(1, 0)

  const towards = (point: THREE.Vector3) => {
    const local = group.worldToLocal(eye.copy(point))
    const high = hips.position.y + torso.position.y + head.position.y + size.eyes
    return { angle: Math.atan2(local.x, local.z), up: clamp(-Math.atan2(local.y - high, Math.hypot(local.x, local.z)), -0.35, 0.5) }
  }

  const CLOSE = 1.7
  /** Chooses what the eyes are on, by what is being done. Nothing is looked at for long. */
  const attend = (listening: boolean, busy: boolean) => {
    const seated = seats.has(pose), who = listening ? spoken : target
    const doing = pose === 'walk' ? 'walk' : listening ? 'talk' : target && sudden ? 'noise' : pose === 'type' || busy || jobs.has(pose) ? (time < breakEnds ? 'break' : 'work') : target ? 'near' : 'idle'
    const changed = doing !== before
    if (changed) {
      before = doing
      focusEnds = 0
    }
    // Somebody who comes right up to a person at work is looked up at once, and then work goes on.
    if (doing === 'work' && target && time - noticed > 14 && group.position.distanceTo(other.copy(target).setY(group.position.y)) < CLOSE) {
      noticed = time + between(0.4, 0.9)
      breakEnds = noticed + between(1.8, 2.8)
    }
    // At the end of a sentence the eyes often leave for a moment, to find the next one.
    const resting = face.pausing()
    if (resting && !paused && doing === 'talk' && focus === 'you' && any() < 0.6) focusEnds = 0
    paused = resting
    if (time > focusEnds) {
      const was = focus, choose = (to: Focus, from: number, until: number, follow: number, x = 0, y = 0) => { focus = to; movedAt = time; focusEnds = time + between(from, until); share = follow; offset.set(x, y, 0) }
      if (doing === 'walk') choose(any() < 0.8 || was === 'around' ? 'ahead' : 'around', 1.2, 3.4, 0.7, between(-0.5, 0.5), 0)
      else if (doing === 'talk') {
        // Somebody busy answers half turned, and keeps an eye on the screen.
        const hurried = mood === 'busy' && keys && seated
        // More looking away while finding words than while listening.
        if (hurried && was === 'you' && !changed) choose('screen', 0.7, 1.8, 0.8, between(-0.1, 0.1), between(-0.1, 0.1))
        else if (changed || was !== 'you') choose('you', telling > 0.5 ? 1.1 : 2, telling > 0.5 ? 2.8 : 4.4, 1)
        else choose('aside', 0.6, telling > 0.5 ? 1.5 : 1.1, 0.35, between(0.25, 0.55) * (any() < 0.5 ? -1 : 1), between(-0.4, 0.12))
      } else if (doing === 'noise' || doing === 'break') choose('you', 1.2, 2.4, 0.9)
      else if (doing === 'work' && jobs.has(pose)) {
        if (pose === 'drive' || pose === 'lift' || was !== 'hands' || any() < 0.45) choose('hands', 1.8, 4.5, pose === 'drive' ? 0.4 : 0.85, pose === 'drive' ? between(-2, 2) : between(-0.04, 0.04))
        else choose('around', 0.9, 2, 0.7, between(-0.7, 0.7), between(-0.1, 0.15))
      } else if (doing === 'work') {
        const next = any()
        const hurried = mood === 'busy' || mood === 'angry', slow = 1 / manner[mood].pace
        if (was === 'screen' && next < (way.two ? 0.7 : hurried ? 0.3 : 0.35)) choose('keys', 0.35, way.two ? 2 : 0.9, 0.5, between(-0.08, 0.08), 0)
        else if (was === 'screen' && next < (hurried ? 0.75 : 0.5)) choose('paper', 0.6 * slow, 1.5 * slow, 0.9)
        // Somebody with time looks up from it now and then, but not at whoever stands there.
        else if (was === 'screen' && !hurried && next < 0.68) choose('around', 1, 2.4, 0.7, between(0.5, 1.1) * (who ? (group.worldToLocal(other.copy(who)).x > 0 ? -1 : 1) : any() < 0.5 ? -1 : 1), between(-0.1, 0.2))
        // Along the lines of the screen, a bit at a time.
        else choose('screen', 0.8 * slow, 2.6 * slow, 0.8, between(-0.1, 0.1), between(-0.1, 0.1))
      } else if (doing === 'near' && (changed || (was !== 'you' && any() < 0.4))) choose('you', 1.2, 2.8, 0.85)
      else choose('around', 1.4, 4.5, 0.7, between(-1.3, 1.3), between(-0.35, 0.2))
    }
    const high = hips.position.y + torso.position.y + head.position.y + size.eyes
    const desk = keys ? group.worldToLocal(other.set((keys[0][0] + keys[1][0]) / 2, (keys[0][1] + keys[1][1]) / 2, (keys[0][2] + keys[1][2]) / 2)) : other.set(0, 0.76, 0.42)
    if ((focus === 'you' || focus === 'aside') && who) {
      group.worldToLocal(at.copy(who))
      // Beside them, as far as a glance goes at that distance.
      const far = Math.hypot(at.x, at.z)
      if (focus === 'aside') at.set(at.x + (at.z / (far || 1)) * offset.x * far, at.y + offset.y * far, at.z - (at.x / (far || 1)) * offset.x * far)
    } else if (focus === 'hands') at.set(task.x + offset.x, task.y, task.z)
    else if (focus === 'keys') at.set(desk.x + offset.x, desk.y, desk.z)
    else if (focus === 'paper') at.set(desk.x - 0.48, desk.y, desk.z + 0.12)
    else if (focus === 'screen') at.set(desk.x + offset.x, desk.y + 0.34 + offset.y, desk.z + 0.4)
    else if (focus === 'ahead') at.set(offset.x, high - 0.55, 4)
    else at.set(Math.sin(offset.x) * 2.5, high + offset.y - (seated ? 0.05 : 0), Math.cos(offset.x) * 2.5)
    group.localToWorld(at)
  }

  /** Whoever stands too far round to look at makes a sitter turn the chair: hands off the desk first, back on it last. */
  const swing = (listening: boolean, seconds: number) => {
    if (chair) {
      const to = listening ? towards(other.copy(spoken!)).angle + swung : 0, round = Math.atan2(Math.sin(to), Math.cos(to))
      const want = Math.abs(round) > (Math.abs(swung) > 0.2 ? 1.6 : NECK + WAIST + 0.35) ? round - Math.sign(round) * clamp(Math.abs(round) - 1.7, 0, 0.55) : 0
      const off = Math.abs(want) > 0.01 || Math.abs(swung) > 0.04
      if (worked < 0.15 || !off) away = clamp(away + (off ? seconds : -seconds) * 1.8, 0, 1)
      // The hands go down once the chair is clear of the desk, and come up again before it turns back.
      lowered = clamp(lowered + (want && Math.abs(swung) > 1.6 ? seconds : -seconds) * 2, 0, 1)
      const step = want ? away > 0.9 || Math.abs(swung) > 0.04 : lowered < 0.01 && time > liftedAt + 0.3
      if (lowered > 0) liftedAt = time
      const turned = step ? clamp((want - swung) * (1 - Math.exp(-seconds * 3)), -seconds * 1.6, seconds * 1.6) : 0
      swung += turned
      group.rotation.y += turned
      chair.rotation.y += turned
      faced += turned
      // The chair rolls back a little as it turns, which gives the elbows room beside the desk.
      const back = 0.09 * smoothstep(Math.abs(swung), 0, 0.5) - rolled, way = group.rotation.y - swung
      rolled += back
      for (const it of [group, chair]) { it.position.x -= Math.sin(way) * back; it.position.z -= Math.cos(way) * back }
    }
    const spun = wrap(group.rotation.y - faced)
    faced = group.rotation.y
    if (seconds > 0) spin += (spun / seconds - spin) * (1 - Math.exp(-seconds * 14))
  }

  return {
    walkSpeed: (REACH * (thigh + shin)) / (CYCLE * (way.tempo ?? 1)),
    face: (into) => head.localToWorld(into.set(0, size.eyes, 0)),
    setPose: (next) => { if (next !== pose) { pose = next; show() } },
    typeOn: (at, beside) => { keys = at; mouse = beside; handsSet = false; apply(1, 0) },
    pace: (times) => { brisk = times },
    setMood: (next) => {
      // Bad news shows in the whole body first: they straighten, then it settles.
      if (next !== mood && next !== 'calm') startled = Math.max(startled, next === 'busy' ? 0.3 : 0.8)
      mood = next
      face.setMood(next)
    },
    say(text) {
      // Talking keeps the face they have, unless what they say is bad news.
      const felt = moodOf(text)
      if (felt === 'worried' || felt === 'angry') this.setMood(felt)
      face.say(text)
    },
    lookAt: (point, now) => {
      if (point && now && !sudden) startled = Math.max(startled, 0.35)
      target = point
      sudden = !!point && !!now
    },
    address: (point) => {
      if (point && !spoken) stopAt = worked > 0.5 ? time + between(0.45, 0.8) : time
      // Left to themselves again, they calm down and after a moment go back to work.
      if (spoken && !point) { mood = 'calm'; face.setMood('calm'); resumeAt = time + between(0.9, 1.5) }
      spoken = point
    },
    update(seconds) {
      time += seconds
      const going = pose === 'walk'
      steps += seconds * brisk * (going ? 1 : 0)
      walked += ((going ? 1 : 0) - walked) * (1 - Math.exp(-seconds * 7))
      if (walked < 0.002) walked = 0
      const listening = spoken && time > stopAt, onBreak = time < breakEnds
      const busy = spoken ? !listening && worked > 0.3 : pose === 'type' && !onBreak && time > resumeAt
      worked += ((busy ? 1 : 0) - worked) * (1 - Math.exp(-seconds * 5))
      strokes(seconds, busy && worked > 0.6)
      holding += ((handy.has(pose) ? 1 : 0) - holding) * (1 - Math.exp(-seconds * 6))
      // Talked to, they hold what they have and go on with it afterwards. A lift is finished first.
      if (jobs.has(pose) && (!listening || (pose === 'lift' && squat > 0.01)) && !onBreak) jobTime += seconds
      // Nobody leans in once they have turned from the desk.
      posture += ((manner[mood].lean - (way.upright ?? 0) * 1.4) * (away > 0.1 ? 0.2 : 1) - posture) * (1 - Math.exp(-seconds * 2))
      startled *= Math.exp(-seconds * 1.8)
      telling += ((face.speaking() ? 1 : 0) - telling) * (1 - Math.exp(-seconds * 4))
      // Every half minute or so somebody standing eases a little; the weight goes to the other leg every few minutes.
      if (time > stirAt) { stirAt = time + between(25, 60) / manner[mood].pace; rested = between(0.5, 1) }
      if (time > shiftAt) { shiftAt = time + between(180, 300) / manner[mood].pace; side = -side }
      weight += (side * rested - weight) * (1 - Math.exp(-seconds * 1.6))
      attend(!!listening, busy)
      const { angle, up } = towards(at)
      // Only what is in front is looked at; nobody's head goes round.
      const reachable = Math.abs(angle) < (listening ? 1.9 : 1.4)
      let turn = reachable ? angle * share : 0, tip = up * share, round = 0
      if (listening) {
        // Head and shoulders turn to whoever is talking, and stay so while the eyes wander.
        const to = towards(other.copy(spoken!)).angle, halfTurned = mood === 'busy' && sat > 0.5
        // Eyes first, then the head, and the shoulders only for what the neck does not reach.
        const waist = seats.has(pose) ? WAIST : 0.35
        round = Math.sign(to) * Math.min(waist, Math.max(0, Math.abs(to) - (halfTurned ? 1.2 : 0.4)) * 0.5) * (worked < 0.15 ? 1 : 0)
        turn = (focus === 'you' ? to * (halfTurned ? 0.72 : 0.88) : focus === 'aside' ? to + (angle - to) * share : angle * share) - round
      }
      turn = clamp(turn, -NECK, NECK)
      swing(!!listening, seconds)
      eyesOn.copy(at)
      // Heads nod along with what they say, and tip a little to one side to listen.
      tip += telling * (face.voice() * 0.05 + drift(2.1, 6) * 0.035)
      // The eyes are there at once; the head follows a moment later, and the shoulders after that.
      const since = time - movedAt, ease = 1 - Math.exp(-seconds * 4.5 * smoothstep(since, 0.08, 0.35)), slow = 1 - Math.exp(-seconds * 3 * smoothstep(since, 0.3, 0.8))
      lean += (round - lean) * slow
      yaw += (turn + drift(0.7, 7) * 0.02 - yaw) * ease
      nod += (tip + drift(0.6, 8) * 0.012 - nod) * ease
      tilt += ((spoken ? 0.05 * (seed % 2 ? 1 : -1) : 0) + telling * drift(1.1, 9) * 0.05 - tilt) * slow
      apply(1 - Math.exp(-seconds * 7), seconds)
      if (spoken && line.at !== heard && performance.now() - line.at < 1500) { heard = line.at; this.say(line.text) }
      face.update(seconds, reachable ? eyesOn : undefined)
    },
    sitIn: (it) => { chair = it },
    typist: () => {
      if (keys && placed.distanceTo(group.position) > 0.3) apply(1, 0)
      group.updateMatrixWorld(true)
      const touched = ({ wrist }: Skeleton['arms'][number], i: number) => wrist.localToWorld(touching(held[i].touch, i ? 1 : -1, palm, new THREE.Vector3()))
      const miss = Math.max(...arms.map((a, i) => (handy.has(pose) && !free(i) ? group.worldToLocal(touched(a, i)).distanceTo(held[i].at) : 0)))
      return { eyes: focus, miss, pose, tips: arms.flatMap((a, i) => (i || (toMouse < 0.02 && time > mouseEnds + 1.2) ? [touched(a, i).toArray()] : [])) }
    },
  }
}
