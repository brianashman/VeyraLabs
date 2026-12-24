/**
 * The fixed parts of a room that every 3D place shares: windows with blinds, doors and their frames, the ceiling,
 * radiators, sockets, the extinguisher and the way out. Drawn with the box builder so they cost almost nothing.
 * What each part is was first sketched in a room kit made with Gemini and rebuilt here.
 */
import { cityWindow } from './cityWindow'
import * as THREE from 'three'
import { panel, random, type Kit } from '../night/kit'
import { painted, screenMaterial, sign } from '../night/textures'
import { view, type View } from './view'

const white = 0xf4f1e8, metal = 0x8b9197, dark = 0x2b3033

/** A window on the face of a wall, looking into the room along +z. `blind` is how far down it is drawn, 0 to 1. */
export function windowOn(kit: Kit, scene: THREE.Scene, at: { x: number; z: number; turn: number }, options: { view: View; seed: number; blind?: number; w?: number; h?: number; sill?: number; rain?: boolean; deep?: boolean }) {
  const { w = 1.6, h = 1.15, sill = 1.15, blind = 0 } = options
  const k = kit.at(at.x, 0, at.z, at.turn), top = sill + h
  if (options.deep) {
    const pane = cityWindow(w, h, true)
    pane.position.copy(k.point(0, sill + h / 2, 0.022))
    pane.rotation.y = at.turn
    scene.add(pane)
  } else panel(scene, w, h, screenMaterial(view(options.view, options.seed), 0.95), k.point(0, sill + h / 2, 0.022), at.turn)
  if (options.rain) rainOn(scene, w, h, k.point(0, sill + h / 2, 0.025), at.turn, options.seed)
  for (const u of [-w / 2 - 0.02, 0, w / 2 + 0.02]) k.box(u, sill - 0.03, 0.03, u ? 0.06 : 0.04, h + 0.08, 0.05, white, { surface: 'satin' })
  k.box(0, top, 0.035, w + 0.1, 0.06, 0.07, white, { surface: 'satin' })
  k.box(0, sill - 0.06, 0.07, w + 0.18, 0.04, 0.16, white, { surface: 'satin' })
  if (!blind) return
  k.box(0, top - 0.05, 0.085, w - 0.02, 0.05, 0.05, metal, { surface: 'metal' })
  const slats = Math.max(1, Math.round((blind * (h - 0.06)) / 0.055))
  for (let i = 0; i < slats; i++) k.box(0, top - 0.1 - i * 0.055, 0.085, w - 0.04, 0.046, 0.006, 0xd9ded9, { tilt: 0.5, jitter: 0.04 })
  for (const u of [-w * 0.34, w * 0.34]) k.box(u, top - 0.1 - slats * 0.055, 0.092, 0.006, slats * 0.055 + 0.05, 0.004, metal)
}

/** A shower on the pane: the day outside greyed, drops resting on the glass, and rain running down past them. */
function rainOn(scene: THREE.Scene, w: number, h: number, at: THREE.Vector3, turn: number, seed: number) {
  const chance = random(seed)
  const sheet = (wash: boolean) => painted(256, 256, (g) => {
    g.clearRect(0, 0, 256, 256)
    if (wash) {
      g.fillStyle = 'rgba(88, 106, 126, 0.34)'
      g.fillRect(0, 0, 256, 256)
      for (let i = 0; i < 130; i++) {
        const x = chance() * 256, y = chance() * 256, r = 0.7 + chance() * 1.6
        g.fillStyle = 'rgba(40, 52, 66, 0.3)'
        g.fillRect(x - r, y, r * 2, r * 1.4)
        g.fillStyle = 'rgba(235, 244, 255, 0.7)'
        g.fillRect(x - r * 0.6, y - r * 0.3, r * 1.2, r * 0.8)
      }
      return
    }
    g.lineWidth = 1.2
    for (let i = 0; i < 90; i++) {
      // Kept inside the picture from top to bottom, so it repeats without a seam.
      const long = 10 + chance() * 30, x = chance() * 256, y = chance() * (256 - long)
      const fall = g.createLinearGradient(0, y, 0, y + long)
      fall.addColorStop(0, 'rgba(235, 244, 255, 0)')
      fall.addColorStop(1, 'rgba(235, 244, 255, 0.65)')
      g.strokeStyle = fall
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x, y + long)
      g.stroke()
    }
  }).texture
  for (const [i, wash] of [true, false].entries()) {
    const map = sheet(wash)
    map.wrapT = THREE.RepeatWrapping
    const material = screenMaterial(map, 0.95)
    material.transparent = true
    material.depthWrite = false
    const pane = panel(scene, w, h, material, at.clone(), turn)
    // In front of the view, the streaks in front of the drops.
    pane.translateZ(i * 0.002)
    if (!wash) pane.onBeforeRender = () => { map.offset.y = (performance.now() / 1400 + seed * 0.13) % 1 }
  }
}

/** The lining and trim of a doorway `w` wide and `h` high, in a wall along x. */
export function doorFrame(kit: Kit, at: { x: number; z: number; turn?: number }, w = 1.4, h = 2.3, color = white) {
  const k = kit.at(at.x, 0, at.z, at.turn ?? 0)
  for (const u of [-w / 2 - 0.02, w / 2 + 0.02]) k.box(u, 0, 0, 0.07, h + 0.02, 0.2, color, { surface: 'satin' })
  k.box(0, h, 0, w + 0.11, 0.07, 0.2, color, { surface: 'satin' })
}

/** A door leaf hung at the origin and reaching along +x, with a lever handle on both faces. Turn it to open it. */
export function doorLeaf(kit: Kit, at: { x: number; z: number; turn?: number }, w = 1.3, h = 2.24, color = 0x9a7552) {
  const k = kit.at(at.x, 0, at.z, at.turn ?? 0)
  k.box(w / 2, 0.01, 0, w, h, 0.05, color, { surface: 'satin' })
  for (const s of [-1, 1]) {
    k.box(w - 0.12, 1.0, s * 0.045, 0.035, 0.035, 0.05, metal, { surface: 'metal' })
    k.box(w - 0.18, 1.005, s * 0.07, 0.14, 0.024, 0.02, metal, { surface: 'metal' })
  }
  for (const y of [0.3, h - 0.35]) k.box(0.005, y, 0, 0.02, 0.1, 0.064, metal, { surface: 'metal' })
}

/** The lines of a suspended ceiling under `y`, with one tile that has had water through it and an air vent. */
export function ceilingTiles(kit: Kit, [x1, z1, x2, z2]: [number, number, number, number], y: number, marks: { stain?: [number, number]; vent?: [number, number] } = {}) {
  const tile = 0.6, line = 0xbcb9ae
  for (let x = x1 + tile; x < x2; x += tile) kit.box(x, y - 0.006, (z1 + z2) / 2, 0.018, 0.006, z2 - z1, line)
  for (let z = z1 + tile; z < z2; z += tile) kit.box((x1 + x2) / 2, y - 0.006, z, x2 - x1, 0.006, 0.018, line)
  const middle = (v: number, from: number) => from + (Math.floor((v - from) / tile) + 0.5) * tile
  if (marks.stain) {
    const x = middle(marks.stain[0], x1), z = middle(marks.stain[1], z1)
    kit.box(x + 0.04, y - 0.004, z - 0.03, 0.34, 0.004, 0.3, 0xab9d7c, { turn: 0.5 })
    kit.box(x + 0.09, y - 0.005, z - 0.06, 0.16, 0.004, 0.14, 0x937f5c, { turn: 0.2 })
  }
  if (marks.vent) {
    const x = middle(marks.vent[0], x1), z = middle(marks.vent[1], z1)
    kit.box(x, y - 0.012, z, 0.5, 0.012, 0.5, 0xdcdfda, { surface: 'satin' })
    for (let i = 0; i < 6; i++) kit.box(x, y - 0.018, z - 0.17 + i * 0.068, 0.4, 0.008, 0.028, 0x5c6468, { surface: 'metal' })
  }
}

/** A panel radiator against a wall, facing +z. */
export function radiator(kit: Kit, at: { x: number; z: number; turn: number }, w = 1.1) {
  const k = kit.at(at.x, 0, at.z, at.turn)
  k.box(0, 0.14, 0.07, w, 0.56, 0.05, 0xe4e6e2, { surface: 'satin' })
  for (const u of [-w * 0.36, w * 0.36]) for (const y of [0.24, 0.58]) k.box(u, y, 0.022, 0.035, 0.035, 0.05, metal, { surface: 'metal' })
  for (let u = -w / 2 + 0.07; u < w / 2 - 0.03; u += 0.09) k.box(u, 0.17, 0.1, 0.028, 0.5, 0.016, 0xd3d7d2, { surface: 'satin' })
  k.box(w / 2 + 0.04, 0.02, 0.07, 0.025, 0.2, 0.025, metal, { surface: 'metal' })
  k.box(w / 2 + 0.04, 0.2, 0.07, 0.055, 0.07, 0.055, white, { surface: 'satin' })
}

/** Something small on a wall, facing +z. */
export function wallPart(kit: Kit, kind: 'power' | 'network' | 'switch' | 'alarm', at: { x: number; y: number; z: number; turn: number }) {
  const k = kit.at(at.x, at.y, at.z, at.turn)
  if (kind === 'alarm') {
    k.box(0, -0.055, 0.022, 0.11, 0.11, 0.044, 0xc0453a, { surface: 'satin' })
    k.box(0, -0.025, 0.047, 0.065, 0.05, 0.006, white)
    return
  }
  k.box(0, -0.045, 0.008, kind === 'switch' ? 0.09 : 0.14, 0.09, 0.016, 0xeceee9, { surface: 'satin' })
  if (kind === 'switch') k.box(0, -0.024, 0.019, 0.03, 0.048, 0.008, 0xd9d6cc)
  else for (const u of [-0.033, 0.033]) k.box(u, -0.016, 0.018, 0.03, 0.028, 0.004, kind === 'power' ? dark : u < 0 ? 0x2f6fb0 : 0xd9a52e)
}

const red = new THREE.MeshStandardMaterial({ color: 0xc0453a, roughness: 0.35 })
const black = new THREE.MeshStandardMaterial({ color: 0x23262a, roughness: 0.5 })

/** A fire extinguisher hung on a wall, facing +z: it is looked at closely, so it is round. */
export function extinguisher(kit: Kit, scene: THREE.Scene, at: { x: number; z: number; turn: number }) {
  const k = kit.at(at.x, 0, at.z, at.turn)
  k.box(0, 0.5, 0.01, 0.1, 0.34, 0.02, dark, { surface: 'metal' })
  const piece = (radius: number, top: number, height: number, y: number, material: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, radius, height, 12), material)
    mesh.position.copy(k.point(0, y + height / 2, 0.11))
    mesh.castShadow = true
    scene.add(mesh)
  }
  piece(0.085, 0.085, 0.44, 0.28, red)
  piece(0.085, 0.03, 0.06, 0.72, red)
  piece(0.022, 0.022, 0.06, 0.78, black)
  k.box(0.04, 0.84, 0.11, 0.13, 0.018, 0.03, dark, { surface: 'metal' })
  k.box(0.085, 0.45, 0.14, 0.022, 0.38, 0.022, dark)
  k.box(0, 0.45, 0.196, 0.1, 0.14, 0.004, white)
}

/** The lit sign over the way out. */
export function exitSign(kit: Kit, scene: THREE.Scene, at: { x: number; y: number; z: number; turn: number }) {
  const k = kit.at(at.x, at.y, at.z, at.turn)
  k.box(0, -0.09, 0.03, 0.46, 0.18, 0.05, white, { surface: 'satin' })
  panel(scene, 0.42, 0.15, screenMaterial(sign('WAY OUT', '#1f7a4a', '#f4f8f4', 336, 120, 62), 1.1), k.point(0, 0, 0.058), at.turn)
}
