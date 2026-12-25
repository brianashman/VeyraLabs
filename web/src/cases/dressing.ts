/**
 * What makes a box room read as a built one: painted block walls with their grime, shade where surfaces meet, and
 * pipes that turn corners. All of it sits on or against what is already there.
 */
import * as THREE from 'three'
import { type Kit, panel, random } from '../night/kit'
import { painted } from '../night/textures'

/** Block work seen from the front, `TILE` metres wide and `height` tall: paint to hand height, joints, damp and scuffs. */
export function blockWall(height: number, look: { upper: string; lower: string; band: string; joint: string }, seed = 5) {
  const TILE = 2.4, px = 320, rng = random(seed)
  return painted(TILE * px, Math.round(height * px), (g, w, h) => {
    const y = (metres: number) => h - metres * px
    g.fillStyle = look.upper
    g.fillRect(0, 0, w, h)
    g.fillStyle = look.lower
    g.fillRect(0, y(1.05), w, 1.05 * px)
    // Each block a little its own shade, in staggered courses.
    for (let row = 0; row * 0.2 < height; row++) for (let i = -1; i < TILE / 0.4; i++) {
      const bx = (i * 0.4 + (row % 2) * 0.2) * px, by = y((row + 1) * 0.2)
      g.fillStyle = rng() < 0.5 ? `rgba(0,0,0,${rng() * 0.09})` : `rgba(255,240,215,${rng() * 0.05})`
      g.fillRect(bx, by, 0.4 * px, 0.2 * px)
      g.fillStyle = look.joint
      g.fillRect(bx, by, 0.4 * px, 3)
      g.fillRect(bx, by, 3, 0.2 * px)
    }
    g.fillStyle = look.band
    g.fillRect(0, y(1.09), w, 0.05 * px)
    // Pitting, then damp that has run down from the top and crept up from the floor, then scuffs at trolley height.
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = rng() < 0.6 ? 'rgba(0,0,0,0.16)' : 'rgba(255,235,200,0.1)'
      g.fillRect(rng() * w, rng() * h, 2 + rng() * 3, 2 + rng() * 3)
    }
    const stain = (x: number, top: number, wide: number, long: number, dark: number) => {
      const fade = g.createLinearGradient(0, top, 0, top + long)
      fade.addColorStop(0, `rgba(30,22,10,${dark})`)
      fade.addColorStop(1, 'rgba(30,22,10,0)')
      g.fillStyle = fade
      g.fillRect(x, top, wide, long)
    }
    for (let i = 0; i < 9; i++) stain(rng() * w, 0, 6 + rng() * 26, (0.3 + rng() * 1.1) * px, 0.22)
    for (let i = 0; i < 12; i++) {
      const x = rng() * w, r = (0.08 + rng() * 0.25) * px
      const blot = g.createRadialGradient(x, h, 0, x, h, r)
      blot.addColorStop(0, 'rgba(20,16,8,0.42)')
      blot.addColorStop(1, 'rgba(20,16,8,0)')
      g.fillStyle = blot
      g.fillRect(x - r, h - r, r * 2, r)
    }
    g.strokeStyle = 'rgba(15,12,8,0.35)'
    for (let i = 0; i < 40; i++) {
      const x = rng() * w, at = y(0.15 + rng() * 0.6)
      g.lineWidth = 1 + rng() * 3
      g.beginPath()
      g.moveTo(x, at)
      g.lineTo(x + 20 + rng() * 120, at + rng() * 10 - 5)
      g.stroke()
    }
  }).texture
}

/** A face of a wall from one floor point to another; it looks to the left of that walk, seen from above. */
export function face(into: THREE.Object3D, texture: THREE.Texture, height: number, x1: number, z1: number, x2: number, z2: number, bottom = 0) {
  const long = Math.hypot(x2 - x1, z2 - z1)
  const geometry = new THREE.PlaneGeometry(long, height - bottom)
  // The picture repeats by its own width, so blocks stay the same size on a short wall and a long one.
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * long) / 2.4, (bottom + uv.getY(i) * (height - bottom)) / height)
  texture.wrapS = THREE.RepeatWrapping
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: texture, roughness: 0.95 }))
  mesh.userData.wall = true // Painted wall, not writing.
  mesh.position.set((x1 + x2) / 2, (height + bottom) / 2, (z1 + z2) / 2)
  mesh.rotation.y = Math.atan2(-(z2 - z1), x2 - x1)
  into.add(mesh)
}

let gradient: THREE.Texture | undefined
function shadeMaterial(strength: number) {
  gradient ??= painted(4, 64, (g) => {
    const fade = g.createLinearGradient(0, 64, 0, 0)
    fade.addColorStop(0, 'rgba(0,0,0,1)')
    fade.addColorStop(0.35, 'rgba(0,0,0,0.45)')
    fade.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = fade
    g.fillRect(0, 0, 4, 64)
  }).texture
  return new THREE.MeshBasicMaterial({ map: gradient, transparent: true, opacity: strength, depthWrite: false })
}

/** The dark that gathers along the foot and head of a wall face, and on the floor in front of it. */
export function corners(into: THREE.Object3D, height: number, x1: number, z1: number, x2: number, z2: number, strength = 0.55) {
  const long = Math.hypot(x2 - x1, z2 - z1), turn = Math.atan2(-(z2 - z1), x2 - x1)
  // Out from the wall, into the room.
  const nx = Math.sin(turn), nz = Math.cos(turn), x = (x1 + x2) / 2, z = (z1 + z2) / 2
  const reach = 0.34, material = shadeMaterial(strength)
  panel(into, long, reach, material, new THREE.Vector3(x + nx * 0.004, reach / 2, z + nz * 0.004), turn)
  panel(into, long, reach, material, new THREE.Vector3(x + nx * 0.004, height - reach / 2, z + nz * 0.004), turn).rotateZ(Math.PI)
  const floor = panel(into, long, reach, material, new THREE.Vector3(x + nx * reach / 2, 0.005, z + nz * reach / 2), turn)
  floor.rotation.set(-Math.PI / 2, turn, 0, 'YXZ')
}

/**
 * A pipe along straight runs through the given points, with a collar at every end and bend. Drawn as boxes, so any
 * number of them costs a draw call.
 */
export function pipe(kit: Kit, points: [number, number, number][], r: number, color: number) {
  const along = (a: [number, number, number], b: [number, number, number], size: number, c: number, long?: number) => {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], n = Math.hypot(d[0], d[1], d[2])
    const l = long ?? n
    const at = long === undefined ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2] : a
    // A twelve-sided post stands along y; tipped over, it follows the run.
    const flat = Math.hypot(d[0], d[2]) > 1e-4
    kit.box(at[0], at[1] - l / 2, at[2], size, l, size, c, { shape: 'round', surface: 'satin', tilt: flat ? Math.atan2(Math.hypot(d[0], d[2]), d[1]) : 0, turn: flat ? Math.atan2(d[0], d[2]) : 0 })
  }
  for (let i = 0; i + 1 < points.length; i++) along(points[i], points[i + 1], r * 2, color)
  points.forEach((p, i) => {
    const other = points[i + 1] ?? points[i - 1]
    along(p, other, r * 2.7, 0x55504a, 0.05)
  })
}
