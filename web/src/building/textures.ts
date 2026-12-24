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
export const variants = 4

/**
 * What is behind a pane: a lit room with its desk, a room with one desk lamp and the blind half down, or dark glass.
 * The difference is in the shape as well as the colour.
 */
export function windowTexture(look: Look, variant: number) {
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
      // Desk, screen and one thing that differs from room to room.
      fill(4, 62, 56, 4, dark)
      fill(8, 66, 3, 14, dark)
      fill(53, 66, 3, 14, dark)
      const at = 12 + Math.floor(rng() * 16)
      fill(at, 44, 22, 14, dark)
      fill(at + 9, 58, 4, 4, dark)
      fill(at + 2, 46, 18, 10, look === 'done' ? '#bfe0e8' : '#ffd08a')
      if (variant === 1) { fill(48, 46, 8, 16, dark); fill(45, 40, 14, 8, dark) }
      if (variant === 2) { fill(46, 30, 12, 3, dark); fill(51, 33, 2, 29, dark) }
      if (variant === 3) { fill(2, 14, 14, 2, dark); fill(3, 6, 3, 8, dark); fill(8, 8, 3, 6, dark) }
      // The blind.
      const drop = look === 'begun' ? 36 : 6 + variant * 3
      for (let y = 0; y < drop; y += 4) fill(0, y, 64, 3, look === 'done' ? 'rgba(150,105,60,0.55)' : 'rgba(60,28,8,0.8)')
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
