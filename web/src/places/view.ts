/** What is seen out of a window by day: sky, a street's far side and trees, painted once for each window. */
import { random } from '../night/kit'
import { painted } from '../night/textures'

export function streetView(seed: number) {
  return painted(512, 368, (g, w, h) => {
    const next = random(seed)
    const sky = g.createLinearGradient(0, 0, 0, h * 0.7)
    sky.addColorStop(0, '#8fbbe6')
    sky.addColorStop(1, '#e6f1f8')
    g.fillStyle = sky
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#ffffff99'
    for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(next() * w, next() * h * 0.3, 30 + next() * 50, 9 + next() * 10, 0, 0, Math.PI * 2); g.fill() }
    // Two rows of houses: the far one pale with the air between, the near one with its windows.
    for (let x = -20; x < w; ) { const width = 40 + next() * 60, height = 60 + next() * 90; g.fillStyle = '#b4c6d6'; g.fillRect(x, h * 0.74 - height, width - 4, height); x += width }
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
  }).texture
}
