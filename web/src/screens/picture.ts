/**
 * What a computer's screen shows from across the room: the same desktop as the one that opens (os/Shell.tsx), painted
 * once on a canvas. Its colours are those of os/linux/theme.css (dark) and os/shell.css.
 */
import { painted } from '../night/textures'
import { random } from '../night/kit'
import { wallOf } from './os/linux/paint'

type Colour = 'good' | 'warn' | 'bad' | 'dim' | 'said'
export type Line = string | [text: string, colour: Colour]
/** A window: its place in hundredths of the room between the bar and the dock, and what is in it. */
export type Pane = {
  title: string; at: [x: number, y: number, w: number, h: number]; lines?: Line[]; terminal?: boolean
  /** Tabs along the top, the first one in front. */
  tabs?: string[]
  /** A mailbox: who wrote and about what, the unread first, beside the letter that is open. */
  mail?: [from: string, about: string][]; unread?: number
  /** Lines over time, one under another. */
  charts?: string[]
  /** A sheet of rows, the first of them its headings. */
  table?: string[][]
  /** How wide its columns are beside each other; equal unless given. */
  columns?: number[]
  /** Writing or program code too small to read, which looks its own way for each number. */
  doc?: number; code?: number
  /** Anything else, drawn on a sheet of this size and fitted in. */
  art?: { w: number; h: number; draw: (g: CanvasRenderingContext2D) => void }
  /** In place of lines: a card for each thing, its state down the edge. */
  cards?: { title: string; text: string; colour: Colour; button?: boolean }[]
  /** Larger letters than the real screen's, where they must be read from across the room. */
  size?: number
}
export type Picture = {
  system: 'linux' | 'windows'; name: string; panes: Pane[]
  /** The programs' colours, in the dock's order. */
  tiles: string[]
  /** Which of a Linux desktop's workspaces is in front, from 0. */
  space?: number
  /** Locked by this person: the wallpaper and a sign-in box, and nothing of what is open. */
  locked?: string
}

const SANS = "'Source Sans 3 Variable', system-ui, sans-serif", MONO = "'JetBrains Mono Variable', ui-monospace, monospace"
const W = 1280, H = 800

const looks = {
  linux: {
    face: '#1d2331', bar: '#262d3f', edge: '#323b4f', ink: '#e8ecf4', shell: '#1a2030', console: '#0e121b', radius: 16, accent: '#6ea2f5',
    good: '#8fd1a8', warn: '#e8c589', bad: '#f28b82', dim: '#a3adc0', said: '#8ab5f8', room: [14, 50, W - 28, H - 146],
  },
  windows: {
    sky: ['#1c3140', '#9bb5a6'], light: '#f3e3bd66',
    hills: [['#4f7670', 'M0 640C180 590 300 520 470 548S760 660 930 610s300-150 440-132 170 70 230 84V900H0z'], ['#365a56', 'M0 700c150-46 280-20 420 6s270-10 420-60 280-8 400 40 250 20 360-24V900H0z'],
      ['#23413f', 'M0 790c200-70 360-48 520-6s300 34 470-22 330-42 610 28V900H0z'], ['#152c2d', 'M0 850c240-44 430-10 640 8s420-52 620-46 240 30 340 44v44H0z']],
    // A little darker than the real windows: a room's camera makes white glare, and thin letters fade in it.
    face: '#dfe7e4', bar: '#c9d5d1', edge: '#00000066', ink: '#0c1513', shell: '#172023', console: '#0f2038', radius: 10, accent: '#7fd0bf',
    good: '#24683f', warn: '#7d5700', bad: '#a1341d', dim: '#5b6a68', said: '#ffe08a', room: [20, 20, W - 40, H - 110],
  },
} as const

export function screenPicture(get: () => Picture, width = 768, height = 480) {
  return withLetters(painted(width, height, (g, w, h) => paintScreen(g, w, h, get())))
}

/** The letters may arrive after the first painting, which is then done once more. */
function withLetters<T extends { paint: () => void }>(made: T) {
  const wanted = [`500 20px ${MONO}`, `600 20px ${SANS}`]
  if (!wanted.every((font) => document.fonts.check(font))) void Promise.all(wanted.map((font) => document.fonts.load(font))).then(made.paint)
  return made
}

/**
 * A picture in which one window's lines keep coming. The rest is painted only by `paint`; `step` puts the new lines on
 * a copy of it, which costs next to nothing.
 */
export function livePicture(get: () => Picture, pane: number, lines: () => Line[], width = 768, height = 480) {
  const still = document.createElement('canvas')
  still.width = width
  still.height = height
  let drawn = false, now: Picture | undefined
  const screen = painted(width, height, (g, w, h) => {
    if (!drawn) { drawn = true; paintScreen(still.getContext('2d')!, w, h, now = get()) }
    g.drawImage(still, 0, 0)
    g.save()
    g.scale(w / W, h / H)
    g.textBaseline = 'middle'
    paintPane(g, now!.system, { ...now!.panes[pane], lines: lines() }, true)
    g.restore()
  })
  return withLetters({ texture: screen.texture, step: screen.paint, paint: () => { drawn = false; screen.paint() } })
}

/** Words that do not fit are cut with dots, never squeezed until they cannot be read. */
function text(g: CanvasRenderingContext2D, words: string, x: number, y: number, font: string, fill: string, most = Infinity) {
  g.font = font
  g.fillStyle = fill
  let shown = words
  if (g.measureText(words).width > most * 1.08) {
    shown = words.slice(0, Math.max(1, Math.floor(words.length * most / g.measureText(words).width) - 1)).trimEnd() + '…'
  }
  g.fillText(shown, x, y, most === Infinity ? undefined : most)
}
function box(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | number[], fill: string) {
  g.fillStyle = fill
  g.beginPath()
  g.roundRect(x, y, w, h, r)
  g.fill()
}

export function paintScreen(g: CanvasRenderingContext2D, w: number, h: number, { system, name, panes, tiles, space = 0, locked }: Picture) {
  const look = looks[system]
  g.save()
  g.scale(w / W, h / H)
  g.textBaseline = 'middle'
  paintWall(g, system)
  if (locked) {
    g.fillStyle = '#080c16a0'
    g.fillRect(0, 0, W, H)
    g.textAlign = 'center'
    box(g, W / 2 - 58, H / 2 - 150, 116, 116, 58, '#ffffff2e')
    text(g, locked.split(' ').map((part) => part[0]).join(''), W / 2, H / 2 - 90, `600 46px ${SANS}`, '#f3f6fb')
    text(g, locked, W / 2, H / 2 + 12, `600 40px ${SANS}`, '#f3f6fb')
    box(g, W / 2 - 170, H / 2 + 56, 340, 52, system === 'linux' ? 26 : 6, '#ffffff24')
    text(g, 'Locked', W / 2, H / 2 + 83, `500 24px ${SANS}`, '#d5dcea')
    g.textAlign = 'left'
    g.restore()
    return
  }
  for (const pane of panes) paintPane(g, system, pane)

  const size = 46, wide = tiles.length * (size + 8) + 14
  const icons = (y: number) => tiles.forEach((tile, i) => box(g, W / 2 - wide / 2 + 11 + i * (size + 8), y, size, size, 13, tile))
  if (system === 'linux') {
    g.fillStyle = look.shell
    g.fillRect(0, 0, W, 38)
    text(g, name, 16, 20, `600 18px ${MONO}`, look.ink)
    for (let i = 0; i < 4; i++) box(g, W - 150 + i * 24 + (i > space ? 18 : 0), 14, i === space ? 28 : 10, 10, 5, i === space ? look.accent : '#ffffff59')
    box(g, W / 2 - wide / 2, H - 78, wide, 64, 22, look.shell)
    icons(H - 69)
  } else {
    g.fillStyle = look.shell
    g.fillRect(0, H - 62, W, 62)
    icons(H - 54)
    text(g, name, 16, H - 31, `600 18px ${SANS}`, '#eaf1f0', W / 2 - wide / 2 - 30)
  }
  g.restore()
}

/** The wallpaper, which is drawn for 1600 by 900 and covers the screen from its foot. */
function paintWall(g: CanvasRenderingContext2D, system: Picture['system']) {
  g.save()
  const zoom = H / 900
  g.translate((W - 1600 * zoom) / 2, 0)
  g.scale(zoom, zoom)
  // Linux screens show the wallpaper the desktop starts with; Windows has its own hills.
  if (system === 'linux') wallOf('ridges').paint(g, true)
  else {
    const { sky, light, hills } = looks.windows
    const up = g.createLinearGradient(0, 0, 0, 900)
    up.addColorStop(0, sky[0])
    up.addColorStop(1, sky[1])
    g.fillStyle = up
    g.fillRect(0, 0, 1600, 900)
    const glow = g.createRadialGradient(1130, 420, 0, 1130, 420, 620)
    glow.addColorStop(0, light)
    glow.addColorStop(1, light.slice(0, 7) + '00')
    g.fillStyle = glow
    g.fillRect(0, 0, 1600, 900)
    for (const [crest, path] of hills) {
      g.fillStyle = crest
      g.fill(new Path2D(path))
    }
  }
  g.restore()
}

/** One window. With `inside` only its lines are painted, over a frame that is there already. */
function paintPane(g: CanvasRenderingContext2D, system: Picture['system'], pane: Pane, inside = false) {
  const look = looks[system], [rx, ry, rw, rh] = look.room
  const x = rx + pane.at[0] / 100 * rw, y = ry + pane.at[1] / 100 * rh, pw = pane.at[2] / 100 * rw, ph = pane.at[3] / 100 * rh
  const dark = system === 'linux' || !!pane.terminal, plain = pane.terminal ? '#dbe2ee' : look.ink
  // What is written in a dark window takes the dark colours, whichever system it is on.
  const quiet = pane.terminal ? '#93a0b8' : look.dim, tone = dark ? { ...looks.linux, said: look.said } : look, raised = dark ? '#ffffff14' : '#0000000d', bars = dark ? '#ffffff2b' : '#1a24222e'
  if (!inside) {
    box(g, x - 2, y - 2, pw + 4, ph + 4, look.radius + 2, look.edge)
    box(g, x, y, pw, ph, look.radius, pane.terminal ? look.console : look.face)
    box(g, x, y, pw, 40, [look.radius, look.radius, 0, 0], look.bar)
    g.textAlign = system === 'linux' ? 'center' : 'left'
    text(g, pane.title, system === 'linux' ? x + pw / 2 : x + 16, y + 21, `600 20px ${SANS}`, look.ink, pw - (system === 'linux' ? 210 : 120))
    g.textAlign = 'left'
    for (let i = 0; i < 3; i++) box(g, x + pw - 30 - i * 30, y + 11, 18, 18, 9, system === 'linux' ? '#ffffff24' : '#00000022')
  }
  g.save()
  g.beginPath()
  g.rect(x, y + 40, pw, ph - 44)
  g.clip()
  let top = y + 40
  if (pane.tabs) {
    let tab = x + 12
    pane.tabs.forEach((name, i) => {
      g.font = `600 18px ${MONO}`
      const wide = g.measureText(name).width + 26
      if (!inside) {
        if (!i) box(g, tab, top + 8, wide, 30, 8, dark ? '#ffffff24' : '#00000014')
        text(g, name, tab + 13, top + 24, `600 18px ${MONO}`, i ? quiet : plain)
      }
      tab += wide + 6
    })
    top += 40
  }
  const size = pane.size ?? 22, room = y + ph - top
  pane.lines?.forEach((line, i) => {
    const [words, colour] = typeof line === 'string' ? [line, undefined] : line
    text(g, words, x + 20, top + 6 + size * (1 + i * 1.45), pane.terminal ? `${size > 30 ? 600 : 500} ${size - 1}px ${MONO}` : `${size > 30 ? 700 : colour ? 600 : 500} ${size}px ${SANS}`, colour ? (colour === 'dim' ? quiet : tone[colour]) : plain, pw - 36)
  })
  if (!inside) {
    // The rest starts under the lines, when there are any.
    const start = top + (pane.lines?.length ? 14 + size * pane.lines.length * 1.45 : 0), left = y + ph - start
    const scale = size / 22
    pane.cards?.forEach((card, i) => {
      const cy = start + (14 + i * 92) * scale
      box(g, x + 14, cy, pw - 28, 82 * scale, 14, raised)
      if (card.colour !== 'good') box(g, x + 23, cy + 13 * scale, 5, 56 * scale, 3, tone[card.colour])
      text(g, card.title, x + 42, cy + 27 * scale, `600 ${size}px ${SANS}`, plain, pw - 80 - (card.button ? 110 : 0))
      text(g, card.text, x + 42, cy + 56 * scale, `500 ${size - 2}px ${SANS}`, quiet, pw - 80 - (card.button ? 110 : 0))
      if (card.button) box(g, x + pw - 132, cy + 22 * scale, 104, 38 * scale, 9, '#ffffff1f')
    })
    if (pane.mail) {
      const beside = pw > 560, list = beside ? pw * 0.46 : pw
      pane.mail.forEach(([from, about], i) => {
        const my = start + 8 + i * 62
        if (!i) box(g, x + 8, my, list - 16, 56, 9, raised)
        if (i < (pane.unread ?? 0)) box(g, x + 18, my + 14, 9, 9, 5, look.accent)
        text(g, from, x + 36, my + 18, `600 20px ${SANS}`, plain, list - 54)
        text(g, about, x + 36, my + 41, `500 18px ${SANS}`, quiet, list - 54)
      })
      if (beside) writing(g, x + list + 18, start + 22, pw - list - 44, left - 40, pane.mail.length * 7 + pane.mail[0][1].length, bars)
    }
    pane.charts?.forEach((name, i, all) => {
      const high = (left - 16) / all.length, cy = start + 8 + i * high
      box(g, x + 12, cy, pw - 24, high - 10, 10, raised)
      text(g, name, x + 26, cy + 20, `600 18px ${SANS}`, quiet, pw - 60)
      wave(g, x + 14, cy + 36, pw - 28, high - 50, name, [look.accent, tone.good, tone.warn][i % 3])
    })
    pane.table?.forEach((row, i, all) => {
      const line = size * 1.7, ty = start + 10 + i * line
      const shares = pane.columns ?? row.map(() => 1), sum = shares.reduce((a, b) => a + b, 0)
      const wide = (c: number) => (pw - 32) * shares[c] / sum, left = (c: number) => x + 20 + shares.slice(0, c).reduce((a, b) => a + b, 0) * (pw - 32) / sum
      if (!i || i % 2 === 0) box(g, x + 8, ty, pw - 16, line, 4, i ? raised : dark ? '#ffffff24' : '#0000001a')
      row.forEach((cell, c) => text(g, cell, left(c), ty + line / 2, `${i ? 500 : 600} ${size - 2}px ${SANS}`, i ? plain : quiet, wide(c) - 12))
      if (i === all.length - 1) for (let ry = ty + line + 6; ry < y + ph - 24; ry += line) for (let c = 0; c < row.length; c++) box(g, left(c), ry + 10, wide(c) * 0.55, 8, 4, bars)
    })
    if (pane.doc !== undefined) writing(g, x + 26, start + 24, pw - 52, left - 40, pane.doc, bars)
    if (pane.code !== undefined) program(g, x + 16, start + 14, pw - 30, left - 24, pane.code, quiet)
    if (pane.art) {
      const { w, h, draw } = pane.art, fit = Math.min(pw / w, room / h)
      g.translate(x + (pw - w * fit) / 2, start + (left - h * fit) / 2)
      g.scale(fit, fit)
      draw(g)
    }
  }
  g.restore()
}

/** A heading and paragraphs, as grey lines. */
function writing(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number, colour: string) {
  const roll = random(seed + 11)
  box(g, x, y, w * (0.35 + roll() * 0.3), 16, 5, colour)
  for (let at = 38, left = 3 + Math.floor(roll() * 3); at < h; at += 20) {
    if (!left--) { at += 14; left = 3 + Math.floor(roll() * 4) }
    box(g, x, y + at, w * (left ? 0.86 + roll() * 0.14 : 0.3 + roll() * 0.4), 8, 4, colour)
  }
}

/** Numbered lines of code, coloured by the word. */
function program(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number, quiet: string) {
  const roll = random(seed + 5), colours = ['#82b1f7', '#8fd1a8', '#e8c589', '#c9d1e0', '#c9abe8']
  for (let i = 0, deep = 0; i * 25 < h; i++) {
    text(g, String(i + 1), x + (i < 9 ? 11 : 0), y + 8 + i * 25, `500 15px ${MONO}`, quiet)
    if (roll() < 0.13) { deep = 0; continue }
    deep = Math.max(0, Math.min(3, deep + Math.floor(roll() * 3) - 1))
    for (let at = 40 + deep * 26, part = 0; part < 1 + roll() * 4; part++) {
      const long = 24 + roll() * 90
      if (at + long > w) break
      box(g, x + at, y + 3 + i * 25, long, 10, 4, colours[Math.floor(roll() * colours.length)])
      at += long + 10
    }
  }
}

/** One measure over time. The name decides its shape, so it is the same each time it is painted. */
function wave(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, name: string, colour: string) {
  const roll = random([...name].reduce((sum, letter) => sum + letter.charCodeAt(0), 3))
  let level = 0.3 + roll() * 0.3
  const points = Array.from({ length: 48 }, () => (level = Math.max(0.08, Math.min(0.92, level + (roll() - 0.5) * 0.16))))
  const trace = () => {
    g.beginPath()
    points.forEach((p, i) => g.lineTo(x + (i / 47) * w, y + h * (1 - p)))
  }
  trace()
  g.lineTo(x + w, y + h)
  g.lineTo(x, y + h)
  g.fillStyle = `${colour}2e`
  g.fill()
  trace()
  g.strokeStyle = colour
  g.lineWidth = 3
  g.stroke()
}
