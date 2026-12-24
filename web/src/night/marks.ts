import * as THREE from 'three'

/**
 * Small dots over what can be used: the nearest few that are in reach of the eye. Nothing shows through walls, as each
 * is only drawn once it has been seen to be in sight. The ticket's server has an amber diamond, so it is told apart by
 * shape as well as colour. Easter eggs have none. Two draws of a few points, the same on every quality level.
 */
export type Marks = 'dots' | 'outline' | 'off'
export const marksKey = 'veyralabs.night.marks'

export const marksChoice = (): Marks => {
  const kept = localStorage.getItem(marksKey)
  return kept === 'outline' || kept === 'off' ? kept : 'dots'
}

export type Markable = { id: string; at: THREE.Vector3; size: THREE.Vector3; ticket: boolean }

const MOST = 6, NEAR = 3.5, FAR = 5.5

function shape(draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const c = canvas.getContext('2d')!
  c.fillStyle = '#fff'
  c.shadowColor = '#fff'
  c.shadowBlur = 12
  c.beginPath()
  draw(c)
  c.fill()
  return new THREE.CanvasTexture(canvas)
}

export function buildMarks(scene: THREE.Scene, sight: (ray: THREE.Ray, distance: number) => boolean) {
  const layer = (color: number, size: number, map: THREE.Texture) => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOST * 3), 3))
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MOST * 4), 4))
    const points = new THREE.Points(geometry, new THREE.PointsMaterial({
      color, size, map, sizeAttenuation: false, vertexColors: true, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    }))
    points.frustumCulled = false
    points.renderOrder = 10
    geometry.setDrawRange(0, 0)
    scene.add(points)
    return points
  }
  const plain = layer(0xedf2fb, 11, shape((c) => c.arc(32, 32, 16, 0, Math.PI * 2)))
  const ticket = layer(0xefb85f, 17, shape((c) => { c.moveTo(32, 8); c.lineTo(56, 32); c.lineTo(32, 56); c.lineTo(8, 32) }))
  const ray = new THREE.Ray(), ahead = new THREE.Vector3(), to = new THREE.Vector3()

  return {
    hide() {
      plain.geometry.setDrawRange(0, 0)
      ticket.geometry.setDrawRange(0, 0)
    },
    /** `seen` says what is nearest first; `aimed` has the E prompt instead of a dot. */
    update(camera: THREE.Camera, things: Markable[], aimed: string | undefined) {
      camera.getWorldDirection(ahead)
      const near = things
        .map((thing) => ({ thing, far: to.copy(thing.at).sub(camera.position).length() }))
        .filter(({ thing, far }) => thing.id !== aimed && far < (thing.ticket ? FAR + 2 : FAR) && to.copy(thing.at).sub(camera.position).dot(ahead) > far * 0.5)
        .sort((a, b) => Number(b.thing.ticket) - Number(a.thing.ticket) || a.far - b.far)
      const count = [0, 0]
      for (const { thing, far } of near) {
        if (count[0] + count[1] >= MOST) break
        ray.origin.copy(camera.position)
        ray.direction.copy(thing.at).sub(camera.position).normalize()
        // The front of the thing, not its middle, which its own case would hide.
        const front = Math.max(0.05, far - Math.min(thing.size.x, thing.size.z) / 2 - 0.02)
        if (!sight(ray, front)) continue
        const which = thing.ticket ? 1 : 0, points = which ? ticket : plain
        ray.at(front, to)
        points.geometry.attributes.position.setXYZ(count[which], to.x, to.y, to.z)
        points.geometry.attributes.color.setXYZW(count[which], 1, 1, 1, 0.85 * THREE.MathUtils.clamp((FAR - far) / (FAR - NEAR), thing.ticket ? 0.6 : 0, 1))
        count[which]++
      }
      for (const [which, points] of [plain, ticket].entries()) {
        points.geometry.setDrawRange(0, count[which])
        points.geometry.attributes.position.needsUpdate = points.geometry.attributes.color.needsUpdate = true
      }
    },
  }
}
