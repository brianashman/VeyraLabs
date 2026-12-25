/**
 * The one cable of the 3D places: a smooth round lead with a socket and a plug at each end. It always runs from one
 * port to another, out of each plug along the way the port faces, and through any points it is led by.
 */
import * as THREE from 'three'
import { box, cable, fuse, m, plug } from '../cases/dataprops'

type V = [number, number, number]
/** A port: where its face is, and the unit direction it faces. */
export type Port = { at: V; out: V }

const paints = new Map<number, THREE.MeshStandardMaterial>()
const paint = (color: number) => {
  let made = paints.get(color)
  if (!made) paints.set(color, (made = new THREE.MeshStandardMaterial({ color, roughness: 0.6 })))
  return made
}
const along = (port: Port, far: number) => port.at.map((n, i) => n + port.out[i] * far) as V

/** One end: the socket, and the plug in it. */
function end(into: THREE.Object3D, port: Port, boot: THREE.Material) {
  const g = new THREE.Group()
  g.position.set(...port.at)
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...port.out))
  box(g, [0.022, 0.018, 0.006], m.rubber, 0, 0, -0.002)
  plug(g, 0, 0, 0, boot)
  into.add(g)
}

/** A cable from `from` to `to`. `thick` is its radius: 3 mm for a network lead, more for power. */
export function lead(into: THREE.Object3D, from: Port, to: Port, color: number, via: V[] = [], thick = 0.0032) {
  const g = new THREE.Group()
  // A cable bends out of the way: the placement engine does not treat it as something solid.
  g.userData.cable = true
  into.add(g)
  end(g, from, paint(color))
  end(g, to, paint(color))
  cable(g, [along(from, 0.028), along(from, 0.065), ...via, along(to, 0.065), along(to, 0.028)], paint(color), thick)
  return g
}

/** Joins the cables put in `group` into one piece for each colour, so a run of them costs little to draw. */
export function bundle(group: THREE.Group) {
  group.userData.cable = true
  const parts: THREE.Object3D[] = []
  group.updateMatrixWorld(true)
  group.traverse((o) => { if ((o as THREE.Mesh).isMesh) parts.push(o) })
  for (const part of parts) group.attach(part)
  for (const child of [...group.children]) if (!(child as THREE.Mesh).isMesh) group.remove(child)
  return fuse(group)
}

/**
 * A lead that lies along things: straight from corner to corner with small bends, so that it never cuts through the
 * desk or floor its corners are on. Corners are where its middle goes, a radius above what it rests on.
 */
export function run(into: THREE.Object3D, from: Port, to: Port, color: number, corners: V[] = [], thick = 0.0045) {
  const g = new THREE.Group()
  g.userData.cable = true
  into.add(g)
  end(g, from, paint(color))
  end(g, to, paint(color))
  const points = [along(from, 0.028), along(from, 0.05), ...corners, along(to, 0.05), along(to, 0.028)].map((p) => new THREE.Vector3(...p))
  const path = new THREE.CurvePath<THREE.Vector3>()
  let at = points[0]
  for (let i = 1; i < points.length - 1; i++) {
    const corner = points[i], bend = Math.min(0.03, corner.distanceTo(at) / 2, corner.distanceTo(points[i + 1]) / 2)
    const before = corner.clone().lerp(at, bend / (corner.distanceTo(at) || 1)), after = corner.clone().lerp(points[i + 1], bend / (corner.distanceTo(points[i + 1]) || 1))
    path.add(new THREE.LineCurve3(at, before))
    path.add(new THREE.QuadraticBezierCurve3(before, corner, after))
    at = after
  }
  path.add(new THREE.LineCurve3(at, points[points.length - 1]))
  g.add(new THREE.Mesh(new THREE.TubeGeometry(path, Math.ceil(path.getLength() / 0.02), thick, 5), paint(color)))
  return g
}
