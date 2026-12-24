/** What a job's rack shows on its front: a screen, a beacon on top and the lights under the screen. */
import * as THREE from 'three'
import { type Kit, panel } from '../../night/kit'
import { painted, screenMaterial } from '../../night/textures'
import type { Job, Look, Shown } from './jobs'

export const amber = 0xefa53a, green = 0x35c97a, red = 0xe0453a, blue = 0x3aa0ee, off = 0x26323c
export const COLOR: Record<Look, number> = { broken: amber, healthy: green }
export const INK: Record<Look, string> = { broken: '#ffc463', healthy: '#74e0a3' }
export const STATE: Record<Look, string> = { broken: 'NEEDS WORK', healthy: 'HEALTHY' }
export const FONT = '"Source Sans 3 Variable", sans-serif'

/** The rack's recess and drive sleds, drawn with the other boxes. `at` stands on the floor facing +z. */
export function jobRecess(at: Kit, inside = 0.6) {
  // A shelf from side to side holds the drives, which hold the screen.
  at.box(0, 0.91, 0.33, inside, 0.022, 0.22, 0x59646f, { surface: 'metal' })
  at.box(0, 1.21, 0.41, 0.56, 0.48, 0.06, 0x11161c, { surface: 'satin' })
  for (let k = 0; k < 5; k++) at.box(-0.22 + k * 0.11, 0.932, 0.37, 0.095, 0.28, 0.14, 0x59646f, { surface: 'metal' })
}

export const shownBy = (shown: Record<string, Shown>, job: Job): Shown => shown[job.id] ?? { look: 'broken', line: job.look }

/** The parts that change, added after the boxes are built. */
export function jobFront(scene: THREE.Scene, job: Job, at: Kit, turn: number) {
  let now: Shown = { look: 'broken', line: job.look }
  const screen = painted(560, 440, (g) => {
    g.fillStyle = now.look === 'broken' ? '#33230c' : '#0d2b1e'
    g.fillRect(0, 0, 560, 440)
    g.textBaseline = 'top'
    g.fillStyle = '#eef3f6'
    g.font = `700 84px ${FONT}`
    g.fillText(job.server, 30, 22)
    g.fillStyle = INK[now.look]
    g.font = `700 58px ${FONT}`
    g.fillText(STATE[now.look], 30, 128)
    g.fillStyle = '#d5dee5'
    g.font = `500 42px ${FONT}`
    let line = '', y = 224
    for (const word of now.line.split(' ')) {
      if (line && g.measureText(`${line} ${word}`).width > 500) { g.fillText(line, 30, y); line = word; y += 52 } else line = line ? `${line} ${word}` : word
      if (y > 372) return
    }
    g.fillText(line, 30, y)
  })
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
  return {
    spot: (): { at: [number, number, number]; box: [number, number, number] } => {
      const p = at.point(0, 1.45, 0.45), side = Math.abs(Math.sin(turn)) > 0.5
      return { at: [p.x, p.y, p.z], box: side ? [0.12, 1, 0.56] : [0.56, 1, 0.12] }
    },
    set(next: Shown) {
      now = next
      screen.paint()
    },
    tick(t: number) {
      beacon.color.set(now.look !== 'broken' || Math.sin(t * 5) > -0.3 ? COLOR[now.look] : off)
      // A full disk keeps its drives amber; the busy process works its drive and fan lights hard.
      const full = now.look === 'broken' && /disk|volume/.test(job.id), busy = now.look === 'broken' && job.id === 'process-runaway'
      drives.forEach((m, i) => m.color.set(full ? amber : Math.sin(t * (busy ? 23 : 3) + i * 2.1) > -0.2 ? green : off))
      fans.forEach((m, i) => m.color.set(busy ? (Math.sin(t * 18 - i * 1.4) > 0 ? red : off) : blue))
    },
  }
}
