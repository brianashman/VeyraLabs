/**
 * The Ubuntu hosting hall: bright and cool, two glass-walled aisles of thin identical servers either side of a main
 * aisle, tidy trays overhead, and a small glass control room by the entrance.
 */
import * as THREE from 'three'
import { Kit, panel, random } from '../../night/kit'
import { painted, screenMaterial, sign } from '../../night/textures'
import { jobs, type Job, type Look } from './jobs'
import { badgeReader, securityCamera, slidingDoor } from '../fittings'
import { chair, handle } from './lowpoly'

export const start = { x: 0.2, z: 8.2, yaw: 0 }

export type Spot = { name: string; at: [number, number, number]; box: [number, number, number] } & ({ kind: 'job'; id: string } | { kind: 'desk' })
export type Shown = { look: Look; line: string }

/** Where access control and cameras plug in: the door to the server floor, and the view down the main aisle. */
export const security = { door: { x: 0.2, z: 3.2, width: 1.5 }, camera: { x: 0.2, y: 2.75, z: -4.6 } }

const amber = 0xefa53a, green = 0x35c97a, red = 0xe0453a, blue = 0x3aa0ee, off = 0x26323c
const COLOR: Record<Look, number> = { idle: blue, broken: amber, healthy: green }
const INK: Record<Look, string> = { idle: '#8fc3ee', broken: '#ffc463', healthy: '#74e0a3' }
const STATE: Record<Look, string> = { idle: 'NOT STARTED', broken: 'NEEDS WORK', healthy: 'HEALTHY' }

/** Four rows of racks: each pair faces across a glass-walled aisle. `face` is which way the fronts look along x. */
const ROWS = [{ x: -4.85, face: 1 }, { x: -2.05, face: -1 }, { x: 2.45, face: 1 }, { x: 5.25, face: -1 }]
const AISLES = [-3.45, 3.85]
const SLOTS = Array.from({ length: 8 }, (_, i) => -3.45 + i * 0.64)
/** Which row and slot each job's server is in. */
const HOME: Record<string, [number, number]> = { 'disk-deleted-log': [0, 4], 'web-wrong-address': [1, 5], 'process-runaway': [2, 3] }

const white = 0xe9eef2, frame = 0x8a98a5, rackColor = 0x46535f

export function build(scene: THREE.Scene) {
  const kit = new Kit(), rng = random(5)
  const flat = (w: number, h: number, material: THREE.Material, x: number, y: number, z: number, turn = 0) => panel(scene, w, h, material, new THREE.Vector3(x, y, z), turn)

  // What stops the walker without hiding anything: glass panes, and unseen stops round the chairs.
  const panes: [number, number, number, number, number, number][] = [], stops: [number, number, number, number][] = []
  const glass = (x: number, z: number, w: number, d: number, top = 2.5) => {
    panes.push([x, 0.08, z, w, top - 0.08, d])
    const along = w > d, length = along ? w : d, n = Math.max(1, Math.round(length / 1.3))
    for (const y of [0, top]) kit.box(x, y, z, along ? w : 0.07, 0.08, along ? 0.07 : d, frame, { surface: 'metal' })
    for (let i = 0; i <= n; i++) {
      const s = -length / 2 + (i * length) / n
      kit.box(x + (along ? s : 0), 0, z + (along ? 0 : s), 0.05, top + 0.08, 0.05, frame, { surface: 'metal' })
    }
  }

  // A pale raised floor, cooler and perforated inside the aisles, with a line down the main one.
  for (let x = -7; x < 8; x += 0.6) for (let z = -5; z < 9; z += 0.6) {
    const cold = z < 1.8 && z > -3.9 && AISLES.some((a) => Math.abs(x + 0.3 - a) < 0.95)
    kit.box(x + 0.3, -0.05, z + 0.3, 0.588, 0.05, 0.588, cold ? 0x8fb6d2 : 0xc3c9ce, { jitter: 0.03, surface: 'satin' })
    if (cold) for (let i = 0; i < 4; i++) kit.box(x + 0.3, 0.001, z + 0.12 + i * 0.12, 0.42, 0.002, 0.035, 0x3d5a70)
  }
  for (const x of [-0.95, 1.35]) kit.box(x, 0.002, 0.1, 0.06, 0.003, 6, blue, { surface: 'satin' })

  const run = (x: number, z: number, w: number, d: number) => {
    kit.box(x, 0, z, w, 0.14, d, 0x56646f, { surface: 'satin' })
    kit.box(x, 0.14, z, w - 0.002, 3.46, d - 0.002, white)
  }
  run(0.5, -5, 15, 0.14); run(0.5, 9, 15, 0.14); run(-7, 2, 0.14, 14); run(8, 2, 0.14, 14)
  kit.box(0.5, 3.6, 2, 15.2, 0.1, 14.2, 0xb9c2ca)

  // The glass wall to the server floor, with its sliding door drawn back.
  const { door } = security
  glass((-7 + door.x - door.width / 2) / 2, door.z, door.x - door.width / 2 + 7, 0.04)
  glass((door.x + door.width / 2 + 8) / 2, door.z, 8 - door.x - door.width / 2, 0.04)
  panes.push([door.x + door.width, 0.05, door.z + 0.09, door.width - 0.06, 2.3, 0.03])
  kit.box(door.x + door.width / 2, 2.4, door.z + 0.09, door.width * 2.1, 0.09, 0.08, frame, { surface: 'metal' })
  handle(scene, door.x + door.width / 2 + 0.16, 1.05, door.z + 0.11, 0)
  kit.box(door.x - door.width / 2 - 0.16, 0, door.z + 0.12, 0.1, 1.2, 0.1, frame, { surface: 'metal' })
  badgeReader(scene, door.x - door.width / 2 - 0.16, 1.28, door.z + 0.19, 0).set(true)

  // The two aisles: a glass end wall with an open doorway, and a glass roof on slim frames.
  for (const a of AISLES) {
    for (const s of [-1, 1]) glass(a + s * 0.78, 1.82, 0.36, 0.04, 2.35)
    kit.box(a, 2.35, 1.82, 1.9, 0.1, 0.08, frame, { surface: 'metal' })
    glass(a, -3.82, 1.9, 0.04, 2.35)
    for (let z = -3.8; z <= 1.8; z += 1.12) kit.box(a, 2.38, z, 1.9, 0.04, 0.05, frame, { surface: 'metal' })
    panes.push([a, 2.4, -1, 1.9, 0.015, 5.6])
  }

  // Thin servers, all alike. Each rack's lights are gathered to blink together.
  const leds: { x: number; y: number; z: number; face: number; color: number; phase: number }[] = []
  const rack = (x: number, z: number, face: number, job: boolean) => {
    const front = x + face * 0.45
    for (const s of [-0.3, 0.3]) kit.box(x, 0, z + s, 0.9, 2.2, 0.025, rackColor, { surface: 'metal' })
    // The back: a pale perforated door with a tidy cable run and a few lights, since the main aisle looks at it.
    const back = x - face * 0.42
    kit.box(back, 0, z, 0.03, 2.2, 0.58, 0x7b8894, { surface: 'satin' })
    for (let y = 0.16; y < 2.05; y += 0.06) kit.box(back - face * 0.017, y, z - 0.07, 0.004, 0.028, 0.36, 0x2a343d)
    for (const [dz, c] of [[0.17, blue], [0.2, 0xf2c230], [0.23, 0xdfe5ea]]) kit.box(back - face * 0.02, 0.12, z + dz, 0.012, 1.98, 0.018, c, { surface: 'satin' })
    for (let y = 0.3; y < 2; y += 0.34) if (rng() < 0.7) leds.push({ x: back - face * 0.021, y, z: z - 0.19, face: -face, color: green, phase: rng() * 100 })
    for (const y of [0, 2.16]) kit.box(x, y, z, 0.9, 0.05, 0.62, rackColor, { surface: 'metal' })
    for (let y = 0.1; y < 2.1; y += 0.075) {
      // A job's rack leaves room at eye height for its own screen and drives.
      if (job && y > 0.9 && y < 1.75) continue
      kit.box(front - face * 0.2, y, z, 0.38, 0.06, 0.55, 0xc4ccd3, { surface: 'metal', jitter: 0.04 })
      kit.box(front - face * 0.008, y + 0.015, z + 0.08, 0.004, 0.03, 0.3, 0x3a434c)
      if (rng() < 0.8) leds.push({ x: front - face * 0.003, y: y + 0.03, z: z - 0.21, face, color: rng() < 0.75 ? green : blue, phase: rng() * 100 })
    }
  }
  ROWS.forEach((row, r) => {
    SLOTS.forEach((z, i) => rack(row.x, z, row.face, jobs.some((j) => HOME[j.id][0] === r && HOME[j.id][1] === i)))
    // A tidy tray over each row, with its cables in straight coloured runs.
    for (const s of [-0.17, 0.17]) kit.box(row.x + s, 2.72, -1.2, 0.025, 0.06, 5.4, frame, { surface: 'metal' })
    for (let z = -3.8; z < 1.4; z += 0.3) kit.box(row.x, 2.72, z, 0.34, 0.015, 0.03, frame, { surface: 'metal' })
    ;[blue, 0xf2c230, 0xdfe5ea].forEach((c, k) => kit.box(row.x - 0.09 + k * 0.09, 2.75, -1.2, 0.05, 0.035, 5.4, c, { surface: 'satin' }))
    for (const z of [-3.2, -1.2, 0.8]) kit.box(row.x, 2.78, z, 0.02, 0.82, 0.02, frame, { surface: 'metal' })
  })

  // Cooling along the back wall.
  for (const x of [-4.8, -2.3, 2.7, 5.2]) {
    kit.box(x, 0, -4.6, 1.5, 2.1, 0.55, white, { surface: 'satin' })
    for (let i = 0; i < 12; i++) kit.box(x, 0.2 + i * 0.07, -4.31, 1.3, 0.025, 0.012, 0x5b6a76, { surface: 'metal' })
    kit.box(x - 0.45, 1.6, -4.32, 0.34, 0.2, 0.012, 0x17222c, { surface: 'satin' })
    kit.box(x - 0.45, 1.67, -4.31, 0.16, 0.05, 0.004, blue, { surface: 'glow' })
  }
  securityCamera(scene, security.camera.x, security.camera.y, security.camera.z, 0).set(true)
  kit.box(security.camera.x, 2.97, -4.82, 0.16, 0.06, 0.4, frame, { surface: 'metal' })

  // The control room: glass on two sides with a doorway from the entrance, a desk under three screens.
  glass(3.2, 4.5, 0.04, 1.9)
  glass(3.2, 8, 0.04, 2)
  glass(5.6, 3.55, 4.7, 0.04)
  // Its door opens to anyone for now; badges can decide once the hall has premises on the site model.
  slidingDoor(scene, 3.2, 6.22, 1.55, () => true)
  kit.box(6.3, 0.72, 4.25, 2.6, 0.05, 0.8, 0xd5dce2, { surface: 'satin' })
  for (const x of [5.1, 7.5]) kit.box(x, 0, 4.25, 0.07, 0.72, 0.7, rackColor, { surface: 'metal' })
  for (const x of [5.75, 6.85]) {
    kit.box(x, 0.77, 4.1, 0.2, 0.02, 0.16, rackColor, { surface: 'metal' })
    kit.box(x, 0.79, 4.08, 0.04, 0.22, 0.03, rackColor, { surface: 'metal' })
    kit.box(x, 0.95, 4.1, 0.86, 0.5, 0.03, 0x10151b, { surface: 'satin' })
    kit.box(x, 0.77, 4.45, 0.46, 0.018, 0.16, 0x232b33, { surface: 'satin' })
  }
  chair(scene, 5.6, 5.2, Math.PI - 0.3)
  chair(scene, 7.1, 5.4, Math.PI + 0.5)
  stops.push([5.6, 5.2, 0.45, 0.45], [7.1, 5.4, 0.45, 0.45])
  // A plain bench to wait on by the entrance.
  kit.box(-5.6, 0.42, 8.45, 2, 0.08, 0.5, 0x2f7ea8, { surface: 'satin' })
  for (const x of [-6.45, -4.75]) kit.box(x, 0, 8.45, 0.08, 0.42, 0.44, frame, { surface: 'metal' })

  // Light: long cool strips, evenly spaced.
  for (const [x, z, power] of [[-3.45, -1, 20], [0.2, -2.4, 22], [0.2, 1.4, 22], [3.85, -1, 20], [-3.6, 6.2, 22], [0.2, 6.2, 20], [5.6, 5.6, 18]]) {
    kit.box(x, 3.5, z, 0.22, 0.04, 2.2, 0xffffff, { surface: 'glow', power: 1.4 })
    const light = new THREE.PointLight(0xe4f2ff, power, 11, 1.6)
    light.position.set(x, 3.1, z)
    scene.add(light)
  }
  scene.add(new THREE.HemisphereLight(0xf2f8ff, 0x8b939b, 1.15))

  // Each job's rack front: a screen, a beacon on top, a strip of drive lights and one of fan lights.
  const fronts = jobs.map((job) => {
    const [r, i] = HOME[job.id], row = ROWS[r], z = SLOTS[i], turn = (row.face * Math.PI) / 2
    const at = kit.at(row.x, 0, z, turn)
    at.box(0, 1.24, 0.41, 0.56, 0.48, 0.06, 0x11161c, { surface: 'satin' })
    for (let k = 0; k < 5; k++) at.box(-0.22 + k * 0.11, 0.93, 0.37, 0.095, 0.28, 0.14, 0x59646f, { surface: 'metal' })
    return { job, at, turn }
  })
  kit.build(scene, false)

  const barrier = (list: [number, number, number, number, number, number][], material: THREE.Material) => {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, list.length)
    const m = new THREE.Matrix4()
    list.forEach(([x, y, z, w, h, d], i) => mesh.setMatrixAt(i, m.makeScale(w, h, d).setPosition(x, y + h / 2, z)))
    mesh.userData.seeThrough = true
    mesh.computeBoundingSphere()
    scene.add(mesh)
    return mesh
  }
  barrier(panes, new THREE.MeshStandardMaterial({ color: 0xbfe3f5, transparent: true, opacity: 0.13, roughness: 0.1, metalness: 0.3, depthWrite: false }))
  barrier(stops.map(([x, z, w, d]) => [x, 0, z, w, 1, d]), new THREE.MeshBasicMaterial()).visible = false

  flat(1.9, 0.3, screenMaterial(sign('SERVER FLOOR · UBUNTU', '#1d5d85', '#f2f9ff', 1216, 192, 82), 0.95), door.x, 2.85, door.z + 0.06)
  AISLES.forEach((a, i) => flat(0.9, 0.2, screenMaterial(sign(`AISLE ${'AB'[i]}`, '#e8f4fb', '#1d5d85', 450, 100, 62), 0.95), a, 2.65, 1.87))
  flat(2.2, 0.3, screenMaterial(sign('HOSTING HALL · SIMULATED BUILDING', '#e8edf1', '#24343f', 1320, 180, 66), 0.9), -3.6, 2.6, 8.91, Math.PI)
  flat(1.3, 0.24, screenMaterial(sign('CONTROL ROOM', '#1d5d85', '#f2f9ff', 640, 118, 66), 0.95), 5.6, 2.75, 3.6)

  const ledMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.018, 0.012), new THREE.MeshBasicMaterial(), leds.length)
  const m = new THREE.Matrix4(), tint = new THREE.Color()
  leds.forEach((l, i) => {
    ledMesh.setMatrixAt(i, m.makeRotationY((l.face * Math.PI) / 2).setPosition(l.x, l.y, l.z))
    ledMesh.setColorAt(i, tint.set(l.color))
  })
  scene.add(ledMesh)

  let shown: Record<string, Shown> = {}
  const changing = fronts.map(({ job, at, turn }) => {
    const screen = painted(560, 440, (g) => draw(g, job, shown[job.id] ?? { look: 'idle', line: '' }))
    const put = (w: number, h: number, material: THREE.Material, x: number, y: number, z: number) => panel(scene, w, h, material, at.point(x, y, z), turn)
    put(0.52, 0.41, screenMaterial(screen.texture, 0.95), 0, 1.48, 0.445)
    const lamp = (w: number, h: number, x: number, y: number, z: number) => {
      const material = new THREE.MeshBasicMaterial({ color: off })
      put(w, h, material, x, y, z)
      return material
    }
    const beacon = new THREE.MeshBasicMaterial({ color: off })
    const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.07, 0.09, 8), beacon)
    dome.position.copy(at.point(0, 2.26, 0.32))
    scene.add(dome)
    const drives = Array.from({ length: 5 }, (_, i) => lamp(0.05, 0.02, -0.22 + i * 0.11, 1.15, 0.443))
    const fans = Array.from({ length: 4 }, (_, i) => lamp(0.11, 0.014, -0.195 + i * 0.13, 1.21, 0.443))
    return { job, paint: screen.paint, beacon, drives, fans }
  })

  function draw(g: CanvasRenderingContext2D, job: Job, s: Shown) {
    g.fillStyle = { idle: '#10222f', broken: '#33230c', healthy: '#0d2b1e' }[s.look]
    g.fillRect(0, 0, 560, 440)
    g.textBaseline = 'top'
    g.fillStyle = '#eef3f6'
    g.font = '700 84px "Source Sans 3 Variable", sans-serif'
    g.fillText(job.server, 30, 22)
    g.fillStyle = INK[s.look]
    g.font = '700 58px "Source Sans 3 Variable", sans-serif'
    g.fillText(STATE[s.look], 30, 128)
    g.fillStyle = '#d5dee5'
    g.font = '500 42px "Source Sans 3 Variable", sans-serif'
    let line = '', y = 224
    for (const word of (s.line || job.title).split(' ')) {
      if (line && g.measureText(`${line} ${word}`).width > 500) { g.fillText(line, 30, y); line = word; y += 52 } else line = line ? `${line} ${word}` : word
      if (y > 372) return
    }
    g.fillText(line, 30, y)
  }

  // The control room's two screens: the job board, and the plan of the floor with a mark where each job's server is.
  const board = painted(860, 500, (g) => {
    g.fillStyle = '#0f1f2b'
    g.fillRect(0, 0, 860, 500)
    g.textBaseline = 'top'
    g.fillStyle = '#eef3f6'
    g.font = '700 52px "Source Sans 3 Variable", sans-serif'
    g.fillText('SERVERS WITH A TICKET', 36, 30)
    jobs.forEach((job, i) => {
      const look = shown[job.id]?.look ?? 'idle'
      g.fillStyle = INK[look]
      g.font = '700 56px "Source Sans 3 Variable", sans-serif'
      g.fillText(job.server, 36, 140 + i * 110)
      g.fillText(STATE[look], 360, 140 + i * 110)
    })
  })
  const plan = painted(860, 500, (g) => {
    g.fillStyle = '#0f1f2b'
    g.fillRect(0, 0, 860, 500)
    ROWS.forEach((row, r) => SLOTS.forEach((_, i) => {
      const job = jobs.find((j) => HOME[j.id][0] === r && HOME[j.id][1] === i)
      g.fillStyle = job ? `#${COLOR[shown[job.id]?.look ?? 'idle'].toString(16).padStart(6, '0')}` : '#3d5568'
      g.fillRect(430 + row.x * 70 - 26, 40 + i * 52, 52, 44)
    }))
    g.fillStyle = '#8fc3ee'
    g.font = '700 34px "Source Sans 3 Variable", sans-serif'
    g.fillText('A', 188, 484)
    g.fillText('B', 690, 484)
  })
  flat(0.82, 0.47, screenMaterial(board.texture, 0.92), 5.75, 1.2, 4.12)
  flat(0.82, 0.47, screenMaterial(plan.texture, 0.92), 6.85, 1.2, 4.12)

  const spots: Spot[] = [
    ...fronts.map(({ job, at }): Spot => {
      const p = at.point(0, 1.45, 0.45)
      return { kind: 'job', id: job.id, name: `${job.server}: ${job.title}`, at: [p.x, p.y, p.z], box: [0.12, 1, 0.56] }
    }),
    { kind: 'desk', name: 'Control desk', at: [6.3, 1.2, 4.14], box: [2.1, 0.56, 0.14] },
  ]

  return {
    spots,
    set(next: Record<string, Shown>) {
      shown = next
      board.paint()
      plan.paint()
      for (const c of changing) c.paint()
    },
    tick(now: number) {
      const t = now / 1000
      for (let i = 0; i < leds.length; i++) ledMesh.setColorAt(i, tint.set(Math.sin(t * 4 + leds[i].phase) > -0.5 ? leds[i].color : off))
      if (ledMesh.instanceColor) ledMesh.instanceColor.needsUpdate = true
      for (const c of changing) {
        const look = shown[c.job.id]?.look ?? 'idle'
        c.beacon.color.set(look !== 'broken' || Math.sin(t * 5) > -0.3 ? COLOR[look] : off)
        // The disk job's drives sit amber; the busy process drives its drive and fan lights hard.
        const full = look === 'broken' && c.job.id === 'disk-deleted-log', busy = look === 'broken' && c.job.id === 'process-runaway'
        c.drives.forEach((m, i) => m.color.set(full ? amber : Math.sin(t * (busy ? 23 : 3) + i * 2.1) > -0.2 ? green : off))
        c.fans.forEach((m, i) => m.color.set(busy ? (Math.sin(t * 18 - i * 1.4) > 0 ? red : off) : blue))
      }
    },
  }
}
