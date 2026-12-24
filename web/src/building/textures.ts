import * as THREE from 'three'
import { random } from '../night/kit'

function canvas(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  paint(c.getContext('2d')!)
  const texture = new THREE.CanvasTexture(c)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

export type Look = 'done' | 'begun' | 'new'
export const variants = 2

/** What stands in a room, taken from the name of its topic. */
export type Motif = 'desk' | 'rack' | 'network' | 'clock' | 'lock' | 'disk' | 'gear' | 'shield' | 'books'

export function motif(group: string): Motif {
  const g = group.toLowerCase()
  if (/network|dns|firewall|port|address|ssh|remote/.test(g)) return 'network'
  if (/schedul|timer|cron|time/.test(g)) return 'clock'
  if (/permission|user|authent|account|selinux|access|group/.test(g)) return 'lock'
  if (/storage|disk|lvm|backup|file/.test(g)) return 'disk'
  if (/investigat|tuning|security|detect/.test(g)) return 'shield'
  if (/service|process|boot|package|dnf|shell|script/.test(g)) return 'gear'
  if (/server|linux|windows|rocky|web|log/.test(g)) return 'rack'
  return 'desk'
}

/** The thing on the right of the room, in a box 22 wide and 40 high that stands on the floor line at y 0. */
function prop(g: CanvasRenderingContext2D, kind: Motif, dark: string, bright: string) {
  const fill = (x: number, y: number, w: number, h: number, colour = dark) => { g.fillStyle = colour; g.fillRect(x, y, w, h) }
  const stroke = (width: number) => { g.strokeStyle = dark; g.lineWidth = width; g.stroke() }
  const ring = (x: number, y: number, r: number, width: number) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); stroke(width) }
  const line = (...points: number[]) => { g.beginPath(); g.moveTo(points[0], points[1]); for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]); stroke(2) }
  if (kind === 'rack') {
    fill(3, -38, 17, 38)
    for (let y = -34; y < -4; y += 6) { fill(5, y, 13, 3, 'rgba(255,255,255,0.14)'); fill(15, y + 1, 2, 1.5, bright) }
  } else if (kind === 'network') {
    fill(2, -12, 20, 8)
    for (let x = 4; x < 20; x += 4) fill(x, -9, 2, 2, bright)
    line(5, -12, 5, -30, 18, -38); line(11, -12, 13, -26, 4, -40); line(17, -12, 19, -28, 12, -44)
  } else if (kind === 'clock') {
    ring(11, -33, 9, 3); line(11, -39, 11, -33, 16, -31)
  } else if (kind === 'lock') {
    ring(11.5, -27, 6, 3); fill(3, -26, 17, 16); fill(10, -21, 3, 6, bright)
  } else if (kind === 'disk') {
    for (const y of [-34, -23, -12]) { fill(3, y, 17, 9); fill(16, y + 3, 2, 2, bright) }
  } else if (kind === 'gear') {
    ring(9, -30, 6, 4); ring(17, -15, 4, 3)
    for (let a = 0; a < 8; a++) fill(9 + Math.cos(a * Math.PI / 4) * 9 - 1.5, -30 + Math.sin(a * Math.PI / 4) * 9 - 1.5, 3, 3)
  } else if (kind === 'shield') {
    g.fillStyle = dark; g.beginPath(); g.moveTo(3, -38); g.lineTo(20, -38); g.lineTo(20, -24); g.lineTo(11.5, -12); g.lineTo(3, -24); g.fill()
    fill(10, -34, 3, 15, bright)
  } else if (kind === 'books') {
    for (const y of [-38, -26, -14]) {
      fill(1, y + 10, 21, 2)
      for (let x = 2; x < 20; x += 4) fill(x, y + 1 + ((x + y) & 3), 3, 9 - ((x + y) & 3))
    }
  } else {
    fill(8, -16, 8, 16); fill(5, -22, 14, 8)
  }
}

/**
 * What is behind a pane: a lit room with its desk, a room with one desk lamp and the blind half down, or dark glass.
 * The difference is in the shape as well as the colour.
 */
export function windowTexture(look: Look, kind: Motif, variant: number) {
  const rng = random(31 + variant * 7)
  return canvas(64, 80, (g) => {
    const fill = (x: number, y: number, w: number, h: number, colour: string) => { g.fillStyle = colour; g.fillRect(x, y, w, h) }
    const sky = g.createLinearGradient(0, 0, 0, 80)
    const [top, bottom] = look === 'done' ? ['#fff0c4', '#d9a45a'] : look === 'begun' ? ['#8a4a12', '#e39436'] : ['#1a2740', '#0b1120']
    sky.addColorStop(0, top)
    sky.addColorStop(1, bottom)
    g.fillStyle = sky
    g.fillRect(0, 0, 64, 80)
    if (look === 'new') {
      // A slant of sky in the glass.
      g.fillStyle = 'rgba(140,170,220,0.10)'
      g.beginPath()
      g.moveTo(8 + variant * 6, 0); g.lineTo(30 + variant * 6, 0); g.lineTo(6 + variant * 4, 80); g.lineTo(0, 80); g.lineTo(0, 30)
      g.fill()
    } else {
      const dark = look === 'done' ? 'rgba(70,45,30,0.75)' : 'rgba(40,18,6,0.85)'
      // Desk and screen on the left, the topic's own thing on the right.
      fill(4, 62, 38, 4, dark)
      fill(8, 66, 3, 14, dark)
      fill(36, 66, 3, 14, dark)
      const at = 8 + Math.floor(rng() * 6) + variant * 2
      fill(at, 44, 20, 14, dark)
      fill(at + 8, 58, 4, 4, dark)
      fill(at + 2, 46, 16, 10, look === 'done' ? '#bfe0e8' : '#ffd08a')
      g.save()
      g.translate(39, 79)
      prop(g, kind, dark, look === 'done' ? '#fff4cf' : '#ffc46a')
      g.restore()
      // The blind.
      const drop = look === 'begun' ? 36 : 6 + variant * 3
      for (let y = 0; y < drop; y += 4) fill(0, y, 64, 3, look === 'done' ? 'rgba(150,105,60,0.55)' : 'rgba(60,28,8,0.8)')
    }
    if (look === 'new') {
      // The same thing, barely to be made out in the dark.
      g.save()
      g.translate(39, 79)
      prop(g, kind, 'rgba(120,145,195,0.22)', 'rgba(150,180,230,0.3)')
      g.restore()
    }
    // The frame and its one upright.
    g.strokeStyle = look === 'new' ? '#2c3952' : '#2a211c'
    g.lineWidth = 5
    g.strokeRect(1, 1, 62, 78)
    fill(31, 0, 2, 80, g.strokeStyle)
  })
}

/** A soft round light, added over what is behind it. */
export function glowTexture() {
  return canvas(64, 64, (g) => {
    const light = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    light.addColorStop(0, 'rgba(255,255,255,0.9)')
    light.addColorStop(0.45, 'rgba(255,255,255,0.28)')
    light.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = light
    g.fillRect(0, 0, 64, 64)
  })
}

export function signTexture(text: string, w: number, h: number, colour: string, back?: string) {
  return canvas(w, h, (g) => {
    if (back) { g.fillStyle = back; g.fillRect(0, 0, w, h) }
    g.fillStyle = colour
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = `700 ${Math.floor(h * 0.68)}px "Source Sans 3 Variable", "Source Sans 3", sans-serif`
    g.letterSpacing = `${Math.floor(h * 0.14)}px`
    g.fillText(text, w / 2, h / 2 + h * 0.04, w * 0.96)
  })
}

export function skyTexture() {
  return canvas(8, 256, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, 256)
    sky.addColorStop(0, '#04060d')
    sky.addColorStop(0.6, '#0b1224')
    sky.addColorStop(1, '#1d2a45')
    g.fillStyle = sky
    g.fillRect(0, 0, 8, 256)
  })
}
