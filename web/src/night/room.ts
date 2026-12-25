import * as THREE from 'three'
import { Kit, panel, random } from './kit'
import { FLOOR } from './floor'
import { glass } from './outside'

/** The shell of the floor: slab, floors, walls with windows, the glass partitions and the ceiling. */
const { x: X, back: B, front: F, height: H, partition: P, wing: W } = FLOOR

export type Side = 'back' | 'left' | 'right' | 'front'
export type Walls = Record<Side | 'ceiling', THREE.Group>

type Opening = { at: number; width: number; sill: number; head: number }

export const windows: Record<Side, Opening[]> = {
  back: [{ at: -5.9, width: 2.5, sill: 0.95, head: 2.75 }, { at: -0.55, width: 2.3, sill: 0.95, head: 2.75 }],
  left: [{ at: -2.55, width: 2.4, sill: 0.95, head: 2.75 }, { at: 2.0, width: 2.4, sill: 0.95, head: 2.75 }],
  right: [],
  front: [{ at: -3.4, width: 2.5, sill: 0.5, head: 2.75 }],
}

export function buildRoom(scene: THREE.Scene, kit: Kit, time: { value: number }, floor = 0) {
  const rng = random(31)
  // Concrete slab under the whole floor.
  kit.box(0, -0.45, (B + F) / 2, X * 2 + 0.5, 0.4, F - B + 0.5, 0x3b3d3c, { jitter: 0.05 })

  // Office floorboards, laid in courses with staggered joints.
  const boards = [
    [0x5a4130, 0x644834, 0x503a2b, 0x6b4f38], [0x8a6d4a, 0x93764f, 0x7d6343, 0x9b805a],
    [0x3f2f26, 0x4a382c, 0x372921, 0x513d30], [0x5c5650, 0x66605a, 0x534e49, 0x6e6861],
    [0x6e3f2c, 0x7a4732, 0x623725, 0x854f38], [0xa68a62, 0xb0946b, 0x9a7f59, 0xbb9f75],
    [0x3a3c40, 0x44464a, 0x313337, 0x4b4d52], [0x5a4a30, 0x665438, 0x4f4129, 0x705c3e],
  ][floor]
  for (let z = B; z < W - 0.01; z += 0.22) {
    let x = -X - rng() * 1.2
    while (x < P - 0.01) {
      const length = 0.9 + rng() * 1.5
      const from = Math.max(x, -X), to = Math.min(x + length, P)
      if (to - from > 0.05) kit.box((from + to) / 2, -0.05, z + 0.11, to - from - 0.012, 0.05, 0.208, boards[Math.floor(rng() * boards.length)], { surface: 'satin', jitter: 0.16 })
      x += length
    }
  }

  // Raised floor in the server room, with a few vented tiles in front of the racks.
  const tile = 0.66
  for (let ix = 0; P + ix * tile < X - 0.05; ix++) {
    for (let iz = 0; B + iz * tile < F - 0.05; iz++) {
      const w = Math.min(tile, X - (P + ix * tile)), d = Math.min(tile, F - (B + iz * tile))
      const cx = P + ix * tile + w / 2, cz = B + iz * tile + d / 2
      kit.box(cx, -0.05, cz, w - 0.016, 0.05, d - 0.016, 0x555d63, { surface: 'satin', jitter: 0.09 })
      if (cz > -0.55 && cz < 0.2 && cx > 2.4 && cx < 6.8 && w > 0.6) {
        for (let a = 0; a < 7; a++) for (let b = 0; b < 7; b++) kit.box(cx - 0.21 + a * 0.07, -0.004, cz - 0.21 + b * 0.07, 0.038, 0.006, 0.038, 0x14171a)
      }
    }
  }
  // A yellow line marks the clear space in front of the racks.
  for (let x = 2.2; x < 7.1; x += 0.3) kit.box(x, 0.002, 0.42, 0.18, 0.004, 0.05, 0xa88a2c)

  // Reception has large stone tiles and a runner from the lift.
  for (let ix = 0; -X + ix * 0.9 < P - 0.05; ix++) {
    for (let iz = 0; W + iz * 0.8 < F - 0.05; iz++) {
      const w = Math.min(0.9, P - (-X + ix * 0.9)), d = Math.min(0.8, F - (W + iz * 0.8))
      kit.box(-X + ix * 0.9 + w / 2, -0.05, W + iz * 0.8 + d / 2, w - 0.012, 0.05, d - 0.012, (ix + iz) % 2 ? 0x6d6a62 : 0x625f59, { surface: 'satin', jitter: 0.07 })
    }
  }
  for (let i = 0; i < 30; i++) kit.box(-7.7 + i * 0.2, 0.001, 7.4, 0.198, 0.01, 1.3, i % 7 === 3 ? 0x6b4a3a : 0x3c2f36, { jitter: 0.12 })

  const walls = { ceiling: ceiling() } as Walls
  scene.add(walls.ceiling)
  for (const side of ['back', 'left', 'right', 'front'] as Side[]) {
    const upper = new THREE.Group()
    walls[side] = upper
    scene.add(upper)
    // The east wing draws this wall itself, with its door.
    if (side !== 'right') wall(upper, kit, side, time)
  }

  // Glass partition with a slid-open door.
  const frame = 0x23282b
  const pane = new THREE.MeshPhysicalMaterial({ color: 0x9fc0c8, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide })
  const bays: [number, number][] = [[-5.4, -3.9], [-3.9, -2.4], [-2.4, -0.9], [-0.9, 0.6], [2.4, 3.9], [3.9, 5.4]]
  for (const [from, to] of bays) {
    const mid = (from + to) / 2
    for (const z of [from, to]) kit.box(P, 0, z, 0.08, 2.5, 0.06, frame, { surface: 'metal' })
    kit.box(P, 0, mid, 0.1, 0.1, to - from, frame, { surface: 'metal' })
    kit.box(P, 2.46, mid, 0.1, 0.09, to - from, frame, { surface: 'metal' })
    kit.box(P, 1.05, mid, 0.05, 0.035, to - from, frame, { surface: 'metal' })
    const glazing = panel(scene, to - from - 0.06, 2.36, pane, new THREE.Vector3(P, 1.28, mid), Math.PI / 2)
    glazing.userData.glass = true
  }
  // Door, slid behind the next bay, and its track.
  kit.box(P, 2.55, 1.9, 0.08, 0.07, 3.6, frame, { surface: 'metal' })
  for (const z of [2.45, 3.75]) kit.box(P + 0.11, 0.02, z, 0.05, 2.42, 0.07, frame, { surface: 'metal' })
  kit.box(P + 0.11, 0.02, 3.1, 0.05, 0.08, 1.35, frame, { surface: 'metal' })
  kit.box(P + 0.11, 2.38, 3.1, 0.05, 0.07, 1.35, frame, { surface: 'metal' })
  panel(scene, 1.3, 2.3, pane, new THREE.Vector3(P + 0.11, 1.23, 3.1), Math.PI / 2).userData.glass = true

  /** A run of glazing along x or z, on thin posts, for the walls inside the building. */
  const glazed = (along: 'x' | 'z', at: number, from: number, to: number) => {
    const bays = Math.max(1, Math.round((to - from) / 1.5))
    const step = (to - from) / bays
    const put = (u: number, y: number, w: number, h: number, d: number) =>
      along === 'x' ? kit.box(u, y, at, w, h, d, frame, { surface: 'metal' }) : kit.box(at, y, u, d, h, w, frame, { surface: 'metal' })
    for (let i = 0; i <= bays; i++) put(from + i * step, 0, 0.06, 2.5, 0.08)
    for (let i = 0; i < bays; i++) {
      const mid = from + (i + 0.5) * step
      for (const [y, h] of [[0, 0.1], [1.05, 0.035], [2.46, 0.09]]) put(mid, y, step, h, 0.07)
      panel(scene, step - 0.06, 2.36, pane, along === 'x' ? new THREE.Vector3(mid, 1.28, at) : new THREE.Vector3(at, 1.28, mid), along === 'x' ? 0 : Math.PI / 2).userData.glass = true
    }
  }
  // Between the working floor and the front rooms, leaving a door into each.
  glazed('x', W, -X + 0.02, -2.75)
  glazed('x', W, -1.25, P)
  glazed('x', W, P, 2.35)
  glazed('x', W, 3.85, X - 0.02)
  glazed('z', P, W, F - 0.02)
  kit.box(P + 0.16, 0.95, 2.56, 0.03, 0.34, 0.035, 0x9aa0a4, { surface: 'metal' })
  // Card reader by the door.
  kit.box(P - 0.06, 1.15, 0.66, 0.05, 0.2, 0.11, 0x15181a, { surface: 'satin' })
  kit.box(P - 0.089, 1.3, 0.66, 0.006, 0.014, 0.03, 0x5dd68a, { surface: 'glow', power: 2.5 })

  return walls
}

/** A ceiling with flush light fittings, shown only while the camera is inside. */
function ceiling() {
  const kit = new Kit()
  kit.box(0, H + 0.09, (B + F) / 2, X * 2 + 0.5, 0.08, F - B + 0.5, 0x596166)
  for (let x = -X + 2; x < X; x += 3) {
    kit.box(x, H + 0.03, (B + F) / 2, 0.09, 0.07, F - B, 0x434a4f)
  }
  for (let x = -6; x <= 6; x += 3) for (const z of [-3, 1, 7.4]) {
    kit.box(x + 0.5, H + 0.05, z, 1.1, 0.045, 0.32, 0x8793a0, { surface: 'glow', power: 0.55 })
  }
  // The walls carry on above the glass and the doorways, so each room is closed.
  kit.box(P, 2.5, (B + F) / 2, 0.14, H - 2.5, F - B, 0x3b433f)
  kit.box(0, 2.5, W, X * 2, H - 2.5, 0.14, 0x3b433f)
  const group = new THREE.Group()
  kit.build(group, false)
  group.visible = false
  return group
}

/** One outer wall. The part above the skirting is its own group, hidden while the camera is behind it. */
function wall(upper: THREE.Group, stub: Kit, side: Side, time: { value: number }) {
  const kit = new Kit()
  const along = side === 'back' || side === 'front'
  const thick = 0.24
  const inward = side === 'back' || side === 'left' ? 1 : -1
  const line = side === 'back' ? B - thick / 2 : side === 'front' ? F + thick / 2 : -inward * (X + thick / 2)
  const [start, end] = along ? [-X - thick, X + thick] : [B - thick, F + thick]
  // Puts a box on the wall: u runs along it, depth is measured into the room from its centre line.
  const put = (target: Kit, u: number, y: number, w: number, h: number, d: number, color: number, depth = 0, options = {}) => {
    const across = line + inward * depth
    if (along) target.box(u, y, across, w, h, d, color, options)
    else target.box(across, y, u, d, h, w, color, options)
  }
  // The server room has darker, cooler paint than the office.
  const paint = (u: number) => (side === 'right' || (along && u > P) ? 0x333b44 : 0x4a524b)
  const openings = windows[side]
  const cuts = [start, end, ...openings.flatMap((o) => [o.at - o.width / 2, o.at + o.width / 2])]
  if (along) cuts.push(P)
  cuts.sort((a, b) => a - b)

  for (let i = 0; i < cuts.length - 1; i++) {
    const from = cuts[i], to = cuts[i + 1], mid = (from + to) / 2, w = to - from
    if (w < 0.01) continue
    const opening = openings.find((o) => mid > o.at - o.width / 2 && mid < o.at + o.width / 2)
    put(stub, mid, 0, w, 0.34, thick, paint(mid))
    put(stub, mid, 0, w, 0.11, 0.03, 0x1d211e, thick / 2 + 0.012)
    if (opening) {
      put(kit, mid, 0.34, w, opening.sill - 0.34, thick, paint(mid))
      put(kit, mid, opening.head, w, H - opening.head, thick, paint(mid))
    } else put(kit, mid, 0.34, w, H - 0.34, thick, paint(mid))
    // Coping along the top of the wall.
    put(kit, mid, H, w, 0.09, thick + 0.08, 0x777a72)
  }

  const frame = 0x22272a
  for (const o of openings) {
    const height = o.head - o.sill
    put(kit, o.at, o.sill - 0.06, o.width + 0.14, 0.07, thick + 0.14, 0x84786a, 0.03, { surface: 'satin' })
    for (const u of [o.at - o.width / 2, o.at, o.at + o.width / 2]) put(kit, u, o.sill, 0.065, height, 0.09, frame, 0, { surface: 'metal' })
    for (const y of [o.sill, o.sill + height * 0.68, o.head - 0.06]) put(kit, o.at, y, o.width, 0.055, 0.085, frame, 0, { surface: 'metal' })
    const pane = panel(upper, o.width - 0.06, height - 0.04, glass(time, o.width, height),
      along ? new THREE.Vector3(o.at, o.sill + height / 2, line) : new THREE.Vector3(line, o.sill + height / 2, o.at),
      along ? 0 : Math.PI / 2)
    pane.userData.glass = true
    pane.userData.window = true
  }
  if (openings.length) {
    // Radiators under the windows.
    for (const o of openings.filter((o) => o.sill > 0.7)) {
      for (let u = o.at - 0.8; u <= o.at + 0.81; u += 0.085) put(kit, u, 0.16, 0.055, 0.52, 0.07, 0x9b9e98, thick / 2 + 0.07, { surface: 'satin' })
      put(kit, o.at, 0.64, 1.72, 0.045, 0.1, 0x9b9e98, thick / 2 + 0.07, { surface: 'satin' })
    }
  }
  kit.build(upper)
}
