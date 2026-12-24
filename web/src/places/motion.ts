/**
 * How people move: poses, walking, typing, turning to somebody, and the small movements nobody is without. A skeleton
 * at rest stands with its arms down, facing +z, every joint unturned.
 */
import * as THREE from 'three'
import { moodOf, type Face, type Mood } from './face'
import { chance } from './hair'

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
  type: { ...still, palm: 1.5, torso: [0.08, 0, 0], head: [-0.06, 0, 0] },
  lean: { ...still, torso: [0.14, 0.06, 0.02], head: [-0.08, -0.05, 0], arm: [[-0.28, 0, -0.1], [-0.36, 0, 0.12]], elbow: [[-0.46, 0, 0], [-0.7, 0, 0]], hip: [[-0.1, 0, -0.04], [0.1, 0, 0.03]], knee: [[0.12, 0, 0], [0.02, 0, 0]] },
  phone: { ...still, torso: [0.04, 0, 0], head: [0.3, 0, 0], arm: [[-0.06, 0, -0.08], [-0.42, 0, 0.06]], elbow: [[-0.3, 0, 0], [-1.6, 0, -0.35]] },
  armsCrossed: { ...still, palm: 0.6, torso: [-0.03, 0, 0], arm: [[-0.42, 0, -0.1], [-0.52, 0, 0.1]], elbow: [[-1.5, 0, 1.15], [-1.36, 0, -1.15]] },
  walk: { ...still, torso: [0.05, 0, 0], head: [-0.03, 0, 0], elbow: [[-0.34, 0, 0], [-0.34, 0, 0]] },
}

/** The last line anybody said on screen: whoever is being talked to is the one saying it. */
let line = { text: '', at: 0 }
export const spoke = (text: string) => { line = { text, at: performance.now() } }

/** What somebody's eyes are on. */
export type Focus = 'you' | 'aside' | 'screen' | 'keys' | 'paper' | 'ahead' | 'around'

export type Mover = {
  walkSpeed: number
  /** Where their face is now, in the world. */
  face: (into: THREE.Vector3) => THREE.Vector3
  /** How briskly they walk: 1 is a stroll. */
  pace: (times: number) => void
  setPose: (pose: Pose) => void
  /** Where the hands go while typing, left then right, in the world. */
  typeOn: (hands: [V, V]) => void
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
  /** What they are doing, and where their fingertips are, for the placement check. */
  typist: () => { pose: Pose; tips: number[][]; eyes: Focus }
}

/** How far a head turns on its shoulders, and the shoulders over the hips of somebody sitting. Further round, the chair turns or the feet step. */
const NECK = 1.2, WAIST = 0.3
/** How far the curled fingertips hang below the line of the hand. */
const CURL = 0.036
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
  const any = chance(seed + 3), between = (from: number, to: number) => from + (to - from) * any()
  /** Where the eyes rest: what on, until when, and the point, in the person's own space. The head follows by `share`. */
  let focus: Focus = 'around', focusEnds = 0, share = 1, before = '', eyesMove = 0
  const at = new THREE.Vector3(), eyesOn = new THREE.Vector3(), offset = new THREE.Vector3(), other = new THREE.Vector3()
  /** Hands stop a moment after somebody speaks and start again a moment after they leave. */
  let chair: THREE.Object3D | undefined, swung = 0, away = 0, lowered = 0, rolled = 0, shuffle = 0, faced = group.rotation.y, marks = 0
  let liftedAt = -9
  let stopAt = 0, resumeAt = 0, noticed = -99, breakEnds = 0, sudden = false
  let mood: Mood = 'calm'

  const now = new Map<THREE.Object3D, THREE.Vector3>(), eye = new THREE.Vector3(), goal = new THREE.Vector3()
  const set = (joint: THREE.Object3D, to: V, ease: number, x = 0, y = 0, z = 0) => {
    let v = now.get(joint)
    if (!v) now.set(joint, (v = new THREE.Vector3(...to)))
    v.lerp(eye.set(...to), ease)
    joint.rotation.set(v.x + x, v.y + y, v.z + z)
  }

  const reachTo = new THREE.Vector3(), back = new THREE.Vector3(), tips = new THREE.Vector3(), aside = new THREE.Vector3(), swivel = new THREE.Quaternion(), end = new THREE.Vector3()
  const hands = [new THREE.Vector3(), new THREE.Vector3()]
  let handsSet = false
  /**
   * Seated, the hands are on something: the keys, the desk beside them while listening, or the thighs. Each arm is two
   * bones to a point: the elbow opens to the distance, then the shoulder turns the whole arm onto it.
   */
  const placed = new THREE.Vector3()
  const reach = (ease: number) => {
    // Put somewhere else at once, the hands are there at once too.
    if (placed.distanceTo(group.position) > 0.3) handsSet = false
    placed.copy(group.position)
    const lower = fore
    group.updateMatrixWorld(true)
    // Typing comes in runs, with a rest between them.
    const run = smoothstep(Math.sin(time * 0.8 + seed) + 0.5 * Math.sin(time * 0.37), -0.5, -0.1)
    arms.forEach(({ arm, elbow, wrist }, i) => {
      const s = i ? 1 : -1
      const lap = (to: THREE.Vector3, along: number) => group.worldToLocal(legs[i].hip.localToWorld(to.set(s * size.thick * 0.4, -thigh * along, size.thick * 1.1)))
      if (keys && pose !== 'walk') {
        reachTo.set(...keys[i])
        reachTo.add(aside.set(s * lerp(0.07, 0, worked) + Math.sin(time * (2.3 + i * 0.7)) * 0.022 * worked * run, lerp(0.006, 0, worked), 0).applyQuaternion(group.quaternion))
        // Fingers lift and fall a little, never below the keys.
        reachTo.y += Math.max(0, Math.sin(time * (12 + i) + i * 2)) * 0.011 * worked * run
        if (away > 0.001) {
          // Off the desk: up and back first, and down to the lap only once the chair has turned clear of it.
          group.worldToLocal(reachTo)
          back.set(s * 0.19, reachTo.y + 0.07, 0.36)
          reachTo.lerp(back, smoothstep(away, 0, 1)).lerp(lap(aside, 1), smoothstep(lowered, 0, 1))
          group.localToWorld(reachTo)
        }
      } else group.localToWorld(lap(reachTo, 1))
      // Speaking, one hand lifts off now and then to go with the words.
      const lift = telling * smoothstep(drift(1.7, i * 3), 0.1, 0.7) * (i ? 1 : 0.6)
      reachTo.y += lift * 0.11
      group.worldToLocal(reachTo)
      if (!handsSet) hands[i].copy(reachTo)
      hands[i].lerp(reachTo, Math.min(1, ease * (worked > 0.9 ? 2.5 : 1)))
      // The fingertips are where they should be; the wrist is behind them and a little higher.
      tips.copy(hands[i])
      tips.y += CURL
      goal.set(tips.x - s * 0.01, 0, 0).sub(tips).setY(0).normalize().multiplyScalar(palm * 0.86).add(tips)
      goal.y += size.thick * 0.55
      group.localToWorld(goal)
      torso.worldToLocal(goal).sub(arm.position)
      const far = clamp(goal.length(), Math.abs(upper - lower) + 0.001, upper + lower - 0.001)
      const bend = Math.PI - Math.acos(clamp((upper * upper + lower * lower - far * far) / (2 * upper * lower), -1, 1))
      end.set(0, -upper - lower * Math.cos(bend), lower * Math.sin(bend)).normalize()
      arm.quaternion.setFromUnitVectors(end, goal.normalize())
      // Elbows stand out a little from the sides.
      arm.quaternion.premultiply(swivel.setFromAxisAngle(goal, s * lerp(lerp(0.32, 0.06, away), 0.42, lowered)))
      elbow.rotation.set(-bend, 0, 0)
      elbow.updateWorldMatrix(true, false)
      elbow.worldToLocal(group.localToWorld(goal.copy(tips))).sub(wrist.position).normalize()
      wrist.quaternion.setFromUnitVectors(end.set(0, -1, 0), goal).multiply(swivel.setFromAxisAngle(end.set(0, 1, 0), -s * 1.5))
    })
    handsSet = true
  }

  const apply = (ease: number, seconds: number) => {
    // Nobody leans over keys they are not using.
    const p = poses[pose === 'type' && worked < 0.5 ? 'sit' : pose], seated = pose === 'sit' || pose === 'type', phase = steps * RATE, step = -Math.cos(phase) * walked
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
      // Turning on the spot is done in small steps.
      const lift = Math.max(0, -Math.sin(turn)) * walked + Math.max(0, s * Math.sin(marks)) * shuffle * 0.45
      const idle = Math.max(0, -s * over) * 0.13
      set(hip, seated ? [slope - Math.PI / 2, s * 0.05, 0] : p.hip[i], ease, -ahead * STRIDE - idle - shuffle * Math.max(0, s * Math.sin(marks)) * 0.17, 0, -across / (thigh + shin) - over * 0.045)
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
    return { angle: Math.atan2(local.x, local.z), up: clamp(-Math.atan2(local.y - high, Math.hypot(local.x, local.z)), -0.35, 0.5) }
  }

  const CLOSE = 1.7
  /** Chooses what the eyes are on, by what is being done. Nothing is looked at for long. */
  const attend = (listening: boolean, busy: boolean) => {
    const seated = pose === 'sit' || pose === 'type'
    const doing = pose === 'walk' ? 'walk' : listening ? 'talk' : target && sudden ? 'noise' : pose === 'type' || busy ? (time < breakEnds ? 'break' : 'work') : target ? 'near' : 'idle'
    const changed = doing !== before
    if (changed) {
      // Called away from work, the head comes round first and the eyes a moment later.
      if ((doing === 'talk' || doing === 'break') && before === 'work') eyesMove = time + 0.22
      before = doing
      focusEnds = 0
    }
    // Somebody who comes right up to a person at work is looked up at once, and then work goes on.
    if (doing === 'work' && target && time - noticed > 14 && group.position.distanceTo(other.copy(target).setY(group.position.y)) < CLOSE) {
      noticed = time + between(0.4, 0.9)
      breakEnds = noticed + between(1.8, 2.8)
    }
    if (time > focusEnds) {
      const was = focus, choose = (to: Focus, from: number, until: number, follow: number, x = 0, y = 0) => { focus = to; focusEnds = time + between(from, until); share = follow; offset.set(x, y, 0) }
      if (doing === 'walk') choose(any() < 0.8 || was === 'around' ? 'ahead' : 'around', 1.2, 3.4, 0.7, between(-0.5, 0.5), 0)
      else if (doing === 'talk') {
        // More looking away while finding words than while listening.
        if (changed || was !== 'you') choose('you', telling > 0.5 ? 1.4 : 2.6, telling > 0.5 ? 3.4 : 5.4, 1)
        else choose('aside', 0.5, telling > 0.5 ? 1.7 : 1.1, 0.35, between(0.25, 0.55) * (any() < 0.5 ? -1 : 1), between(-0.4, 0.12))
      } else if (doing === 'noise' || doing === 'break') choose('you', 1.2, 2.4, 0.9)
      else if (doing === 'work') {
        const next = any()
        if (was === 'screen' && next < 0.55) choose('keys', 0.4, 1.1, 0.55, between(-0.08, 0.08), 0)
        else if (was === 'screen' && next < 0.75) choose('paper', 0.8, 2, 0.9)
        // Along the lines of the screen, a bit at a time.
        else choose('screen', 0.7, 2.4, 0.8, between(-0.1, 0.1), between(-0.1, 0.1))
      } else if (doing === 'near' && (changed || (was !== 'you' && any() < 0.4))) choose('you', 1.2, 2.8, 0.85)
      else choose('around', 1.4, 4.5, 0.7, between(-1.3, 1.3), between(-0.35, 0.2))
    }
    const high = hips.position.y + torso.position.y + head.position.y + size.eyes, who = listening ? spoken : target
    const desk = keys ? group.worldToLocal(other.set((keys[0][0] + keys[1][0]) / 2, (keys[0][1] + keys[1][1]) / 2, (keys[0][2] + keys[1][2]) / 2)) : other.set(0, 0.76, 0.42)
    if ((focus === 'you' || focus === 'aside') && who) {
      group.worldToLocal(at.copy(who))
      // Beside them, as far as a glance goes at that distance.
      const far = Math.hypot(at.x, at.z)
      if (focus === 'aside') at.set(at.x + (at.z / (far || 1)) * offset.x * far, at.y + offset.y * far, at.z - (at.x / (far || 1)) * offset.x * far)
    } else if (focus === 'keys') at.set(desk.x + offset.x, desk.y, desk.z)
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
    // Feet take small steps while the whole body comes round.
    const spun = Math.atan2(Math.sin(group.rotation.y - faced), Math.cos(group.rotation.y - faced))
    faced = group.rotation.y
    const fast = seconds > 0 && pose !== 'walk' ? smoothstep(Math.abs(spun) / seconds, 0.15, 0.8) * (1 - sat) : 0
    shuffle += (fast - shuffle) * (1 - Math.exp(-seconds * 9))
    marks += seconds * 9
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
      steps += seconds * brisk * (going ? 1 : walked)
      walked += ((going ? 1 : 0) - walked) * (1 - Math.exp(-seconds * 7))
      if (walked < 0.002) walked = 0
      const listening = spoken && time > stopAt, onBreak = time < breakEnds
      const busy = spoken ? !listening && worked > 0.3 : pose === 'type' && !onBreak && time > resumeAt
      worked += ((busy ? 1 : 0) - worked) * (1 - Math.exp(-seconds * 5))
      startled *= Math.exp(-seconds * 1.8)
      telling += ((face.speaking() ? 1 : 0) - telling) * (1 - Math.exp(-seconds * 4))
      if (time > shiftAt) { shiftAt = time + 6 + (Math.sin(time * 3.3) + 1) * 5; side = -side }
      weight += (side - weight) * (1 - Math.exp(-seconds * 1.6))
      attend(!!listening, busy)
      const { angle, up } = towards(at)
      // Only what is in front is looked at; nobody's head goes round.
      const reachable = Math.abs(angle) < 1.9
      let turn = reachable ? angle * share : 0, tip = up * share, round = 0
      if (listening) {
        // Head and shoulders turn to whoever is talking, and stay so while the eyes wander.
        const to = towards(other.copy(spoken!)).angle
        // Eyes first, then the head, and the shoulders only for what the neck does not reach.
        const waist = pose === 'sit' || pose === 'type' ? WAIST : 0.35
        round = Math.sign(to) * Math.min(waist, Math.max(0, Math.abs(to) - 0.6) * 0.5) * (worked < 0.15 ? 1 : 0)
        turn = (focus === 'you' ? to : to + (angle - to) * share) - round
      }
      turn = clamp(turn, -NECK, NECK)
      swing(!!listening, seconds)
      // The eyes reach a new thing on their own time: a little after the head when somebody is called from their work.
      if (time > eyesMove) eyesOn.copy(at)
      // Heads nod along with what they say, and tip a little to one side to listen.
      tip += telling * (face.voice() * 0.05 + drift(2.1, 6) * 0.035)
      const ease = 1 - Math.exp(-seconds * 4.5), slow = 1 - Math.exp(-seconds * 3)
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
      return { eyes: focus, pose, tips: arms.map(({ wrist }) => wrist.localToWorld(new THREE.Vector3(0, -palm * 0.92, 0)).setY(wrist.localToWorld(new THREE.Vector3(0, -palm * 0.92, 0)).y - CURL).toArray()) }
    },
  }
}
