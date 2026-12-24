/**
 * Door one and what works at it: the yard outside, the lorry backed up to the dock, the forklift, the dock light,
 * roll cages and wrapped pallets. The shapes are Gemini's loading bay props, redrawn as instanced boxes.
 */
import * as THREE from 'three'
import { Kit, type BoxOptions } from '../../night/kit'
import { painted } from '../../night/textures'

/** The doorway in the west wall, and how far below the warehouse floor the yard lies: a lorry's floor height. */
export const DOCK = { x: -7.07, z: 6.2, half: 1.2, high: 2.2, yard: -1.1 }

const dark = 0x2a3038, steel = 0x8b9197, silver = 0xc3c8cc, yellow = 0xd9a21f, white = 0xdfe2e0, rubber = 0x17191c, card = 0xa47c50, wood = 0x9c7a4c

/** Boxes by their middle, as the models were drawn; the builder itself takes the bottom. */
const middles = (kit: Kit) => (w: number, h: number, d: number, color: number, x: number, y: number, z: number, o: BoxOptions = {}) => kit.box(x, y - h / 2, z, w, h, d, color, o)
/** A wheel on an axle that runs along x. */
const wheel = (kit: Kit, x: number, y: number, z: number, r: number, wide: number) => {
  const box = middles(kit)
  box(r * 2, wide, r * 2, rubber, x, y, z, { shape: 'round', roll: Math.PI / 2 })
  box(r, wide + 0.02, r, silver, x, y, z, { shape: 'round', roll: Math.PI / 2, surface: 'metal' })
}

/** The yard, seen only through the door: tarmac, the dock face, a far wall and the morning sky over it. */
export function yard(kit: Kit) {
  const { x, z, half, yard: y } = DOCK
  kit.box((x - 19) / 2, y - 0.1, z, x + 19, 0.1, 11, 0x9a9da0, { jitter: 0.05 })
  for (const u of [-1.55, 1.55]) kit.box(-11.5, y, z + u, 8, 0.004, 0.1, yellow)
  kit.box(x + 0.02, y, z, 0.1, -y, half * 2 + 0.5, 0x8b8c86)
  for (const u of [-1.05, 1.05]) {
    kit.box(x - 0.09, -0.55, z + u, 0.14, 0.45, 0.24, rubber)
    kit.box(x - 0.09, -0.1, z + u, 0.15, 0.06, 0.26, yellow)
  }
  // The plate that bridges the gap, with its painted edges.
  kit.box(x + 0.09, -0.02, z, 0.34, 0.026, half * 2 - 0.1, 0x5d646b, { surface: 'metal' })
  for (const u of [-half + 0.09, half - 0.09]) kit.box(x + 0.09, 0.006, z + u, 0.34, 0.004, 0.08, yellow)
  // Across the yard: the next unit, its windows, and the sky above the roof line.
  kit.box(-19, y, z, 0.2, 2, 11, 0xc3c9cc)
  for (let i = -5; i <= 5; i++) kit.box(-18.89, -0.3, z + i * 0.95, 0.02, 0.45, 0.6, 0x49606f, { surface: 'satin' })
  kit.box(-19, y + 2, z, 0.18, 4.5, 11, 0xcfe4f5, { surface: 'glow', power: 0.95 })
  for (const u of [-5.5, 5.5]) {
    kit.box((x - 19) / 2, y, z + u, x + 19, 2, 0.15, 0xb4babd)
    kit.box((x - 19) / 2, y + 2, z + u, x + 19, 4.5, 0.14, 0xcfe4f5, { surface: 'glow', power: 0.95 })
  }
}

export function createLorry() {
  const g = new THREE.Group()
  const kit = new Kit(), box = middles(kit)
  const wide = 2.48, long = 5.4, high = 2.35, mid = -long / 2
  for (const z of [-0.46, 0.46]) box(6.8, 0.22, 0.14, dark, -3.6, -0.22, z)
  box(long, 0.08, wide, 0x6b543a, mid, -0.04, 0)
  box(long, 0.07, wide, white, mid, high + 0.035, 0)
  box(0.06, high, wide, white, -long + 0.03, high / 2, 0)
  for (const s of [-1, 1]) {
    box(long, high, 0.06, white, mid, high / 2, s * (wide / 2 - 0.03))
    for (const y of [0.72, 1.48]) box(long - 0.22, 0.08, 0.028, steel, mid, y, s * (wide / 2 - 0.076), { surface: 'metal' })
    box(long - 0.1, 0.22, 0.01, 0x3a70a8, mid, 0.55, s * (wide / 2 + 0.006))
    box(0.1, high + 0.15, 0.09, silver, -0.03, high / 2, s * (wide / 2 - 0.04), { surface: 'metal' })
    // The under-run bar hangs from the chassis on two brackets.
    box(0.1, 0.34, 0.08, dark, -0.06, -0.4, s * 0.46)
    box(0.04, 0.1, 0.24, 0xb83c3c, -0.01, -0.24, s * 0.9, { surface: 'glow', power: 1.2 })
    box(0.025, 0.42, 0.42, rubber, -1.3, -0.68, s * 0.92)
    wheel(kit, -1.85, -0.62, s * 1.04, 0.48, 0.28)
    wheel(kit, -6.25, -0.62, s * 1.04, 0.48, 0.28)
  }
  box(0.1, 0.1, wide, silver, -0.03, high + 0.025, 0, { surface: 'metal' })
  box(0.1, 0.1, wide, silver, -0.03, -0.09, 0, { surface: 'metal' })
  box(0.1, 0.14, 2.15, dark, -0.1, -0.56, 0)
  box(1.9, 1.6, 2.26, white, -6.45, 0.45, 0, { surface: 'satin' })
  kit.build(g, false)
  // The rear doors fold right back along the sides before it reaches the dock, and shut as it pulls away.
  const doors = [-1, 1].map((s) => {
    const pivot = new THREE.Group()
    pivot.position.set(0.01, 0, s * (wide / 2 + 0.02))
    const made = new Kit(), part = middles(made)
    part(0.05, high - 0.04, wide / 2 - 0.02, white, 0, high / 2, -s * (wide / 4), { surface: 'satin' })
    part(0.012, 0.16, wide / 2 - 0.08, 0x3a70a8, 0.03, 0.55, -s * (wide / 4))
    part(0.03, high - 0.2, 0.03, silver, 0.045, high / 2, -s * (wide / 2 - 0.16), { surface: 'metal' })
    made.build(pivot, false)
    g.add(pivot)
    return pivot
  })
  return {
    group: g,
    /** `out` is how far it stands from the dock, in metres. */
    at(out: number) {
      g.position.set(DOCK.x - 0.04 - out, 0, DOCK.z)
      const open = THREE.MathUtils.clamp((3 - out) / 1.4, 0, 1)
      doors.forEach((d, i) => { d.rotation.y = (i ? -1 : 1) * open * Math.PI * 1.49 })
    },
  }
}

/** The forks point along -z, and the driver sits facing that way. */
export function createForklift() {
  const g = new THREE.Group()
  const all = new Kit(), kit = all.at(0, 0, 0, Math.PI), box = middles(kit)
  box(1.12, 0.56, 1.52, yellow, 0, 0.52, -0.06, { surface: 'satin', shape: 'soft' })
  box(1.1, 0.82, 0.52, dark, 0, 0.65, -0.84, { shape: 'soft' })
  box(1.06, 0.14, 0.16, steel, 0, 0.28, -1.04, { surface: 'metal' })
  box(0.84, 0.06, 0.52, rubber, 0, 0.83, 0.3)
  box(0.46, 0.2, 0.44, dark, 0, 0.87, -0.18, { shape: 'soft' })
  box(0.46, 0.48, 0.1, dark, 0, 1.18, -0.42, { tilt: -0.12, shape: 'soft' })
  box(0.09, 0.66, 0.09, rubber, 0, 0.96, 0.44, { shape: 'round', tilt: -0.38 })
  box(0.34, 0.04, 0.34, rubber, 0, 1.3, 0.33, { shape: 'round', tilt: -0.38 })
  for (const x of [-0.48, 0.48]) {
    box(0.05, 1.24, 0.05, dark, x, 1.44, 0.5, { tilt: -0.12 })
    box(0.05, 1.06, 0.05, dark, x, 1.54, -0.68, { tilt: 0.08 })
    box(0.05, 0.05, 1.2, dark, x, 2.04, -0.06)
    box(0.1, 0.08, 0.08, 0xfff3d2, x, 1.72, 0.52, { surface: 'glow', power: 1.2 })
  }
  for (let i = 0; i < 4; i++) box(0.98, 0.03, 0.06, dark, 0, 2.05, -0.52 + i * 0.3)
  for (const x of [-0.28, 0.28]) box(0.09, 2.05, 0.11, dark, x, 1.22, 0.82, { surface: 'metal' })
  for (const y of [0.3, 2.22]) box(0.64, 0.09, 0.09, dark, 0, y, 0.82)
  box(0.084, 1.45, 0.084, silver, 0, 1.02, 0.77, { shape: 'round', surface: 'metal' })
  box(0.92, 0.34, 0.06, dark, 0, 0.3, 0.9)
  box(0.92, 0.42, 0.04, dark, 0, 0.66, 0.9)
  for (const x of [-0.26, 0.26]) {
    box(0.11, 0.46, 0.04, steel, x, 0.26, 0.945, { surface: 'metal' })
    box(0.11, 0.045, 1.12, steel, x, 0.042, 1.49, { surface: 'metal' })
  }
  for (const x of [-0.58, 0.58]) wheel(kit, x, 0.28, 0.52, 0.28, 0.18)
  for (const x of [-0.48, 0.48]) wheel(kit, x, 0.22, -0.78, 0.22, 0.15)
  all.build(g, false)
  const amber = new THREE.MeshBasicMaterial({ color: 0xffa21f, fog: false })
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.12, 10), amber)
  beacon.position.set(0, 2.13, 0.45)
  g.add(beacon)
  return { group: g, beacon(on: boolean, time: number) { amber.color.set(on && Math.sin(time * 8) > 0 ? 0xffc34a : 0x8a5a14) } }
}

/** The dock light beside door one: red until the lorry stands against the dock. */
export function dockLight(scene: THREE.Scene, kit: Kit, x: number, z: number) {
  kit.box(x, 0, z, 0.3, 0.03, 0.3, dark, { surface: 'metal' })
  kit.box(x, 0.03, z, 0.085, 2.8, 0.085, dark, { surface: 'metal', shape: 'round' })
  kit.box(x + 0.08, 2.17, z, 0.2, 0.62, 0.28, rubber, { surface: 'satin' })
  for (const y of [2.71, 2.45]) kit.box(x + 0.22, y, z, 0.12, 0.02, 0.22, rubber)
  kit.box(x + 0.04, 2.83, z, 0.04, 0.36, 0.56, white, { surface: 'satin' })
  const sign = painted(256, 160, (g, w, h) => {
    g.fillStyle = '#d8dde3'
    g.fillRect(0, 0, w, h)
    g.strokeStyle = '#3a70a8'
    g.lineWidth = 14
    g.strokeRect(7, 7, w - 14, h - 14)
    g.fillStyle = '#2a3038'
    g.font = '700 58px "Source Sans 3 Variable", sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('DOOR 1', w / 2, h / 2 + 4)
  })
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.33), new THREE.MeshBasicMaterial({ map: sign.texture, color: 0xd0d0d0 }))
  plate.position.set(x + 0.062, 3.01, z)
  plate.rotation.y = Math.PI / 2
  scene.add(plate)
  const lamps = [2.6, 2.34].map((y) => {
    const material = new THREE.MeshBasicMaterial({ fog: false })
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.03, 14), material)
    lamp.rotation.z = Math.PI / 2
    lamp.position.set(x + 0.19, y, z)
    scene.add(lamp)
    return material
  })
  return (go: boolean) => { lamps[0].color.set(go ? 0x3a1512 : 0xff3b2e); lamps[1].color.set(go ? 0x3dff7a : 0x12301c) }
}

export function rollCage(kit: Kit) {
  const box = middles(kit), w = 0.72, d = 0.82, h = 1.68, deck = 0.16
  box(w, 0.03, d, steel, 0, deck, 0, { surface: 'metal' })
  for (const x of [-w / 2 + 0.02, w / 2 - 0.02]) for (const z of [-d / 2 + 0.02, d / 2 - 0.02]) {
    box(0.028, h - deck, 0.028, silver, x, (h + deck) / 2, z, { surface: 'metal', shape: 'round' })
    wheel(kit, x * 0.85, 0.075, z * 0.85, 0.075, 0.042)
  }
  for (let i = 0; i < 4; i++) {
    const y = deck + 0.34 + i * 0.36
    for (const z of [-d / 2 + 0.02, d / 2 - 0.02]) box(w - 0.04, 0.02, 0.014, silver, 0, y, z, { surface: 'metal' })
    for (const x of [-w / 2 + 0.02, w / 2 - 0.02]) box(0.014, 0.02, d - 0.04, silver, x, y, 0, { surface: 'metal' })
  }
  for (const x of [-w / 2 + 0.02, w / 2 - 0.02]) box(0.025, 0.025, d, 0x3a70a8, x, h, 0)
  box(0.32, 0.24, 0.34, card, -0.14, 0.295, -0.14, { jitter: 0.2 })
  box(0.28, 0.2, 0.3, card, 0.16, 0.275, 0.08, { jitter: 0.3 })
  box(0.26, 0.22, 0.28, card, -0.12, 0.525, -0.12, { jitter: 0.3 })
}

/** A wooden pallet 1.2 by 0.8 with `high` layers of parcels, wrapped to the top of the stack. */
export function pallet(kit: Kit, wraps: THREE.Matrix4[], x: number, z: number, high: number, turn = 0) {
  const at = kit.at(x, 0, z, turn)
  for (const v of [-0.34, 0, 0.34]) {
    at.box(0, 0, v, 1.2, 0.022, 0.1, wood, { jitter: 0.2 })
    for (const u of [-0.52, 0, 0.52]) at.box(u, 0.022, v, 0.12, 0.088, 0.1, wood, { jitter: 0.25 })
  }
  for (let i = 0; i < 5; i++) at.box(0, 0.11, -0.32 + i * 0.16, 1.2, 0.024, 0.12, wood, { jitter: 0.2 })
  for (let layer = 0; layer < high; layer++) for (const u of [-0.28, 0.28]) for (const v of [-0.18, 0.18]) {
    at.box(u, 0.134 + layer * 0.3, v, 0.54, 0.3, 0.35, card, { jitter: 0.25 })
    if (v > 0) at.box(u + 0.08, 0.22 + layer * 0.3, 0.357, 0.18, 0.11, 0.004, 0xe6e2d4)
  }
  wraps.push(new THREE.Matrix4().compose(at.point(0, 0.134 + (high * 0.3) / 2, 0), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), new THREE.Vector3(1.13, high * 0.3 + 0.012, 0.745)))
}

/** Every pallet's stretch wrap at once. */
export function wrap(scene: THREE.Scene, wraps: THREE.Matrix4[]) {
  const film = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xe8eef4, transparent: true, opacity: 0.2, roughness: 0.18, metalness: 0.1, depthWrite: false }), wraps.length)
  wraps.forEach((m, i) => film.setMatrixAt(i, m))
  film.userData.seeThrough = true
  film.computeBoundingSphere()
  scene.add(film)
}
