/**
 * A head: a shaped skull with a nose, ears and hair that has volume, eyes that blink and look, brows and a mouth
 * that show a mood and move while their owner speaks. The still parts are handed to the body's builder to be merged
 * with the rest of the head; what moves is its own few small pieces, swapped for two dots when seen from far off.
 */
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Spec } from './people'

export type Mood = 'calm' | 'busy' | 'worried' | 'angry'

/** How each mood sits on a face: brows up and their inner ends down, lids lowered, mouth corners up. */
const looks: Record<Mood, { brow: number; tilt: number; lid: number; smile: number; open: number; chin: number }> = {
  calm: { brow: 0, tilt: 0.02, lid: 0.06, smile: 0.5, open: 0, chin: 0 },
  busy: { brow: -0.015, tilt: 0.14, lid: 0.26, smile: 0.02, open: 0, chin: 0.05 },
  worried: { brow: 0.035, tilt: -0.42, lid: 0.04, smile: -0.45, open: 0.12, chin: 0.02 },
  angry: { brow: -0.03, tilt: 0.46, lid: 0.22, smile: -0.7, open: 0, chin: 0.1 },
}

/** What somebody is likely feeling from what they say. */
export function moodOf(line: string): Mood {
  if (/\b(no\.|never|not touching|ridiculous|again\?|still no|enough|unacceptable|furious|your fault|why did you)\b|!.*!/i.test(line)) return 'angry'
  if (/\b(worried|afraid|lost|missing|can’t|can't|cannot|won’t|won't|failed|failing|broken|locked|help|please|stranger|wrong|gone|urgent)\b/i.test(line)) return 'worried'
  if (/\b(quick|quickly|busy|later|meeting|patient|leaves|hurry|ten|waiting|minutes)\b/i.test(line)) return 'busy'
  return 'calm'
}

type Add = (shape: THREE.BufferGeometry, color: string, x?: number, y?: number, z?: number, turn?: [number, number, number]) => void

const tint = (color: string, by: number) => `#${new THREE.Color(color).multiplyScalar(by).getHexString()}`

/** One colour on a piece that is not merged with others. */
function painted(shape: THREE.BufferGeometry, color: string) {
  const c = new THREE.Color(color), n = shape.attributes.position.count, colors = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) c.toArray(colors, i * 3)
  shape.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return shape
}

/**
 * The hair as a shell over the skull, cut to a hairline: `front`, `side` and `back` are how far down it comes there,
 * from 1 (the crown) to -1 (under the chin). `puff` stands it off the head and `wave` ripples it.
 */
function shell(rx: number, ry: number, rz: number, line: { front: number; side: number; back: number; puff?: number; wave?: number; part?: number; lift?: number }) {
  const shape = new THREE.SphereGeometry(1, 28, 20)
  const at = shape.attributes.position, p = new THREE.Vector3()
  const { puff = 1.08, wave = 0.012, part = 0, lift = 0 } = line
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i)
    const around = Math.atan2(p.x, p.z), ahead = Math.cos(around), across = Math.abs(Math.sin(around))
    // The hairline eases from the forehead over the ears to the nape.
    const floor = ahead >= 0 ? line.front * ahead * ahead + line.side * across * across : line.back * ahead * ahead + line.side * across * across
    if (p.y < floor) {
      const flat = Math.sqrt(Math.max(0, 1 - floor * floor)) / Math.max(1e-4, Math.hypot(p.x, p.z))
      p.set(p.x * flat * 0.97, floor, p.z * flat * 0.97)
    }
    // Strands, the parting and the volume on top.
    const rise = Math.max(0, p.y)
    const size = puff * (1 + Math.sin(around * 13 + p.y * 9) * wave + Math.sin(around * 5 - p.y * 4) * wave * 0.8) + rise * rise * lift + part * Math.max(0, Math.sin(around)) * rise * 0.12
    at.setXYZ(i, p.x * rx * size, p.y * ry * size, p.z * rz * size)
  }
  shape.computeVertexNormals()
  return shape
}

export function makeFace(spec: Spec, u: number, head: THREE.Object3D, material: THREE.Material, add: Add, seed: number) {
  const w = u * 0.8, h = u * 0.86, d = u * 0.86, mid = u * 0.5
  const dark = tint(spec.skin, 0.8), lip = `#${new THREE.Color(spec.skin).lerp(new THREE.Color('#7d2530'), 0.68).getHexString()}`
  // Nobody has quite the same face: a broader jaw, a longer nose, eyes set a little wider.
  const own = (k: number) => ((Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1
  const jaw = 0.2 + own(1) * 0.16, nose = 0.85 + own(2) * 0.4, apart = 0.205 + own(3) * 0.03

  // The skull: rounded, narrowing to the chin, with a flatter face than back.
  // Its corners are joined up, so that it shades smoothly.
  const box = new RoundedBoxGeometry(w, h, d, 7, w * 0.44)
  box.deleteAttribute('uv')
  box.deleteAttribute('normal')
  const skull = mergeVertices(box, 1e-4)
  const at = skull.attributes.position, p = new THREE.Vector3()
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i)
    const low = Math.max(0, -p.y / (h / 2))
    p.x *= 1 - jaw * low ** 1.6
    if (p.z < 0) p.z *= 1 - 0.4 * low
    at.setXYZ(i, p.x, p.y, p.z)
  }
  skull.computeVertexNormals()
  add(skull, spec.skin, 0, mid, 0)
  /** How far forward the face is at a place on it. */
  const front = (x: number, y: number) => {
    const low = Math.max(0, -(y - mid) / (h / 2))
    const out = Math.abs(x) / ((w / 2) * (1 - jaw * low ** 1.6))
    return d / 2 - (d * 0.16) * Math.max(0, out - 0.45) ** 2
  }

  // Nose: a bridge running into a rounded tip with a nostril either side.
  const bridge = new THREE.CylinderGeometry(w * 0.028, w * 0.055 * nose, u * 0.2 * nose, 8)
  add(bridge, spec.skin, 0, u * 0.47, front(0, u * 0.47) + w * 0.012, [-0.3, 0, 0])
  add(new THREE.SphereGeometry(w * 0.062 * nose, 10, 8), tint(spec.skin, 0.97), 0, u * 0.39, front(0, u * 0.39) + w * 0.045 * nose)
  for (const s of [-1, 1]) add(new THREE.SphereGeometry(w * 0.028 * nose, 8, 6), tint(spec.skin, 0.9), s * w * 0.048 * nose, u * 0.383, front(0, u * 0.38) + w * 0.012)
  // Ears, with a shadow inside.
  for (const s of [-1, 1]) {
    const x = s * (w / 2) * 0.99
    const ear = new THREE.SphereGeometry(1, 10, 8)
    ear.scale(w * 0.045, u * 0.12, w * 0.085)
    add(ear, spec.skin, x, u * 0.49, -d * 0.04, [0.16, 0, 0])
    const inner = new THREE.SphereGeometry(1, 8, 6)
    inner.scale(w * 0.022, u * 0.066, w * 0.045)
    add(inner, dark, x + s * w * 0.03, u * 0.485, -d * 0.03)
  }

  // Hair.
  const rx = w / 2, ry = h / 2, rz = d / 2
  const hair = (line: Parameters<typeof shell>[3], lower = 0) => add(shell(rx, ry, rz, line), spec.hair, 0, mid + lower, -d * 0.012)
  const lump = (sx: number, sy: number, sz: number, x: number, y: number, z: number, turn?: [number, number, number]) => {
    const ball = new THREE.SphereGeometry(1, 14, 10)
    ball.scale(sx, sy, sz)
    add(ball, spec.hair, x, y, z, turn)
  }
  if (spec.hardHat) {
    hair({ front: 0.72, side: 0.12, back: -0.45, puff: 1.04 })
    const dome = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)
    dome.scale(w * 0.62, u * 0.34, d * 0.62)
    add(dome, spec.hardHat, 0, u * 0.76, -d * 0.01)
    const brim = new THREE.CylinderGeometry(1, 1, u * 0.035, 28)
    brim.scale(w * 0.7, 1, d * 0.74)
    add(brim, spec.hardHat, 0, u * 0.77, d * 0.02)
    add(new THREE.BoxGeometry(w * 0.14, u * 0.06, d * 1.04), spec.hardHat, 0, u * 1.075, -d * 0.01)
  } else {
    if (spec.style === 'short') hair({ front: 0.6, side: 0.14, back: -0.45, puff: 1.09, lift: 0.07 })
    if (spec.style === 'cropped') hair({ front: 0.62, side: 0.16, back: -0.4, puff: 1.035, wave: 0.006 })
    if (spec.style === 'receding') {
      hair({ front: 0.92, side: 0.1, back: -0.45, puff: 1.04, wave: 0.008 })
    }
    if (spec.style === 'sidepart') {
      hair({ front: 0.6, side: 0.1, back: -0.45, puff: 1.09, part: 1, lift: 0.06 })
      lump(w * 0.33, u * 0.075, d * 0.16, w * 0.14, u * 0.86, d * 0.34, [0.25, 0, -0.22])
    }
    if (spec.style === 'bun') {
      hair({ front: 0.58, side: -0.05, back: -0.5, puff: 1.08 })
      lump(w * 0.26, u * 0.19, w * 0.25, 0, u * 0.78, -d * 0.57)
    }
    if (spec.style === 'ponytail') {
      hair({ front: 0.56, side: 0.0, back: -0.45, puff: 1.09, lift: 0.04 })
      lump(w * 0.13, w * 0.12, w * 0.12, 0, u * 0.7, -d * 0.56)
      lump(w * 0.19, u * 0.36, w * 0.17, 0, u * 0.36, -d * 0.66, [0.28, 0, 0])
    }
    if (spec.style === 'bob' || spec.style === 'wavy') {
      const wavy = spec.style === 'wavy'
      hair({ front: 0.52, side: -0.72, back: -0.85, puff: 1.14, wave: wavy ? 0.04 : 0.01, lift: 0.04 })
      // Curtains beside the face and a sweep across the forehead.
      for (const s of [-1, 1]) {
        if (wavy) for (let i = 0; i < 4; i++) lump(w * 0.11, u * 0.15, d * 0.2, s * (w * 0.51 + Math.sin(i * 2.6) * w * 0.035), u * (0.62 - i * 0.16), -d * 0.02)
        else lump(w * 0.095, u * 0.36, d * 0.25, s * w * 0.515, u * 0.46, -d * 0.1, [0, 0, s * 0.05])
      }
      lump(w * 0.27, u * 0.05, d * 0.09, -w * 0.13, u * 0.845, d * 0.38, [0.55, 0.2, 0.34])
    }
    if (spec.cap) {
      const crown = new THREE.SphereGeometry(1, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2)
      crown.scale(w * 0.6, u * 0.3, d * 0.62)
      add(crown, spec.cap, 0, u * 0.79, -d * 0.02)
      const peak = new THREE.CylinderGeometry(w * 0.34, w * 0.34, u * 0.028, 18, 1, false, -Math.PI / 2, Math.PI)
      add(peak, spec.cap, 0, u * 0.8, d * 0.5, [0.12, 0, 0])
    }
  }

  const eyeY = u * 0.545, eyeX = w * apart, r = w * 0.092
  const eyeZ = front(eyeX, eyeY) - r * 0.45
  if (spec.glasses) {
    for (const s of [-1, 1]) {
      const rim = new THREE.TorusGeometry(r * 1.55, r * 0.14, 6, 24)
      rim.scale(1.1, 0.86, 1)
      add(rim, spec.glasses, s * eyeX * 1.04, eyeY, eyeZ + r * 1.5)
      add(new THREE.BoxGeometry(r * 0.14, r * 0.16, d * 0.56), spec.glasses, s * (w / 2 + r * 0.05), eyeY + r * 0.3, d * 0.2)
      add(new THREE.BoxGeometry(w / 2 - eyeX - r * 1.55, r * 0.16, r * 0.16), spec.glasses, s * (eyeX * 1.04 + r * 1.7 + (w / 2 - eyeX - r * 1.55) / 2), eyeY + r * 0.3, eyeZ + r * 1.45)
    }
    add(new THREE.BoxGeometry(eyeX * 2.08 - r * 3.2, r * 0.16, r * 0.16), spec.glasses, 0, eyeY + r * 0.35, eyeZ + r * 1.55)
  }

  // What moves, seen near: eyes, lids, brows and mouth.
  const detail = new THREE.LOD()
  head.add(detail)
  const near = new THREE.Group(), far = new THREE.Group()
  detail.addLevel(near, 0)
  detail.addLevel(far, 7)
  const mesh = (into: THREE.Object3D, shape: THREE.BufferGeometry, color?: string) => {
    const m = new THREE.Mesh(color ? painted(shape, color) : shape, material)
    into.add(m)
    return m
  }
  const eyes = [-1, 1].map((s) => {
    const socket = new THREE.Group()
    socket.position.set(s * eyeX, eyeY, eyeZ)
    near.add(socket)
    const white = new THREE.SphereGeometry(r, 16, 12)
    white.scale(1.12, 0.86, 0.72)
    mesh(socket, white, '#e9e6e2')
    const ball = new THREE.Group()
    socket.add(ball)
    mesh(ball, new THREE.CircleGeometry(r * 0.52, 16), own(4) > 0.6 ? '#3d5a6e' : '#4a2f20').position.z = r * 0.735
    mesh(ball, new THREE.CircleGeometry(r * 0.26, 12), '#0b0909').position.z = r * 0.745
    mesh(ball, new THREE.CircleGeometry(r * 0.11, 8), '#ffffff').position.set(r * 0.15, r * 0.16, r * 0.755)
    // The upper lid is a cap of skin that turns down over the eye, with its lashes on the edge.
    const lid = new THREE.Group()
    socket.add(lid)
    const cap = new THREE.SphereGeometry(r * 1.07, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.29)
    cap.scale(1.12, 0.92, 0.8)
    mesh(lid, cap, tint(spec.skin, 0.93))
    const lash = new THREE.TorusGeometry(r * 0.93, r * 0.08, 4, 14, Math.PI * 0.8)
    lash.rotateZ(Math.PI * 0.1).rotateX(Math.PI / 2)
    lash.scale(1.12, 1, 0.8)
    mesh(lid, lash, '#2a1d18').position.y = r * 0.92 * 1.07 * Math.cos(Math.PI * 0.29)
    // Under the eye, a soft lower lid.
    const under = new THREE.TorusGeometry(r * 1.02, r * 0.14, 6, 14, Math.PI * 0.7)
    under.rotateZ(Math.PI * 1.15)
    under.scale(1.1, 0.78, 1)
    mesh(socket, under, tint(spec.skin, 0.96)).position.z = r * 0.55
    return { ball, lid }
  })
  const brows = [-1, 1].map((s) => {
    const half = w * 0.11
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-half, -u * 0.006, -w * 0.01), new THREE.Vector3(0, u * 0.012, w * 0.006), new THREE.Vector3(half, -u * 0.004, -w * 0.012)])
    const shape = new THREE.TubeGeometry(curve, 10, u * 0.016, 6)
    const brow = mesh(near, shape, tint(spec.hair, 0.85))
    brow.position.set(s * eyeX, u * 0.655, front(eyeX, u * 0.655) + w * 0.008)
    return { brow, s }
  })

  // The mouth is rebuilt as it moves: an upper lip, the dark inside and a lower lip, column by column.
  const COLS = 11, ROWS = 6, mouth = new THREE.BufferGeometry()
  const spots = new Float32Array(COLS * ROWS * 3), shades = new Float32Array(COLS * ROWS * 3), index: number[] = []
  const rowColors = [tint(lip, 0.9), tint(lip, 0.9), '#3a1516', '#3a1516', lip, lip].map((c) => new THREE.Color(c))
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    rowColors[row].toArray(shades, (row * COLS + col) * 3)
    if (row % 2 === 0 && col < COLS - 1) {
      const a = row * COLS + col, b = a + COLS
      index.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }
  mouth.setAttribute('position', new THREE.BufferAttribute(spots, 3))
  mouth.setAttribute('color', new THREE.BufferAttribute(shades, 3))
  mouth.setIndex(index)
  const wide = w * (0.15 + own(5) * 0.035), mouthY = u * 0.265
  const shapeMouth = (smile: number, open: number) => {
    for (let col = 0; col < COLS; col++) {
      const t = (col / (COLS - 1)) * 2 - 1, round = 1 - t * t
      const x = t * wide * (1 - open * 0.16)
      const y = mouthY + smile * (t * t - 0.4) * u * 0.055
      const gap = (0.04 + open) * round * u * 0.085, top = y + gap * 0.3, bottom = y - gap * 0.7
      const z = front(x, y) + w * 0.01
      const ys = [top + round * u * 0.022 * (1 - 0.3 * Math.max(0, 1 - Math.abs(t) * 4)) + u * 0.003, top, top, bottom, bottom, bottom - round * u * 0.028 - u * 0.003]
      ys.forEach((yy, row) => spots.set([x, yy, z - (row === 2 || row === 3 ? w * 0.004 : 0)], (row * COLS + col) * 3))
    }
    mouth.attributes.position.needsUpdate = true
    mouth.computeVertexNormals()
  }
  shapeMouth(0, 0)
  mouth.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, mouthY, d / 2), w * 0.4)
  mesh(near, mouth)

  for (const s of [-1, 1]) mesh(far, new THREE.CircleGeometry(r * 0.55, 8), '#1d1a19').position.set(s * eyeX, eyeY, front(eyeX, eyeY) + 0.002)

  let mood: Mood = 'calm', clock = own(6) * 10, blinkAt = clock + 1 + own(7) * 3, talking = 0, open = 0
  const now = { ...looks.calm }
  const gaze = new THREE.Vector2(), aim = new THREE.Vector3()
  const apply = () => {
    const blink = clock > blinkAt ? Math.max(0, 1 - Math.abs((clock - blinkAt) / 0.08 - 1)) : 0
    for (const { ball, lid } of eyes) {
      ball.rotation.set(-gaze.y, gaze.x, 0)
      // Open, the cap sits back over the brow; shut, it has turned down to cover the eye.
      lid.rotation.x = THREE.MathUtils.lerp(-0.42 + (now.lid + gaze.y * -0.25) * 0.75, 1.62, blink)
    }
    for (const { brow, s } of brows) {
      brow.position.y = u * (0.66 + now.brow)
      // The left brow and the right are mirror images: the inner end goes down for a frown.
      brow.rotation.z = s * now.tilt
    }
  }
  apply()

  return {
    setMood(next: Mood) { mood = next },
    /** Moves the mouth for about as long as the line takes to say. */
    say(line: string) { talking = clock + Math.min(9, 0.35 + line.split(/\s+/).length * 0.27) },
    mood: () => mood,
    /** How far the chin is held down, for the head's own nod. */
    chin: () => now.chin,
    /** `point` is what the eyes are on, in the world. */
    update(seconds: number, point: THREE.Vector3 | undefined) {
      clock += seconds
      if (clock > blinkAt + 0.16) blinkAt = clock + 1.6 + ((Math.sin(clock * 7.31) + 1) / 2) * 3.6
      const ease = 1 - Math.exp(-seconds * 7), to = looks[mood]
      for (const key of Object.keys(now) as (keyof typeof now)[]) now[key] += (to[key] - now[key]) * ease
      let x: number, y: number
      if (point) {
        head.worldToLocal(aim.copy(point))
        x = Math.atan2(aim.x, aim.z)
        y = Math.atan2(aim.y - eyeY, Math.hypot(aim.x, aim.z))
      } else {
        // Left alone, the eyes rest and now and then flick somewhere else.
        const beat = Math.floor(clock / 1.7 + own(8) * 9)
        x = (own(beat) - 0.5) * 0.5
        y = (own(beat + 31) - 0.6) * 0.2
      }
      const quick = 1 - Math.exp(-seconds * 18)
      gaze.x += (THREE.MathUtils.clamp(x, -0.42, 0.42) - gaze.x) * quick
      gaze.y += (THREE.MathUtils.clamp(y, -0.26, 0.26) - gaze.y) * quick
      // Syllables: two beats out of step, with the odd closed one between words.
      const speech = clock < talking ? Math.max(0, Math.sin(clock * 17) * 0.6 + Math.sin(clock * 9.3 + 1) * 0.5) : 0
      const was = open
      open += (Math.max(speech, now.open) - open) * (1 - Math.exp(-seconds * 30))
      if (Math.abs(open - was) > 0.001 || Math.abs(to.smile - now.smile) > 0.001 || seconds === 0) shapeMouth(now.smile, open)
      apply()
    },
    /** Takes the mood at once, for somebody first drawn in it. */
    settle() {
      Object.assign(now, looks[mood])
      shapeMouth(now.smile, open)
      apply()
    },
  }
}
