/**
 * What is seen out of a window: a street by day for the clinic, a loading yard for the warehouse, the city at night
 * for the security room. Painted once for each window, so there is no edge to the sky and nothing to render.
 */
import { random } from '../night/kit'
import { painted } from '../night/textures'

export type View = 'street' | 'yard' | 'city'
type Draw = (g: CanvasRenderingContext2D, w: number, h: number, next: () => number) => void

function sky(g: CanvasRenderingContext2D, w: number, h: number, next: () => number, high: string, low: string, clouds: string) {
  const fill = g.createLinearGradient(0, 0, 0, h * 0.7)
  fill.addColorStop(0, high)
  fill.addColorStop(1, low)
  g.fillStyle = fill
  g.fillRect(0, 0, w, h)
  g.fillStyle = clouds
  for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(next() * w, next() * h * 0.3, 30 + next() * 50, 9 + next() * 10, 0, 0, Math.PI * 2); g.fill() }
}

/** A far row of roofs, pale with the air between. */
function skyline(g: CanvasRenderingContext2D, w: number, base: number, next: () => number, color: string, tall = 90) {
  g.fillStyle = color
  for (let x = -20; x < w; ) { const width = 40 + next() * 60, height = 60 + next() * tall; g.fillRect(x, base - height, width - 4, height); x += width }
}

const views: Record<View, Draw> = {
  street: (g, w, h, next) => {
    sky(g, w, h, next, '#8fbbe6', '#e6f1f8', '#ffffff99')
    skyline(g, w, h * 0.74, next, '#b4c6d6')
    for (let x = -30; x < w; ) {
      const width = 90 + next() * 80, height = 80 + next() * 70, top = h * 0.82 - height
      g.fillStyle = ['#c49a7e', '#d8c7a8', '#a9b0ad', '#b98476'][Math.floor(next() * 4)]
      g.fillRect(x, top, width - 6, height)
      g.fillStyle = '#6b5a55'
      g.fillRect(x - 3, top - 8, width, 9)
      g.fillStyle = '#5f7890'
      for (let u = x + 12; u < x + width - 30; u += 30) for (let v = top + 14; v < h * 0.82 - 34; v += 38) g.fillRect(u, v, 16, 24)
      x += width
    }
    g.fillStyle = '#9aa0a2'
    g.fillRect(0, h * 0.82, w, h * 0.18)
    g.fillStyle = '#c9ccc9'
    g.fillRect(0, h * 0.82, w, 10)
    for (let i = 0; i < 3; i++) {
      const x = next() * w, y = h * (0.62 + next() * 0.1)
      g.fillStyle = '#6a513c'
      g.fillRect(x - 4, y, 8, h * 0.86 - y)
      for (let j = 0; j < 14; j++) { g.fillStyle = ['#4f7d4a', '#62934f', '#77a559'][j % 3]; g.beginPath(); g.arc(x + (next() - 0.5) * 70, y - next() * 46, 16 + next() * 14, 0, Math.PI * 2); g.fill() }
    }
  },
  yard: (g, w, h, next) => {
    sky(g, w, h, next, '#9dbbd6', '#e3ebf0', '#ffffffb0')
    skyline(g, w, h * 0.66, next, '#a9b8c4', 40)
    g.fillStyle = '#6d7377'
    g.fillRect(0, h * 0.66, w, h * 0.34)
    g.strokeStyle = '#8b959d'
    g.lineWidth = 3
    for (let x = 0; x < w; x += 46) { g.beginPath(); g.moveTo(x, h * 0.48); g.lineTo(x, h * 0.67); g.stroke() }
    g.beginPath(); g.moveTo(0, h * 0.5); g.lineTo(w, h * 0.5); g.stroke()
    const x = w * (0.08 + next() * 0.3), y = h * 0.5
    g.fillStyle = '#c3cbd1'
    g.fillRect(x, y, 240, 104)
    g.fillStyle = '#d6a636'
    g.fillRect(x, y + 74, 240, 12)
    g.fillStyle = '#e4e8ec'
    g.fillRect(x + 248, y + 24, 76, 88)
    g.fillStyle = '#5f7890'
    g.fillRect(x + 276, y + 34, 40, 34)
    g.fillStyle = '#2c3136'
    for (const u of [34, 78, 292]) { g.beginPath(); g.arc(x + u, y + 114, 17, 0, Math.PI * 2); g.fill() }
    g.fillStyle = '#d6a636'
    g.fillRect(0, h * 0.92, w, 6)
  },
  city: (g, w, h, next) => {
    sky(g, w, h, next, '#101a2e', '#34405a', '#ffffff0a')
    skyline(g, w, h * 0.9, next, '#222c40', 180)
    for (let x = -30; x < w; ) {
      const width = 70 + next() * 70, height = 110 + next() * 170, top = h - height
      g.fillStyle = next() > 0.5 ? '#161e2e' : '#1b2436'
      g.fillRect(x, top, width - 8, height)
      for (let u = x + 8; u < x + width - 22; u += 17) for (let v = top + 10; v < h - 14; v += 20) {
        const lit = next()
        g.fillStyle = lit > 0.82 ? '#ffd98f' : lit > 0.76 ? '#8fd4f0' : '#263149'
        g.fillRect(u, v, 8, 11)
      }
      x += width
    }
  },
}

export function view(kind: View, seed: number) {
  return painted(512, 368, (g, w, h) => views[kind](g, w, h, random(seed))).texture
}
