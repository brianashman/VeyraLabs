/**
 * A head on its bone: the modelled face with its expressions, two eyes, and everything that keeps still on it (ears,
 * hair, glasses, hats) as one piece. Here is also what it does by itself: moods, blinking, looking and speaking.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { chance, dressHair, tinted } from './hair'
import { EYE, eyeShape, faceShape, moves, MOUTH, sculpt, type Move, type Traits } from './head'
import type { Spec } from './people'

export type Mood = 'calm' | 'busy' | 'worried' | 'angry'

/** How each mood sits on a face, and how far the chin is held down. */
const looks: Record<Mood, Partial<Record<Move, number>> & { lid: number; chin: number }> = {
  calm: { raise: 0.05, lid: 0.17, chin: 0 },
  busy: { frown: 0.36, press: 0.15, lid: 0.22, chin: 0.04 },
  worried: { worry: 1, sad: 0.75, jaw: 0.1, lid: 0.06, chin: 0.02 },
  angry: { frown: 1.15, press: 0.7, sad: 0.6, lid: 0.16, chin: 0.09 },
}

/** What somebody is likely feeling from what they say. */
export function moodOf(line: string): Mood {
  if (/\b(no\.|never|not touching|ridiculous|again\?|still no|enough|unacceptable|furious|your fault|why did you)\b|!.*!/i.test(line)) return 'angry'
  if (/\b(worried|afraid|lost|missing|can’t|can't|cannot|won’t|won't|failed|failing|broken|locked|help|please|stranger|wrong|gone|urgent)\b/i.test(line)) return 'worried'
  if (/\b(quick|quickly|busy|later|meeting|patient|leaves|hurry|ten|waiting|minutes)\b/i.test(line)) return 'busy'
  return 'calm'
}

/** The mouth for each vowel: jaw and rounding. Small: a face says more with too little movement than with too much. */
const vowels: Record<string, [jaw: number, round: number]> = { a: [0.4, 0], e: [0.27, 0], i: [0.2, 0], y: [0.2, 0], o: [0.32, 0.4], u: [0.18, 0.5] }
/** A moment of speech: when, and how the mouth is then. */
type Shape = { at: number; jaw: number; round: number; press: number; rest?: boolean }

/** What a line does to the mouth: one soft opening for each syllable, lips together for m, b and p, shut at the pauses. */
function speech(line: string, any: () => number) {
  const track: Shape[] = [{ at: 0, jaw: 0, round: 0, press: 0 }]
  let t = 0.08
  for (const word of line.toLowerCase().match(/[a-z’']+|[.,;:?!–-]/g) ?? []) {
    if (!/[a-z]/.test(word)) {
      track.push({ at: t + 0.09, jaw: 0, round: 0, press: 0.1, rest: word !== ',' })
      t += word === ',' ? 0.24 : 0.5
      track.push({ at: t, jaw: 0, round: 0, press: 0.05 })
      continue
    }
    const parts = word.match(/[^aeiouy]*[aeiouy]+/g) ?? [word], long = Math.max(0.17 * parts.length, (word.length + 1) / 15) / parts.length
    // Words that matter open the mouth more than little ones.
    const weight = (word.length < 4 ? 0.6 : 0.9) + any() * 0.3
    for (const part of parts) {
      const [jaw, round] = vowels[part.match(/[aeiouy]/)?.[0] ?? 'e'], shut = /[mbp]/.test(part)
      track.push({ at: t, jaw: shut ? 0 : 0.09, round: round * 0.4, press: shut ? 0.3 : 0 }, { at: t + long * 0.5, jaw: jaw * weight, round, press: 0 })
      t += long
    }
    if (/[mbp]$/.test(word)) track.push({ at: t - 0.02, jaw: 0, round: 0, press: 0.3 })
  }
  track.push({ at: t + 0.12, jaw: 0, round: 0, press: 0 })
  return track
}

const made = (wet: boolean) => {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: wet ? 0.18 : 0.72, side: wet ? THREE.FrontSide : THREE.DoubleSide })
  // People stay below what makes a place's lamps glow, however bright the lamp over them.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n  gl_FragColor.rgb += diffuseColor.rgb * 0.035;\n  float most = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b));\n  if (most > 0.5) gl_FragColor.rgb *= (0.5 + (most - 0.5) / (1.0 + (most - 0.5) * 3.2)) / most;')
  }
  material.customProgramCacheKey = () => 'person'
  return material
}
// Everybody is drawn with the same two, whatever they wear.
let dry: THREE.Material | undefined, wet: THREE.Material | undefined
export const people = () => (dry ??= made(false))

/** Shapes that were made before, by whose they are: coming back into a room costs nothing. */
const kept = new Map<string, THREE.BufferGeometry>()
export function keep(key: string, make: () => THREE.BufferGeometry) {
  const had = kept.get(key)
  if (had) return had
  const shape = make()
  kept.set(key, shape)
  return shape
}

export type Face = Pick<ReturnType<typeof makeFace>, 'setMood' | 'say' | 'chin' | 'voice' | 'speaking' | 'pausing' | 'update'>

export function makeFace(spec: Spec, u: number, head: THREE.Object3D, material: THREE.Material, seed: number) {
  const own = chance(seed), about = (by: number) => 1 + (own() - 0.5) * 2 * by
  const traits: Traits = { jaw: about(0.07), chin: about(0.14), nose: about(0.14), cheek: about(0.5), lips: about(0.2), eyes: about(0.05), brow: about(0.2), age: 0, ...spec.face }
  const iris = spec.eyes ?? ['#5b3a22', '#46301f', '#4f6a78', '#5d6b45'][Math.floor(own() * 4)]
  const shape = sculpt(traits)
  const inner = new THREE.Group()
  inner.scale.set(u * 1.05 * (spec.wide ?? 1), u * 1.05 * (spec.long ?? 1), u * 1.05)
  inner.position.set(0, u * 0.035, u * 0.07)
  head.add(inner)

  const skin = new THREE.Color(spec.skin), blood = new THREE.Color('#d8664c'), hair = new THREE.Color(spec.hair)
  const lip = skin.clone().lerp(new THREE.Color('#96303a'), spec.lipstick ?? 0.34), deep = skin.clone().multiplyScalar(0.62)
  const near = (x: number, y: number) => Math.exp(-(x * x + y * y))
  const tone = (p: THREE.Vector3, into: THREE.Color) => {
    const ax = Math.abs(p.x)
    into.copy(skin)
    if (p.z < 0.02) return into
    const fade = THREE.MathUtils.smoothstep(p.z, 0.02, 0.16)
    into.lerp(blood, fade * 0.12 * near((ax - 0.2) / 0.075, (p.y - 0.33) / 0.06) + fade * 0.14 * near(ax / 0.05, (p.y - 0.335) / 0.035))
    into.lerp(deep, 0.08 * near((ax - EYE.x) / 0.09, (p.y - EYE.y - 0.03) / 0.05))
    if (spec.stubble) into.lerp(hair, spec.stubble * THREE.MathUtils.smoothstep(p.y, 0.33, 0.22) * (1 - near(ax / 0.07, (p.y - 0.215) / 0.02)))
    const across = Math.max(0, 1 - (ax / MOUTH.half) ** 2), over = p.y - MOUTH.y
    const top = (0.017 - 0.003 * near(ax / 0.014, 0)) * across ** 0.65, bottom = 0.023 * across ** 0.6
    const inside = over >= 0 ? 1 - THREE.MathUtils.smoothstep(over, top - 0.003, top + 0.003) : 1 - THREE.MathUtils.smoothstep(-over, bottom - 0.003, bottom + 0.003)
    if (across > 0) into.lerp(lip, inside * (over >= 0 ? 1 : 0.88))
    return into
  }
  const brow = hair.clone().multiplyScalar(0.8).lerp(skin, 0.28)
  const whose = JSON.stringify(spec)
  const face = new THREE.Mesh(keep(`${whose} face`, () => faceShape(shape, traits, tone, { skin, lip, brow, lash: new THREE.Color('#1d1411') }, spec.beard || spec.moustache ? { color: new THREE.Color(spec.hair), full: spec.beard ?? 0, lip: !!spec.moustache || !!spec.beard } : undefined)), material)
  face.receiveShadow = true
  // Wide enough for every expression, so it is never worked out again.
  face.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 0.7)
  inner.add(face)
  const by = face.morphTargetInfluences!

  // What keeps still.
  const calmParts = () => {
  const still: THREE.BufferGeometry[] = []
  const put = (g: THREE.BufferGeometry) => { g.deleteAttribute('uv'); still.push(g.index ? g.toNonIndexed() : g) }
  const paint = (g: THREE.BufferGeometry, color: string | THREE.Color, x: number, y: number, z: number, turn?: [number, number, number], shade = 1) => {
    if (turn) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)))
    put(tinted(g.translate(x, y, z), new THREE.Color(color), shade))
  }
  const ear = skin.clone().lerp(blood, 0.12)
  for (const s of [-1, 1]) {
    const turn: [number, number, number] = [-0.16, s * 0.42, s * -0.1], x = s * 0.318
    paint(new THREE.SphereGeometry(1, 12, 10).scale(0.016, 0.082, 0.045), ear, x, 0.425, -0.028, turn, 0.86)
    paint(new THREE.TorusGeometry(0.043, 0.0125, 7, 18, Math.PI * 1.45).rotateZ(-0.5).rotateY(-Math.PI / 2).scale(1, 1.45, 1), ear, x + s * 0.014, 0.447, -0.03, turn)
    paint(new THREE.SphereGeometry(0.02, 8, 8).scale(0.55, 1.1, 1), ear, x + s * 0.004, 0.36, -0.006, turn)
    if (spec.earrings) paint(new THREE.SphereGeometry(0.0125, 8, 8), spec.earrings, x + s * 0.012, 0.335, 0)
  }
  dressHair(shape, spec.style, spec.hair, seed, !!(spec.hardHat || spec.cap), put)
  if (spec.hardHat) {
    paint(new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.375, 0.335, 0.47), spec.hardHat, 0, 0.76, -0.025)
    paint(new THREE.CylinderGeometry(1, 1.03, 0.022, 32).scale(0.405, 1, 0.5), spec.hardHat, 0, 0.765, -0.015, undefined, 0.92)
    paint(new THREE.SphereGeometry(1, 20, 6, 0, Math.PI, 1.35, 0.35).rotateY(-Math.PI / 2 + Math.PI / 2).scale(0.38, 0.2, 0.62), spec.hardHat, 0, 0.73, 0, undefined, 0.92)
    for (const x of [-0.09, 0, 0.09]) paint(new THREE.TorusGeometry(0.4, 0.02, 6, 24, Math.PI * 0.86).rotateY(Math.PI / 2).rotateX(-0.22).scale(1, 0.84, 1.1), spec.hardHat, x, 0.763, -0.025)
  } else if (spec.cap) {
    paint(new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.35, 0.29, 0.435), spec.cap, 0, 0.77, -0.025)
    const peak = new THREE.SphereGeometry(1, 20, 5, 0, Math.PI, 0.9, 0.55).scale(0.31, 0.11, 0.62)
    paint(peak, spec.cap, 0, 0.72, 0.1, undefined, 0.8)
    paint(new THREE.SphereGeometry(0.016, 8, 6), spec.cap, 0, 1.06, -0.025)
  }
  if (spec.glasses) {
    const z = shape.front(EYE.x, EYE.y) + 0.03, rim = 0.094
    for (const s of [-1, 1]) {
      paint(new THREE.TorusGeometry(rim, 0.0065, 7, 30).scale(1.08, 0.86, 1), spec.glasses, s * EYE.x * 1.02, EYE.y - 0.004, z, [0, s * 0.14, 0])
      const from = new THREE.Vector3(s * (EYE.x * 1.02 + rim * 1.06), EYE.y + 0.016, z - 0.012)
      const arm = new THREE.CatmullRomCurve3([from, new THREE.Vector3(s * 0.322, EYE.y + 0.018, z - 0.1), new THREE.Vector3(s * 0.342, EYE.y + 0.016, 0), new THREE.Vector3(s * 0.336, EYE.y - 0.03, -0.075)])
      paint(new THREE.TubeGeometry(arm, 14, 0.0065, 6), spec.glasses, 0, 0, 0)
    }
    const over = new THREE.CatmullRomCurve3([-1, 0, 1].map((s) => new THREE.Vector3(s * 0.054, EYE.y + (s ? 0.01 : 0.02), z + (s ? 0.012 : 0.018))))
    paint(new THREE.TubeGeometry(over, 8, 0.0065, 6), spec.glasses, 0, 0, 0)
  }
  const all = mergeGeometries(still)
  still.forEach((g) => g.dispose())
  return all
  }
  const rest = new THREE.Mesh(keep(`${whose} head`, calmParts), material)
  rest.receiveShadow = true
  inner.add(rest)

  wet ??= made(true)
  const ball = keep(`${shape.eyeR} ${iris}`, () => eyeShape(shape.eyeR, iris))
  const glint = new THREE.CircleGeometry(shape.eyeR * 0.1, 8), white = tinted(glint, new THREE.Color('#ffffff'), 0.95)
  const eyes = [-1, 1].map((s) => {
    const eye = new THREE.Mesh(ball, wet!)
    eye.position.set(s * EYE.x, EYE.y, shape.eyeZ)
    // The light caught in an eye keeps its place while the eye turns under it.
    const spark = new THREE.Mesh(white, material)
    spark.position.set(s * EYE.x + shape.eyeR * 0.16, EYE.y + shape.eyeR * 0.15, shape.eyeZ + shape.eyeR * 1.0)
    inner.add(eye, spark)
    return { eye, spark }
  })

  let mood: Mood = 'calm', clock = own() * 10, blinkAt = clock + 1 + own() * 3, twice = false, warm = 0, began = -99, track: Shape[] = [], part = 0, blinked = -1, lid = 0
  let glad = 0
  const now = new Map<Move, number>(moves.map((m) => [m, 0]))
  const mouth = { jaw: 0, round: 0, press: 0 }
  let jump = 0
  const drift = new THREE.Vector2()
  const gaze = new THREE.Vector2(), aim = new THREE.Vector3()
  const apply = () => {
    const since = clock - blinkAt, blink = since > 0 ? Math.max(0, since < 0.07 ? since / 0.07 : 1 - (since - 0.09) / 0.13) : 0
    // The lids go with the eyes: down when they look down.
    const shut = THREE.MathUtils.clamp(Math.max(Math.min(1, blink), lid - gaze.y * 0.6), 0, 1)
    moves.forEach((move, i) => { by[i] = now.get(move)! })
    const set = (move: Move, value: number) => { by[moves.indexOf(move)] = value }
    const { jaw, round, press } = mouth
    const talking = Math.min(1, (jaw + round) * 3)
    set('jaw', Math.max(now.get('jaw')!, jaw * 0.8))
    set('round', round * 0.7)
    set('press', Math.max(now.get('press')! * (1 - talking * 0.8), press))
    set('smile', (now.get('smile')! + glad) * (1 - round * 0.6))
    set('half', shut < 0.5 ? shut * 2 : 2 - shut * 2)
    set('shut', shut < 0.5 ? 0 : shut * 2 - 1)
    for (const { eye, spark } of eyes) {
      eye.rotation.set(-gaze.y, gaze.x, 0)
      spark.visible = shut < 0.45
    }
  }
  apply()
  const settle = (ease: number) => {
    const to = looks[mood]
    for (const m of moves) now.set(m, now.get(m)! + ((to[m] ?? 0) - now.get(m)!) * ease)
    lid += (to.lid - lid) * ease
  }

  return {
    setMood(next: Mood) { mood = next },
    /** Moves the mouth through the sounds of a line. */
    say(text: string) {
      track = speech(text, own)
      part = 0
      blinked = -1
      began = clock
      // Only something happy is said with a smile, and it passes.
      if (/\b(thank|thanks|good news|well done|glad|wonderful)\b/i.test(text) && mood === 'calm') warm = clock + 1.4
    },
    mood: () => mood,
    /** How far the chin is held down, for the head's own nod. */
    chin: () => looks[mood].chin,
    /** How much of a sound is being made just now, for the head and hands to go with. */
    voice: () => mouth.jaw,
    /** Between two sentences. */
    pausing: () => !!track[part]?.rest,
    speaking: () => clock - began < (track[track.length - 1]?.at ?? 0),
    /** `point` is what the eyes are on, in the world. */
    update(seconds: number, point: THREE.Vector3 | undefined) {
      clock += seconds
      if (clock > blinkAt + 0.24) {
        // Never on a beat: mostly a few seconds, sometimes long, now and then two close together.
        twice = !twice && own() < 0.14
        blinkAt = clock + (twice ? 0.06 + own() * 0.1 : 0.9 + own() ** 2 * 7 + own() * 1.6)
      }
      settle(1 - Math.exp(-seconds * 6))
      glad += ((clock < warm ? 0.36 : 0) - glad) * (1 - Math.exp(-seconds * (clock < warm ? 5 : 1.6)))
      let x: number, y: number
      // Small jumps, as eyes make even when they rest on one thing.
      if (clock > jump) { jump = clock + 0.35 + own() * 1.5; drift.set((own() - 0.5) * 0.07, (own() - 0.5) * 0.04) }
      if (point) {
        inner.worldToLocal(aim.copy(point))
        x = Math.atan2(aim.x, aim.z) + drift.x
        y = Math.atan2(aim.y - EYE.y, Math.hypot(aim.x, aim.z)) + drift.y
      } else {
        x = drift.x * 6
        y = drift.y * 4
      }
      const quick = 1 - Math.exp(-seconds * 24)
      gaze.x += (THREE.MathUtils.clamp(x, -0.5, 0.5) - gaze.x) * quick
      gaze.y += (THREE.MathUtils.clamp(y, -0.4, 0.3) - gaze.y) * quick
      const said = clock - began
      while (part < track.length - 1 && track[part + 1].at <= said) part++
      // A blink often goes with the end of a sentence.
      if (track[part]?.rest && part !== blinked) { blinked = part; if (own() < 0.55 && clock < blinkAt) blinkAt = clock + 0.05 }
      const from = track[part], to = track[part + 1], k = to ? THREE.MathUtils.smootherstep(said, from.at, to.at) : 0, soft = 1 - Math.exp(-seconds * 22)
      for (const key of ['jaw', 'round', 'press'] as const) mouth[key] += ((from && to ? from[key] + (to[key] - from[key]) * k : 0) - mouth[key]) * soft
      apply()
    },
    /** Takes the mood at once, for somebody first drawn in it. */
    settle() { settle(1); apply() },
  }
}
