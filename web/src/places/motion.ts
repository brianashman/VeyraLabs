/**
 * How people move: poses, walking, typing, turning to somebody, and the small movements nobody is without. A skeleton
 * at rest stands with its arms down, facing +z, every joint unturned.
 */
import * as THREE from 'three'
import { moodOf, type Face, type Mood } from './face'

const { clamp, lerp, smoothstep } = THREE.MathUtils
type V = [number, number, number]
export type Pose = 'stand' | 'sit' | 'type' | 'lean' | 'phone' | 'armsCrossed' | 'walk'

export type Skeleton = {
  group: THREE.Object3D
  hips: THREE.Object3D; torso: THREE.Object3D; head: THREE.Object3D
  /** The one at -x comes first in every pair. */
  arms: { arm: THREE.Object3D; elbow: THREE.Object3D; wrist: THREE.Object3D }[]
  legs: { hip: THREE.Object3D; knee: THREE.Object3D; ankle: THREE.Object3D }[]
}
/** Lengths in metres. `palm` is from the wrist to the fingertips; `eyes` from the head's joint up to the eyes. */
export type Size = { upper: number; fore: number; palm: number; thigh: number; shin: number; foot: number; thick: number; eyes: number; seat: number }

/** `palm` is how far the hands are turned from facing the body to facing back. */
type Stance = { palm: number; torso: V; head: V; arm: [V, V]; elbow: [V, V]; hip: [V, V]; knee: [V, V] }
const still: Stance = { palm: 0.35, torso: [0, 0, 0], head: [0, 0, 0], arm: [[0.03, 0, -0.06], [0.03, 0, 0.06]], elbow: [[-0.16, 0, 0], [-0.16, 0, 0]], hip: [[0, 0, -0.03], [0, 0, 0.03]], knee: [[0, 0, 0], [0, 0, 0]] }
const poses: Record<Pose, Stance> = {
  stand: still,
  sit: { ...still, palm: 1.5, torso: [0.03, 0, 0] },
  type: { ...still, palm: 1.5, torso: [0.1, 0, 0], head: [0.1, 0, 0] },
  lean: { ...still, torso: [0.14, 0.06, 0.02], head: [-0.08, -0.05, 0], arm: [[-0.28, 0, -0.1], [-0.36, 0, 0.12]], elbow: [[-0.46, 0, 0], [-0.7, 0, 0]], hip: [[-0.1, 0, -0.04], [0.1, 0, 0.03]], knee: [[0.12, 0, 0], [0.02, 0, 0]] },
  phone: { ...still, torso: [0.04, 0, 0], head: [0.3, 0, 0], arm: [[-0.06, 0, -0.08], [-0.42, 0, 0.06]], elbow: [[-0.3, 0, 0], [-1.6, 0, -0.35]] },
  armsCrossed: { ...still, palm: 0.6, torso: [-0.03, 0, 0], arm: [[-0.42, 0, -0.1], [-0.52, 0, 0.1]], elbow: [[-1.5, 0, 1.15], [-1.36, 0, -1.15]] },
  walk: { ...still, torso: [0.05, 0, 0], head: [-0.03, 0, 0], elbow: [[-0.34, 0, 0], [-0.34, 0, 0]] },
}

/** The last line anybody said on screen: whoever is being talked to is the one saying it. */
let line = { text: '', at: 0 }
export const spoke = (text: string) => { line = { text, at: performance.now() } }

export type Mover = {
  walkSpeed: number
  /** Where their face is now, in the world. */
  face: (into: THREE.Vector3) => THREE.Vector3
  /** How briskly they walk: 1 is a stroll. */
  pace: (times: number) => void
  setPose: (pose: Pose) => void
  /** Where the hands go while typing, left then right, in the world. */
  typeOn: (hands: [V, V]) => void
  /** Turns the head towards a point in the scene, or lets it rest. */
  lookAt: (point?: THREE.Vector3) => void
  /** Turns head and shoulders to whoever is talking to them, until told otherwise. */
  address: (point: THREE.Vector3 | undefined) => void
  update: (seconds: number) => void
  setMood: (mood: Mood) => void
  /** Moves their mouth for a line, and takes the mood it sounds like. */
  say: (text: string) => void
  /** What they are doing, and where their fingertips are, for the placement check. */
  typist: () => { pose: Pose; tips: number[][] }
}

const STRIDE = 0.4, RATE = 5
/** How far ahead a foot is, 1 to -1: back at a steady speed while it stands, so it does not slide, and quickly forward again. */
const gait = (turn: number) => (turn < Math.PI ? 1 - (2 * turn) / Math.PI : -Math.cos(turn - Math.PI))

export function move(on: Skeleton, size: Size, face: Face, seed: number, start: Pose, onPose?: (pose: Pose) => void): Mover {
  const { group, hips, torso, head, arms, legs } = on
  const { upper, fore, palm, thigh, shin, foot } = size
  // Seated, the thighs rest on the seat and slope to where the feet reach the floor.
  const seatY = size.seat + size.thick * 0.8
  const slope = Math.asin(clamp((seatY - shin - foot) / thigh, -0.5, 0.8))

  /** A slow wander between -1 and 1 that never quite repeats, different for everybody. */
  const drift = (rate: number, k: number) => Math.sin(time * rate + seed * 1.7 + k * 2.3) * 0.6 + Math.sin(time * rate * 0.43 + seed + k * 5.1) * 0.4
  let pose = start, time = seed * 3.1, yaw = 0, nod = 0, tilt = 0
  let target: THREE.Vector3 | undefined, spoken: THREE.Vector3 | undefined
  let brisk = 1, heard = 0, lean = 0, keys: [V, V] | undefined
  /** How much each of these is going on, 0 to 1, so that one runs into the next. */
  let walked = start === 'walk' ? 1 : 0, sat = start === 'sit' || start === 'type' ? 1 : 0, worked = start === 'type' ? 1 : 0
  let steps = seed, side = seed % 2 ? 1 : -1, weight = 0, shiftAt = 3 + (seed % 5), startled = 0, telling = 0
  let glance = 0, glanceAt = 2 + (seed % 3), glanceTo = 0, glanceUp = 0
  let mood: Mood = 'calm'

  const now = new Map<THREE.Object3D, THREE.Vector3>(), eye = new THREE.Vector3(), goal = new THREE.Vector3()
  const set = (joint: THREE.Object3D, to: V, ease: number, x = 0, y = 0, z = 0) => {
    let v = now.get(joint)
    if (!v) now.set(joint, (v = new THREE.Vector3(...to)))
    v.lerp(eye.set(...to), ease)
    joint.rotation.set(v.x + x, v.y + y, v.z + z)
  }

  const reachTo = new THREE.Vector3(), aside = new THREE.Vector3(), swivel = new THREE.Quaternion(), end = new THREE.Vector3()
  const hands = [new THREE.Vector3(), new THREE.Vector3()]
  let handsSet = false
  /**
   * Seated, the hands are on something: the keys, the desk beside them while listening, or the thighs. Each arm is two
   * bones to a point: the elbow opens to the distance, then the shoulder turns the whole arm onto it.
   */
  const reach = (ease: number) => {
    const lower = fore + palm * 0.92
    group.updateMatrixWorld(true)
    // Typing comes in runs, with a rest between them.
    const run = smoothstep(Math.sin(time * 0.8 + seed) + 0.5 * Math.sin(time * 0.37), -0.5, -0.1)
    arms.forEach(({ arm, elbow }, i) => {
      const s = i ? 1 : -1
      if (keys) {
        reachTo.set(...keys[i])
        reachTo.add(aside.set(s * lerp(0.05, 0, worked) + Math.sin(time * (2.3 + i * 0.7)) * 0.022 * worked * run, lerp(0.006, 0, worked), 0).applyQuaternion(group.quaternion))
        // Fingers lift and fall a little, never below the keys.
        reachTo.y += Math.max(0, Math.sin(time * (12 + i) + i * 2)) * 0.016 * worked * run
      } else legs[i].hip.localToWorld(reachTo.set(-s * size.thick * 0.25, -thigh * 0.82, size.thick * 1.15))
      // Speaking, one hand lifts off now and then to go with the words.
      const lift = telling * smoothstep(drift(1.7, i * 3), 0.1, 0.7) * (i ? 1 : 0.6)
      reachTo.y += lift * 0.11
      group.worldToLocal(reachTo)
      if (!handsSet) hands[i].copy(reachTo)
      hands[i].lerp(reachTo, Math.min(1, ease * (worked > 0.9 ? 2.5 : 1)))
      group.localToWorld(goal.copy(hands[i]))
      torso.worldToLocal(goal).sub(arm.position)
      const far = clamp(goal.length(), Math.abs(upper - lower) + 0.001, upper + lower - 0.001)
      const bend = Math.PI - Math.acos(clamp((upper * upper + lower * lower - far * far) / (2 * upper * lower), -1, 1))
      end.set(0, -upper - lower * Math.cos(bend), lower * Math.sin(bend)).normalize()
      arm.quaternion.setFromUnitVectors(end, goal.normalize())
      // Elbows stand out a little from the sides.
      arm.quaternion.premultiply(swivel.setFromAxisAngle(goal, s * 0.32))
      elbow.rotation.set(-bend, 0, 0)
    })
    handsSet = true
  }

  const apply = (ease: number, seconds: number) => {
    const p = poses[pose], seated = pose === 'sit' || pose === 'type', phase = steps * RATE, step = -Math.cos(phase) * walked
    const free = (1 - walked) * (1 - sat), breath = Math.sin(time * 1.55), calm = mood === 'worried' ? 1.5 : 1
    // On two feet the weight goes from one leg to the other: the hips move over it and tip, the shoulders tip back.
    const over = weight * free
    const heavy = mood === 'worried' ? 0.05 : mood === 'angry' ? -0.03 : 0
    set(torso, p.torso, ease, breath * 0.012 * calm + heavy - startled * 0.09 + drift(0.5, 1) * 0.012 * (1 - walked), lean + step * 0.09 + drift(0.31, 2) * 0.03 * (1 - walked), -over * 0.055 + drift(0.27, 3) * 0.012 * sat)
    set(head, p.head, ease, nod + face.chin() - breath * 0.006 - heavy * 0.6 - startled * 0.06, yaw - step * 0.07, tilt + over * 0.02)
    arms.forEach(({ arm, elbow, wrist }, i) => {
      const s = i ? 1 : -1, swing = (i ? 1 : -1) * step
      const wave = telling * free * smoothstep(drift(1.6, i * 3), 0.05, 0.7) * (i ? 1 : 0.5) * (pose === 'stand' ? 1 : 0)
      set(wrist, [0, -s * p.palm, 0], ease, 0, wave * s * 0.5)
      set(arm, p.arm[i], ease, swing * 0.38 + drift(0.6, i) * 0.014 - wave * 0.32 - over * s * 0.02, 0, s * (breath * 0.008 + 0.012))
      set(elbow, p.elbow[i], ease, Math.min(0, swing * 0.22) - wave * 0.95 + drift(0.5, 4 + i) * 0.02 * free)
    })
    const across = over * 0.028
    legs.forEach(({ hip, knee, ankle }, i) => {
      const s = i ? 1 : -1, turn = (phase + i * Math.PI) % (Math.PI * 2), ahead = gait(turn) * walked
      const lift = Math.max(0, -Math.sin(turn)) * walked
      const idle = Math.max(0, -s * over) * 0.13
      set(hip, seated ? [slope - Math.PI / 2, s * 0.05, 0] : p.hip[i], ease, -ahead * STRIDE - idle, 0, -across / (thigh + shin) - over * 0.045)
      set(knee, seated ? [Math.PI / 2 - slope, 0, 0] : p.knee[i], ease, lift * 0.75 + idle * 2)
      // The sole keeps flat, but for the toe that hangs as a foot swings through and lifts before it lands.
      ankle.rotation.set(seated ? 0 : -(hip.rotation.x + knee.rotation.x) + lift * 0.3 - Math.max(0, ahead) * 0.12, 0, -hip.rotation.z - over * 0.045)
    })
    hips.rotation.set(0, -step * 0.08, over * 0.045)
    // The hips drop by however much the straighter leg is bent, which keeps that foot on the floor.
    const tall = (l: Skeleton['legs'][number]) => thigh * Math.cos(l.hip.rotation.x) + shin * Math.cos(l.hip.rotation.x + l.knee.rotation.x)
    const standing = foot + Math.max(tall(legs[0]), tall(legs[1]))
    sat += ((seated ? 1 : 0) - sat) * (seconds ? 1 - Math.exp(-seconds * 6) : 1)
    if (Math.abs(sat - (seated ? 1 : 0)) < 0.002) sat = seated ? 1 : 0
    hips.position.set(across, lerp(standing, seatY, sat), 0)
    if (seated && (keys || pose === 'sit')) reach(ease)
    else handsSet = false
  }
  apply(1, 0)

  const towards = (point: THREE.Vector3) => {
    const local = group.worldToLocal(eye.copy(point))
    const high = hips.position.y + torso.position.y + head.position.y + size.eyes
    return { angle: Math.atan2(local.x, local.z), up: clamp(-Math.atan2(local.y - high, Math.hypot(local.x, local.z)), -0.3, 0.3) }
  }

  return {
    walkSpeed: (2 * (thigh + shin) * Math.sin(STRIDE)) / (Math.PI / RATE),
    face: (into) => head.localToWorld(into.set(0, size.eyes, 0)),
    setPose: (next) => { if (next !== pose) { pose = next; onPose?.(next) } },
    typeOn: (at) => { keys = at; handsSet = false; apply(1, 0) },
    pace: (times) => { brisk = times },
    setMood: (next) => {
      // Bad news shows in the whole body first: they straighten, then it settles.
      if (next !== mood && next !== 'calm') startled = Math.max(startled, next === 'busy' ? 0.3 : 0.8)
      mood = next
      face.setMood(next)
    },
    say(text) { this.setMood(moodOf(text)); face.say(text) },
    lookAt: (point) => {
      // Something new to look at, such as a noise: a small start.
      if (point && !target && !spoken) startled = Math.max(startled, 0.35)
      target = point
    },
    address: (point) => {
      // Left to themselves again, they calm down.
      if (spoken && !point) { mood = 'calm'; face.setMood('calm') }
      spoken = point
    },
    update(seconds) {
      time += seconds
      const going = pose === 'walk'
      steps += seconds * brisk * (going ? 1 : walked)
      walked += ((going ? 1 : 0) - walked) * (1 - Math.exp(-seconds * 7))
      if (walked < 0.002) walked = 0
      worked += ((pose === 'type' ? 1 : 0) - worked) * (1 - Math.exp(-seconds * 5))
      startled *= Math.exp(-seconds * 1.8)
      telling += ((face.speaking() ? 1 : 0) - telling) * (1 - Math.exp(-seconds * 4))
      if (time > shiftAt) { shiftAt = time + 6 + (Math.sin(time * 3.3) + 1) * 5; side = -side }
      weight += (side - weight) * (1 - Math.exp(-seconds * 1.6))
      if (time > glanceAt) {
        // A look somewhere else for a second or two, then back.
        const out = glance === 0
        glance = out ? 1 : 0
        glanceTo = out ? Math.sin(time * 5.7 + seed) * 0.55 : 0
        glanceUp = out ? Math.sin(time * 3.1) * 0.1 : 0
        glanceAt = time + (out ? 1 + (Math.sin(time * 7) + 1) * 0.8 : 3 + (Math.sin(time * 4.3) + 1) * 3)
      }
      let turn = going ? 0 : glanceTo * (pose === 'type' ? 0.4 : 1), tip = going ? 0 : glanceUp, round = 0
      if (target) {
        const { angle, up } = towards(target)
        // Only someone in front is looked at; nobody's head goes round.
        if (Math.abs(angle) < 1.9) { turn = clamp(angle, -0.8, 0.8); tip = up }
      }
      if (spoken) {
        // Somebody being talked to turns head and shoulders to whoever it is.
        const { angle, up } = towards(spoken)
        round = clamp(angle * 0.6, -0.9, 0.9)
        turn = clamp(angle - round, -0.9, 0.9)
        tip = up
      }
      // Heads nod along with what they say, and tip a little to one side to listen.
      tip += telling * (face.voice() * 0.05 + drift(2.1, 6) * 0.035)
      const ease = 1 - Math.exp(-seconds * 4.5), slow = 1 - Math.exp(-seconds * 3)
      lean += (round - lean) * slow
      yaw += (turn + drift(0.7, 7) * 0.02 - yaw) * ease
      nod += (tip + drift(0.6, 8) * 0.012 - nod) * ease
      tilt += ((spoken ? 0.05 * (seed % 2 ? 1 : -1) : 0) + telling * drift(1.1, 9) * 0.05 - tilt) * slow
      apply(1 - Math.exp(-seconds * 7), seconds)
      if (spoken && line.at !== heard && performance.now() - line.at < 1500) { heard = line.at; this.say(line.text) }
      face.update(seconds, spoken ?? target)
    },
    typist: () => {
      group.updateMatrixWorld(true)
      return { pose, tips: arms.map(({ elbow }) => elbow.localToWorld(new THREE.Vector3(0, -fore - palm * 0.92, 0)).toArray()) }
    },
  }
}
