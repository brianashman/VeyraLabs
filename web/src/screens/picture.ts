/**
 * What a computer's screen shows from across the room: the same desktop as the one that opens (os/Shell.tsx), painted
 * once on a canvas. Its colours are those of os/linux/theme.css (dark) and os/shell.css.
 */
import { painted } from '../night/textures'
import { LIGHT, RIDGES } from './os/linux/paint'

type Colour = 'good' | 'warn' | 'bad' | 'dim' | 'said'
export type Line = string | [text: string, colour: Colour]
/** A window: its place in hundredths of the room between the bar and the dock, and what is in it. */
export type Pane = {
  title: string; at: [x: number, y: number, w: number, h: number]; lines: Line[]; terminal?: boolean
  /** In place of lines: a card for each thing, its state down the edge. */
  cards?: { title: string; text: string; colour: Colour; button?: boolean }[]
  /** Larger letters than the real screen's, where they must be read from across the room. */
  size?: number
}
export type Picture = { system: 'linux' | 'windows'; name: string; panes: Pane[]; /** The programs' colours, in the dock's order. */ tiles: string[] }

const SANS = "'Source Sans 3 Variable', system-ui, sans-serif", MONO = "'JetBrains Mono Variable', ui-monospace, monospace"
const W = 1280, H = 800

const looks = {
  linux: {
    sky: ['#0b1026', '#2b2a5e'], light: '#c96f8a99',
    hills: [['#4a447e', '#2f2d5c'], ['#35467a', '#222b55'], ['#22456a', '#172a48'], ['#163852', '#0f2035'], ['#0c2233', '#081320']].map(([crest, foot], n) => [crest, RIDGES[n], foot]),
    face: '#1d2331', bar: '#262d3f', edge: '#323b4f', ink: '#e8ecf4', shell: '#1a2030', console: '#0e121b', radius: 16, accent: '#6ea2f5',
    good: '#8fd1a8', warn: '#e8c589', bad: '#f28b82', dim: '#a3adc0', said: '#8ab5f8', room: [14, 50, W - 28, H - 146],
  },
  windows: {
    sky: ['#1c3140', '#9bb5a6'], light: '#f3e3bd66',
    hills: [['#4f7670', 'M0 640C180 590 300 520 470 548S760 660 930 610s300-150 440-132 170 70 230 84V900H0z'], ['#365a56', 'M0 700c150-46 280-20 420 6s270-10 420-60 280-8 400 40 250 20 360-24V900H0z'],
      ['#23413f', 'M0 790c200-70 360-48 520-6s300 34 470-22 330-42 610 28V900H0z'], ['#152c2d', 'M0 850c240-44 430-10 640 8s420-52 620-46 240 30 340 44v44H0z']],
    face: '#f7f9f8', bar: '#e1e9e7', edge: '#00000066', ink: '#1a2422', shell: '#172023', console: '#0f2038', radius: 10, accent: '#7fd0bf',
    good: '#24683f', warn: '#7d5700', bad: '#a1341d', dim: '#5b6a68', said: '#ffe08a', room: [20, 20, W - 40, H - 110],
  },
} as const

export const screenPicture = (get: () => Picture, width = 768, height = 480) => painted(width, height, (g, w, h) => paintScreen(g, w, h, get()))

export function paintScreen(g: CanvasRenderingContext2D, w: number, h: number, { system, name, panes, tiles }: Picture) {
  const look = looks[system]
  const box = (x: number, y: number, bw: number, bh: number, r: number | number[], fill: string) => {
    g.fillStyle = fill
    g.beginPath()
    g.roundRect(x, y, bw, bh, r)
    g.fill()
  }
  const text = (words: string, x: number, y: number, font: string, fill: string, most?: number) => {
    g.font = font
    g.fillStyle = fill
    g.fillText(words, x, y, most)
  }
  g.save()
  g.scale(w / W, h / H)
  g.textBaseline = 'middle'
  const sky = g.createLinearGradient(0, 0, 0, H * (system === 'linux' ? 0.6 : 1))
  sky.addColorStop(0, look.sky[0])
  sky.addColorStop(1, look.sky[1])
  g.fillStyle = sky
  g.fillRect(0, 0, W, H)
  g.save()
  // The wallpaper is drawn for 1600 by 900 and covers the screen from its foot.
  const zoom = H / 900
  g.translate((W - 1600 * zoom) / 2, 0)
  g.scale(zoom, zoom)
  const glow = g.createRadialGradient(LIGHT.x, LIGHT.y, 0, LIGHT.x, LIGHT.y, LIGHT.r)
  glow.addColorStop(0, look.light)
  glow.addColorStop(1, look.light.slice(0, 7) + '00')
  g.fillStyle = glow
  g.fillRect(0, 0, 1600, 900)
  for (const [crest, path, foot] of look.hills) {
    // Each ridge sinks into mist below, as on the desktop itself.
    const down = g.createLinearGradient(0, 330, 0, 900)
    down.addColorStop(0, crest)
    down.addColorStop(1, foot ?? crest)
    g.fillStyle = down
    g.fill(new Path2D(path))
  }
  g.restore()

  const [rx, ry, rw, rh] = look.room
  for (const pane of panes) {
    const x = rx + pane.at[0] / 100 * rw, y = ry + pane.at[1] / 100 * rh, pw = pane.at[2] / 100 * rw, ph = pane.at[3] / 100 * rh
    box(x - 2, y - 2, pw + 4, ph + 4, look.radius + 2, look.edge)
    box(x, y, pw, ph, look.radius, pane.terminal ? look.console : look.face)
    box(x, y, pw, 40, [look.radius, look.radius, 0, 0], look.bar)
    g.textAlign = system === 'linux' ? 'center' : 'left'
    text(pane.title, system === 'linux' ? x + pw / 2 : x + 16, y + 21, `600 20px ${SANS}`, look.ink)
    g.textAlign = 'left'
    for (let i = 0; i < 3; i++) box(x + pw - 30 - i * 30, y + 11, 18, 18, 9, system === 'linux' ? '#ffffff24' : '#00000022')
    g.save()
    g.beginPath()
    g.rect(x, y + 40, pw, ph - 44)
    g.clip()
    pane.cards?.forEach((card, i) => {
      const cy = y + 54 + i * 92
      box(x + 14, cy, pw - 28, 82, 14, system === 'linux' ? '#ffffff14' : '#0000000d')
      if (card.colour !== 'good') box(x + 23, cy + 13, 5, 56, 3, look[card.colour])
      text(card.title, x + 42, cy + 27, `600 22px ${SANS}`, look.ink, pw - 80)
      text(card.text, x + 42, cy + 56, `500 20px ${SANS}`, look.dim, pw - 80)
      if (card.button) box(x + pw - 132, cy + 22, 104, 38, 9, '#ffffff1f')
    })
    const size = pane.size ?? 22
    pane.lines.forEach((line, i) => {
      const [words, colour] = typeof line === 'string' ? [line, undefined] : line
      const plain = pane.terminal ? '#dbe2ee' : look.ink
      text(words, x + 20, y + 46 + size * (1 + i * 1.45), pane.terminal ? `500 ${size - 1}px ${MONO}` : `${colour ? 600 : 500} ${size}px ${SANS}`, colour ? (pane.terminal && colour === 'dim' ? '#93a0b8' : look[colour]) : plain, pw - 36)
    })
    g.restore()
  }

  const size = 46, wide = tiles.length * (size + 8) + 14
  const icons = (y: number) => tiles.forEach((tile, i) => box(W / 2 - wide / 2 + 11 + i * (size + 8), y, size, size, 13, tile))
  if (system === 'linux') {
    g.fillStyle = look.shell
    g.fillRect(0, 0, W, 38)
    text(name, 16, 20, `600 18px ${MONO}`, look.ink)
    box(W / 2 - wide / 2, H - 78, wide, 64, 22, look.shell)
    icons(H - 69)
  } else {
    g.fillStyle = look.shell
    g.fillRect(0, H - 62, W, 62)
    icons(H - 54)
    text(name, 16, H - 31, `600 18px ${SANS}`, '#eaf1f0', W / 2 - wide / 2 - 30)
  }
  g.restore()
}
