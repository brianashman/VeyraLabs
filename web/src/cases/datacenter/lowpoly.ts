/**
 * The things seen close up or operated, in real low-poly shapes: a few sides, angled parts, one flat-shaded material
 * per colour. Large fixed things (walls, racks, desks) stay boxes, and no object mixes the two.
 */
import * as THREE from 'three'

const materials = new Map<number, THREE.MeshStandardMaterial>()
export function paint(color: number) {
  let m = materials.get(color)
  if (!m) materials.set(color, (m = new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.15, flatShading: true })))
  return m
}

const add = (into: THREE.Object3D, geometry: THREE.BufferGeometry, color: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
  const mesh = new THREE.Mesh(geometry, paint(color))
  mesh.position.set(x, y, z)
  mesh.rotation.set(rx, ry, rz)
  into.add(mesh)
  return mesh
}
const tube = (top: number, bottom: number, height: number, sides = 8) => new THREE.CylinderGeometry(top, bottom, height, sides)
const group = (into: THREE.Object3D, x: number, y: number, z: number, turn: number) => {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  g.rotation.y = turn
  into.add(g)
  return g
}

const dark = 0x2b3440, metal = 0xaab4bd, seat = 0x2f7ea8

/** A chair on five castors, its back towards -z. */
export function chair(into: THREE.Object3D, x: number, z: number, turn: number) {
  const g = group(into, x, 0, z, turn)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    add(g, tube(0.018, 0.026, 0.28, 5), dark, Math.sin(a) * 0.14, 0.085, Math.cos(a) * 0.14, Math.PI / 2 - 0.12, a)
    add(g, tube(0.032, 0.032, 0.03), dark, Math.sin(a) * 0.27, 0.032, Math.cos(a) * 0.27, 0, a, Math.PI / 2)
  }
  add(g, tube(0.028, 0.038, 0.36), metal, 0, 0.27, 0)
  add(g, tube(0.25, 0.22, 0.08, 8), seat, 0, 0.49, 0, 0, Math.PI / 8)
  add(g, tube(0.022, 0.022, 0.32, 6), dark, 0, 0.66, -0.23, -0.14)
  add(g, tube(0.23, 0.2, 0.06, 8), seat, 0, 0.93, -0.27, Math.PI / 2 - 0.14)
}

/** A ceiling camera on a short stalk, looking towards +z and down. */
export function camera(into: THREE.Object3D, x: number, y: number, z: number, turn: number) {
  const g = group(into, x, y, z, turn)
  add(g, tube(0.07, 0.09, 0.04), metal, 0, 0.2, 0)
  add(g, tube(0.018, 0.018, 0.18, 6), metal, 0, 0.09, 0)
  const head = group(g, 0, 0, 0.02, 0)
  head.rotation.x = 0.42
  add(head, tube(0.075, 0.085, 0.24, 8), 0xe8edf1, 0, 0, 0.06, Math.PI / 2)
  add(head, tube(0.055, 0.065, 0.04, 8), dark, 0, 0, 0.195, Math.PI / 2)
  add(head, tube(0.028, 0.028, 0.015, 8), 0x0b1016, 0, 0, 0.22, Math.PI / 2)
}

/** A card reader on a wall or post, facing +z. Its lamp is returned, so access control can colour it. */
export function reader(into: THREE.Object3D, x: number, y: number, z: number, turn: number) {
  const g = group(into, x, y, z, turn)
  add(g, tube(0.075, 0.085, 0.045, 6), dark, 0, 0, 0.022, Math.PI / 2)
  add(g, tube(0.038, 0.038, 0.012, 6), metal, 0, -0.012, 0.05, Math.PI / 2)
  const lamp: THREE.Mesh<THREE.BufferGeometry, THREE.Material> = add(g, tube(0.012, 0.012, 0.012, 6), 0x000000, 0, 0.048, 0.048, Math.PI / 2)
  const material = new THREE.MeshBasicMaterial({ color: 0xe0453a })
  lamp.material = material
  return material
}

/** A bar handle, upright, standing off a door that faces +z. */
export function handle(into: THREE.Object3D, x: number, y: number, z: number, turn: number) {
  const g = group(into, x, y, z, turn)
  add(g, tube(0.018, 0.018, 0.34, 8), metal, 0, 0, 0.05)
  for (const s of [-0.13, 0.13]) add(g, tube(0.012, 0.012, 0.05, 6), metal, 0, s, 0.025, Math.PI / 2)
}
