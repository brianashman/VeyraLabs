import * as THREE from 'three'
import { blind } from './blind'
import { companies } from './company'
import { FLOOR, type Cell, type Room, type Through } from './floor'
import { Kit, panel, random } from './kit'
import { glass } from './outside'
import { pick, type Draw, type Light } from './parts'
import { roomTemplates, type RoomTemplate } from './rooms'
import type { Walls } from './room'
import type { Led } from './servers'
import { Uses, type Use } from './use'
import { softDot } from './textures'

/**
 * The east wing: rooms picked and furnished afresh from the seed, so no two visits see the same ones. Rooms stand
 * front to back against the old outer wall and look east, with a corridor along the windows.
 */
const { x: X, east: E, back: B, front: F, height: H } = FLOOR
/** Where the passage from the main floor runs, at the front end. */
const PASSAGE = F - 1.3

export type Slot = { template: RoomTemplate; from: number; to: number }

/** Which rooms go in, back to front. Always one with servers, and never the same one twice. */
export function planWing(seed: number) {
  const rng = random(seed)
  const offered = roomTemplates.filter((t) => t.id !== 'reception' && t.depth <= 5)
  const slots: RoomTemplate[] = [pick(rng, offered.filter((t) => t.kind === 'servers'))]
  let used = slots[0].w
  while (true) {
    // The second room leaves space for a third.
    const room = PASSAGE - B - used - (slots.length === 1 ? 3.8 : 0)
    const fits = offered.filter((t) => t.w <= room && !slots.includes(t) && !(t.kind === 'servers' && slots.length > 1))
    if (!fits.length) break
    const next = pick(rng, fits)
    slots.splice(Math.floor(rng() * (slots.length + 1)), 0, next)
    used += next.w
  }
  // Floor left over is shared between the rooms.
  const spare = (PASSAGE - B - used) / slots.length
  let from = B
  return slots.map((template): Slot => {
    const slot = { template, from, to: from + template.w + spare }
    from = slot.to
    return slot
  })
}

export function buildAnnex(scene: THREE.Scene, kit: Kit, walls: Walls, seed: number, time: { value: number }, usable: Use[]) {
  const rng = random(seed ^ 0x2b1d)
  const leds: Led[] = []
  const views: Room[] = []
  /** Seen only from indoors or from the west, like the wall they hang on. */
  const hung = new THREE.Group()
  walls.right.add(hung)
  const east = new THREE.Group()
  scene.add(east)

  const plan = planWing(seed)
  const lines = [...plan.slice(1).map((s) => s.from), PASSAGE]
  shell(scene, kit, walls, hung, east, rng, time, lines)
  // Blinds for the windows onto the city.
  const shades = new Uses(usable)
  for (const at of [-3.6, -0.4, 2.8, 6]) blind(shades, kit.at(E - 0.09, 0, at, -Math.PI / 2), 2.2, 0.95, 2.75)
  shades.build(east)

  const firm = Math.floor(rng() * companies.length)
  plan.forEach(({ template, from, to }, i) => {
    const centre = (from + to) / 2
    // The back of the room stands at the face of the inner wall.
    const middle = X + 0.25 + template.depth / 2
    floor(kit, template, from, to, rng)

    const own = new Kit(new Map(), new THREE.Matrix4(), random(seed + i))
    const group = new THREE.Group()
    const lights: Light[] = []
    const draw: Draw = { kit: own, group, rng: random(seed * 7 + i), company: companies[(firm + i * 3) % companies.length], lights, leds }
    const moving = own.uses = new Uses(usable)
    template.build(draw, own.at(middle, 0, centre, Math.PI / 2))
    moving.build(group)

    const onWall = (x: number, y: number) => x < X + 0.39 && y > 0.5
    own.take(onWall).build(hung)
    own.build(group)
    for (const child of [...group.children]) if (child instanceof THREE.Mesh && !(child instanceof THREE.InstancedMesh) && onWall(child.position.x, child.position.y)) hung.add(child)
    scene.add(group)

    glow(scene, lights)
    // One light a room, baked so it costs nothing to draw; the rest are painted on the floor.
    const strongest = [...lights].sort((a, b) => b.power - a.power)[0]
    const real = new THREE.PointLight(strongest?.color ?? 0xffe6c4, 13, 8, 1.7)
    real.position.set(middle + 0.4, 2.55, centre)
    real.userData.bake = true
    scene.add(real)

    const view: Room['view'] = template.aisle === undefined
      ? { target: [middle - 0.4, 1, centre], around: Math.PI / 2 - 0.12, down: 1.27, distance: Math.min(4.8, E - 0.4 - middle), fov: 62 }
      : { target: [middle + template.aisle, 1.1, centre - 0.6], around: 0, down: 1.36, distance: (to - from) / 2 + 0.4, fov: 62 }
    views.push({ id: `wing-${template.id}`, name: template.name, view })
  })
  // For drawing only what can be seen: each room's floor, and the lines that can be seen through or walked through.
  const cells: Cell[] = [
    ...plan.map(({ template, from, to }) => ({ id: `wing-${template.id}`, minX: X, maxX: E - 1.4, minZ: from, maxZ: to })),
    { id: 'corridor', minX: E - 1.4, maxX: E, minZ: B, maxZ: PASSAGE }, { id: 'passage', minX: X, maxX: E, minZ: PASSAGE, maxZ: F },
  ]
  const through: Through[] = [{ a: 'closet', b: 'passage', from: [X, PASSAGE + 0.1], to: [X, F - 0.15] }, { a: 'corridor', b: 'passage', from: [E - 1.4, PASSAGE], to: [E, PASSAGE] }]
  plan.forEach(({ template, from, to }, i) => {
    const id = `wing-${template.id}`
    through.push({ a: id, b: 'corridor', from: [E - 1.4, from + 0.25], to: [E - 1.4, to - 0.25] })
    through.push({ a: id, b: i + 1 < plan.length ? `wing-${plan[i + 1].template.id}` : 'passage', from: [X, to], to: [E - 1.4, to] })
  })
  return { rooms: views, leds, east, cells, through }
}

/** Pools of light where lamps would fall, without the cost of a light each. */
const pools = new Map<number, THREE.MeshBasicMaterial>()
export function glow(scene: THREE.Scene, lights: Light[]) {
  const dot = softDot()
  for (const light of lights) {
    let material = pools.get(light.color)
    if (!material) pools.set(light.color, (material = new THREE.MeshBasicMaterial({ map: dot, color: light.color, transparent: true, opacity: 0.11, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })))
    const pool = panel(scene, light.reach * 0.6, light.reach * 0.6, material, new THREE.Vector3(light.at.x, 0.022, light.at.z), 0, -Math.PI / 2)
    pool.userData.glass = true
  }
}

function floor(kit: Kit, template: RoomTemplate, from: number, to: number, rng: () => number) {
  const style = template.floor ?? pick(rng, ['boards', 'boards', 'carpet', 'checks', 'concrete'] as const)
  const width = E - 1.4 - X
  const tiles = (size: number, colours: number[], surface: 'satin' | 'matte', jitter: number) => {
    const nx = Math.ceil(width / size), nz = Math.ceil((to - from) / size)
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const w = Math.min(size, width - i * size), d = Math.min(size, to - from - j * size)
      kit.box(X + i * size + w / 2, -0.05, from + j * size + d / 2, w - 0.012, 0.05, d - 0.012, colours[(i + j) % colours.length], { surface, jitter })
    }
  }
  if (style === 'tile') tiles(0.66, [0x555d63], 'satin', 0.09)
  else if (style === 'carpet') tiles(0.5, [pick(rng, [0x39433f, 0x3f3a44, 0x34414d, 0x4a3a34, 0x4a4a2f, 0x4d2f33, 0x2f4550, 0x55524c])], 'matte', 0.1)
  else if (style === 'checks') tiles(0.45, pick(rng, [[0x8f8b80, 0x3a3d3c], [0x7a5a48, 0x9a8d76], [0x4a5a60, 0x8a9294], [0x52634a, 0x9c9a82], [0x6a3f3a, 0xa89c8a], [0x2f3a52, 0x767c8c]]), 'satin', 0.04)
  else if (style === 'concrete') tiles(1.5, [0x56554f], 'matte', 0.07)
  else {
    const tones = pick(rng, [[0x5a4130, 0x644834, 0x503a2b], [0x8a6d4a, 0x93764f, 0x7d6343], [0x3f2f26, 0x4a382c, 0x372921], [0x6e3f2c, 0x7a4732, 0x623725], [0xa68a62, 0xb0946b, 0x9a7f59], [0x4c4e52, 0x565860, 0x43454a]])
    for (let x = X; x < X + width - 0.01; x += 0.22) {
      let z = from - rng()
      while (z < to - 0.01) {
        const length = 0.9 + rng() * 1.5
        const a = Math.max(z, from), b = Math.min(z + length, to)
        if (b - a > 0.05) kit.box(x + 0.11, -0.05, (a + b) / 2, 0.208, 0.05, b - a - 0.012, pick(rng, tones), { surface: 'satin', jitter: 0.16 })
        z += length
      }
    }
  }
}

/** Slab, walls, windows, partitions and ceiling of the wing. */
function shell(scene: THREE.Scene, kit: Kit, walls: Walls, hung: THREE.Group, east: THREE.Group, rng: () => number, time: { value: number }, dividers: number[]) {
  const length = F - B, middle = (B + F) / 2, wide = E - X
  const paint = pick(rng, [0x4a524b, 0x333b44, 0x57493f, 0x3f4a55, 0x55524a, 0x4a3f4d, 0x2f4a4a, 0x5a3f3a, 0x6a665c, 0x34402f, 0x2e3450, 0x5c4e34])
  const frame = 0x23282b
  kit.box(X + wide / 2 + 0.25, -0.45, middle, wide, 0.4, length + 0.5, 0x3b3d3c, { jitter: 0.05 })
  // The floors below, so the wing does not hang in the air.
  kit.box(X + wide / 2, -15, middle, wide - 0.2, 14.55, length - 0.2, 0x14181d)
  for (let level = 1; level <= 4; level++) kit.box(X + wide / 2 + 0.15, -0.5 - level * 3.1, middle, wide + 0.15, 0.5, length + 0.3, 0x30322f)
  // Corridor and passage.
  for (let z = B; z < F - 0.01; z += 0.9) kit.box(E - 0.7, -0.05, z + Math.min(0.9, F - z) / 2, 1.39, 0.05, Math.min(0.9, F - z) - 0.012, 0x625f59, { surface: 'satin', jitter: 0.08 })
  for (let x = X; x < E - 1.41; x += 0.9) kit.box(x + Math.min(0.9, E - 1.4 - x) / 2, -0.05, PASSAGE + 0.65, Math.min(0.9, E - 1.4 - x) - 0.012, 0.05, 1.29, 0x6d6a62, { surface: 'satin', jitter: 0.08 })

  // The old outer wall, now inside: whole, but for a door off the front rooms.
  const inner = new Kit()
  const door: [number, number] = [PASSAGE + 0.1, F - 0.15]
  for (const [a, b] of [[B, door[0]], [door[1], F]]) {
    kit.box(X + 0.12, 0, (a + b) / 2, 0.22, 0.34, b - a, paint)
    inner.box(X + 0.12, 0.34, (a + b) / 2, 0.22, H - 0.34, b - a, paint)
    inner.box(X + 0.12, H, (a + b) / 2, 0.3, 0.09, b - a, 0x777a72)
  }
  inner.box(X + 0.12, 2.35, (door[0] + door[1]) / 2, 0.22, H - 2.35, door[1] - door[0], paint)
  inner.build(hung)

  // Glass between the rooms, with a way through at the corridor end.
  const pane = new THREE.MeshPhysicalMaterial({ color: 0x9fc0c8, roughness: 0.06, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide })
  const divider = (z: number) => {
    const end = E - 2.3
    for (let x = X + 0.3; x <= end + 0.01; x += (end - X - 0.3) / 3) kit.box(x, 0, z, 0.06, 2.5, 0.08, frame, { surface: 'metal' })
    for (const [y, h] of [[0, 0.1], [1.05, 0.035], [2.46, 0.09]]) kit.box((X + 0.3 + end) / 2, y, z, end - X - 0.3, h, 0.07, frame, { surface: 'metal' })
    panel(scene, end - X - 0.36, 2.36, pane, new THREE.Vector3((X + 0.3 + end) / 2, 1.28, z)).userData.glass = true
  }
  dividers.forEach(divider)

  // The new outer wall, with windows onto the city.
  const outer = new Kit()
  const thick = 0.24, line = E + thick / 2
  const openings: number[] = [-3.6, -0.4, 2.8, 6]
  let from = B - thick
  for (const at of [...openings, Infinity]) {
    const to = Math.min(F + thick, at - 1.1)
    kit.box(line, 0, (from + to) / 2, thick, 0.34, to - from, paint)
    outer.box(line, 0.34, (from + to) / 2, thick, H - 0.34, to - from, paint)
    if (at === Infinity) break
    kit.box(line, 0, at, thick, 0.34, 2.2, paint)
    outer.box(line, 0.34, at, thick, 0.61, 2.2, paint)
    outer.box(line, 2.75, at, thick, H - 2.75, 2.2, paint)
    for (const u of [-1.1, 0, 1.1]) outer.box(line, 0.95, at + u, 0.09, 1.8, 0.065, frame, { surface: 'metal' })
    for (const y of [0.95, 2.18, 2.69]) outer.box(line, y, at, 0.085, 0.055, 2.2, frame, { surface: 'metal' })
    outer.box(line - 0.03, 0.89, at, thick + 0.14, 0.07, 2.34, 0x84786a, { surface: 'satin' })
    panel(east, 2.14, 1.76, glass(time, 2.2, 1.8), new THREE.Vector3(line, 1.85, at), Math.PI / 2).userData.glass = true
    from = at + 1.1
  }
  outer.box(line, H, middle, thick + 0.08, 0.09, length + 2 * thick, 0x777a72)
  outer.build(east)

  // The back and front walls carry on, and hide with the ones they extend.
  for (const [side, z] of [['back', B - thick / 2], ['front', F + thick / 2]] as const) {
    const end = new Kit()
    kit.box(X + wide / 2 + thick, 0, z, wide, 0.34, thick, paint)
    end.box(X + wide / 2 + thick, 0.34, z, wide, H - 0.34, thick, paint)
    end.box(X + wide / 2 + thick, H, z, wide, 0.09, thick + 0.08, 0x777a72)
    end.build(walls[side])
  }

  const lid = new Kit()
  lid.box(X + wide / 2 + 0.25, H + 0.09, middle, wide, 0.08, length + 0.5, 0x2b3033)
  for (let z = B + 1.5; z < F; z += 3) lid.box(E - 0.7, H + 0.05, z, 0.3, 0.045, 1.1, 0x3a4044, { surface: 'metal' })
  // Walls above the glass between the rooms, and each room's doorway onto the corridor.
  for (const z of dividers) {
    lid.box((X + E - 1.4) / 2, 2.5, z, E - 1.4 - X, H - 2.5, 0.14, paint)
    kit.box(E - 1.4, 0, z, 0.14, 2.5, 0.5, paint)
  }
  lid.box(E - 1.4, 2.5, (B + PASSAGE) / 2, 0.14, H - 2.5, PASSAGE - B, paint)
  lid.build(walls.ceiling, false)
}
