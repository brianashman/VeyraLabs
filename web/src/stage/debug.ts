/**
 * Shows what the placement and the physics think, in development: ?debug=physics, or the ` key in a place.
 * Green: tops and fixed things. Amber: moving things. Blue: collision shapes. White: contacts. Red: problems.
 */
import * as THREE from 'three'
import { boundsOf, rotate, union, yawQ, add, type Bounds, type Part, type V3 } from './geom'
import type { Kind, Layout } from './layout'
import type { Physics } from './physics'

type Source = {
  layout: Layout
  things: () => { id: string; kind: Kind; bounds: Bounds; at: V3 }[]
  fixed: () => Part[]
  physics: () => Physics | undefined
}

export function debugView(scene: THREE.Scene, host: HTMLElement | undefined, source: Source) {
  const group = new THREE.Group()
  group.userData.loose = true
  scene.add(group)
  const lines = (color: number) => {
    const object = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.8 }))
    object.renderOrder = 10
    object.frustumCulled = false
    group.add(object)
    return object
  }
  const green = lines(0x46d17f), amber = lines(0xf2b63c), blue = lines(0x4d8fe0), red = lines(0xff4b4b)
  const dots = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xffffff, size: 0.02, depthTest: false }))
  dots.renderOrder = 11
  dots.frustumCulled = false
  group.add(dots)
  const set = (o: THREE.LineSegments | THREE.Points, at: ArrayLike<number>) => {
    o.geometry.dispose()
    o.geometry = new THREE.BufferGeometry()
    o.geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  }
  const edges = (out: number[], { min, max }: Bounds) => {
    const c = (i: number): V3 => [i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]]
    for (let i = 0; i < 8; i++) for (const bit of [1, 2, 4]) if (!(i & bit)) out.push(...c(i), ...c(i | bit))
  }
  /** A small cross where a thing's own origin is. */
  const anchor = (out: number[], [x, y, z]: V3) => out.push(x - 0.03, y, z, x + 0.03, y, z, x, y - 0.03, z, x, y + 0.03, z, x, y, z - 0.03, x, y, z + 0.03)

  const panel = host && document.createElement('pre')
  if (panel && host) {
    panel.className = 'pointer-events-none absolute left-2 top-2 max-h-[60%] max-w-md overflow-hidden rounded bg-black/70 p-2 text-xs text-white'
    host.append(panel)
  }
  let turn = 0

  return {
    update() {
      // Rebuilding the lines is slow, and nothing here needs more than a few times a second.
      if (turn++ % 6) return
      const things = source.things(), tops: number[] = [], moving: number[] = [], bad: number[] = []
      for (const s of source.layout.supports.values()) {
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => add(rotate([(u * s.w) / 2, 0.002, (v * s.d) / 2], yawQ(s.yaw)), s.at))
        corners.forEach((c, i) => tops.push(...c, ...corners[(i + 1) % 4]))
      }
      for (const p of source.fixed()) edges(tops, boundsOf(p))
      const faulty = new Set(source.layout.problems.map((p) => p.id))
      for (const t of things) {
        edges(faulty.has(t.id) ? bad : t.kind === 'dynamic' ? moving : tops, t.bounds)
        anchor(moving, t.at)
      }
      for (const id of faulty) {
        const placed = source.layout.placed.get(id)
        if (placed) edges(bad, union(placed.parts))
      }
      set(green, tops)
      set(amber, moving)
      set(red, bad)
      const physics = source.physics()
      if (physics) {
        set(blue, physics.lines())
        set(dots, physics.contacts().flat())
      }
      if (!panel) return
      const count = (kind: Kind) => things.filter((t) => t.kind === kind).length
      panel.textContent = [
        `moving ${count('dynamic')}   fixed or static boxes ${source.fixed().length}   tops ${source.layout.supports.size}`,
        physics ? (physics.busy() ? 'physics: awake' : 'physics: all asleep') : 'physics: loading or nothing to move',
        `problems ${source.layout.problems.length}   (R puts everything back)`,
        ...source.layout.problems.slice(0, 20).map((p) => `${p.id}: ${p.detail}`),
      ].join('\n')
    },
    dispose() {
      group.traverse((o) => { if (o instanceof THREE.LineSegments || o instanceof THREE.Points) { o.geometry.dispose(); (o.material as THREE.Material).dispose() } })
      scene.remove(group)
      panel?.remove()
    },
  }
}
