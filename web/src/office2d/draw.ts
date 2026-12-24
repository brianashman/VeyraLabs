/**
 * The office at night, drawn flat: one canvas for everything that stands still and small ones above it for what
 * moves. It knows nothing about the app: it is given a list of servers and their states, and says where its
 * clickable things are. Nothing is imported, so it can be used on a plain page.
 */

export type ServerState = 'well' | 'trouble' | 'quiet'
export type FlatServer = { name: string; state: ServerState }

/** The drawing's own units. It is fitted into whatever box it is given. */
export const SIZE = { width: 1600, height: 900 }

export type Spot = { id: string; x: number; y: number; width: number; height: number }

const FLOOR = 720
const WINDOW = { x: 80, y: 165, width: 400, height: 300 }
const PANES = [0, 1, 2, 3].map((i) => ({ x: WINDOW.x + 10 + i * 97.5, y: WINDOW.y + 10, width: 90, height: WINDOW.height - 20 }))
const RACK = { x: 912, y: 262, width: 96, gap: 14, height: FLOOR - 262 }
const rackLeft = (i: number) => RACK.x + i * (RACK.width + RACK.gap)

/** What is different from one visit to the next: the weather, the paint and where a few things stand. */
export type Look = {
  weather: 'rain' | 'storm' | 'clear' | 'snow' | 'dusk' | 'drizzle'
  wall: string
  floor: string
  boards: string
  /** How far the coffee machine, the plant and the cat's cushion stand from their usual places. */
  coffee: number
  plant: number
  cat: number
}

const weathers: Look['weather'][] = ['rain', 'storm', 'clear', 'snow', 'dusk', 'drizzle']
const paints = [['#1a2230', '#2b2620', '#231f1a'], ['#1d2723', '#2e2a22', '#26221b'], ['#262029', '#2a2422', '#221d1b'], ['#24221f', '#22262b', '#1b1f23']]
const places = [[0, 0, 0], [130, -256, 0], [0, 0, -380], [130, -256, -200]]

/** The same seed gives the same office, and the same weather as the 3D one (night/nights.ts, in the same order). */
export function lookOf(seed: number): Look {
  const pick = <T,>(list: T[], salt: number) => list[Math.floor(mixed(seed ^ salt) * list.length)]
  const [wall, floor, boards] = pick(paints, 0x2a17)
  const [coffee, plant, cat] = pick(places, 0x7c3d)
  return { weather: pick(weathers, 0x51f3), wall, floor, boards, coffee, plant, cat }
}

/** The first number of the generator the 3D office uses. */
function mixed(seed: number) {
  const a = ((seed >>> 0) + 0x6d2b79f5) >>> 0
  let t = Math.imul(a ^ (a >>> 15), a | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

/** Where each clickable thing is. Racks are called by their server's name. */
export function spots(servers: FlatServer[], look: Look): Spot[] {
  return [
    { id: 'laptop', x: 232, y: 486, width: 150, height: 84 },
    { id: 'monitor', x: 528, y: 172, width: 280, height: 176 },
    ...servers.map((s, i) => ({ id: s.name, x: rackLeft(i) - 4, y: RACK.y - 6, width: RACK.width + 14, height: RACK.height + 6 })),
    { id: 'console', x: 922, y: 668, width: 176, height: 196 },
    { id: 'switch', x: 1406, y: 108, width: 156, height: 70 },
    { id: 'desk-lamp', x: 104, y: 446, width: 90, height: 124 },
    { id: 'coffee', x: 566 + look.coffee, y: 500, width: 92, height: 92 },
    { id: 'cat', x: 696 + look.cat, y: 752, width: 128, height: 74 },
  ]
}

const INK = '#d5ded6', DIM = '#7f9187', GOOD = '#6fbf8a', WARN = '#f0a63a'
const MONO = "'JetBrains Mono Variable', ui-monospace, monospace"
const SANS = "'Source Sans 3 Variable', system-ui, sans-serif"

type Pen = CanvasRenderingContext2D

const rect = (g: Pen, x: number, y: number, w: number, h: number, colour: string) => {
  g.fillStyle = colour
  g.fillRect(x, y, w, h)
}

const shade = (colour: string, by: number) => {
  const n = parseInt(colour.slice(1), 16)
  const to = (v: number) => Math.max(0, Math.min(255, Math.round(v * by)))
  return `rgb(${to(n >> 16)},${to((n >> 8) & 255)},${to(n & 255)})`
}

/** A block seen slightly from above and from the left: front, lit top and shaded right side. */
function block(g: Pen, x: number, y: number, w: number, h: number, colour: string, depth = 12) {
  const d = depth * 0.6
  g.fillStyle = shade(colour, 1.35)
  g.beginPath()
  g.moveTo(x, y)
  g.lineTo(x + depth, y - d)
  g.lineTo(x + w + depth, y - d)
  g.lineTo(x + w, y)
  g.fill()
  g.fillStyle = shade(colour, 0.6)
  g.beginPath()
  g.moveTo(x + w, y)
  g.lineTo(x + w + depth, y - d)
  g.lineTo(x + w + depth, y + h - d)
  g.lineTo(x + w, y + h)
  g.fill()
  rect(g, x, y, w, h, colour)
}

/** A soft pool of light. Only used on the still layer, where its cost is paid once. */
function glow(g: Pen, x: number, y: number, radius: number, colour: string) {
  const fill = g.createRadialGradient(x, y, 0, x, y, radius)
  fill.addColorStop(0, colour)
  fill.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = fill
  g.fillRect(x - radius, y - radius, radius * 2, radius * 2)
}

/** The same town every time. */
function random(seed: number) {
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647
}

function text(g: Pen, words: string, x: number, y: number, size: number, colour: string, font = SANS, weight = 600) {
  g.fillStyle = colour
  g.font = `${weight} ${size}px ${font}`
  g.fillText(words, x, y)
}

type Still = { servers: FlatServer[]; look: Look; lamp: boolean; bounds: { left: number; top: number; right: number; bottom: number }; time: string }

function paintStill(g: Pen, { servers, look, lamp, bounds, time }: Still) {
  const { left, top, right, bottom } = bounds
  const wide = right - left
  // Walls, ceiling and floor run past the drawing, to fill a box of another shape.
  rect(g, left, top, wide, FLOOR - top, look.wall)
  rect(g, 874, top, right - 874, FLOOR - top, '#141d26')
  rect(g, left, top, wide, 84 - top, '#0d121b')
  rect(g, left, 84, wide, 6, '#2a3446')
  rect(g, left, FLOOR, wide, bottom - FLOOR, look.floor)
  for (let y = FLOOR + 22, step = 26; y < bottom; y += step, step += 8) rect(g, left, y, wide, 2, look.boards)
  rect(g, 874, FLOOR, right - 874, bottom - FLOOR, '#1c2229')
  for (let x = 900; x < right; x += 90) rect(g, x, FLOOR, 2, bottom - FLOOR, '#161b21')
  rect(g, left, FLOOR - 8, wide, 8, '#10151d')

  // Ceiling lights.
  for (const x of [250, 650, 1060, 1420]) {
    rect(g, x - 60, 84, 120, 8, '#cfd8e4')
    glow(g, x, 96, 190, 'rgba(160,180,210,0.10)')
  }

  // The window: night sky and a town.
  block(g, WINDOW.x - 4, WINDOW.y - 4, WINDOW.width + 8, WINDOW.height + 8, '#39455a', 8)
  g.save()
  g.beginPath()
  for (const pane of PANES) g.rect(pane.x, pane.y, pane.width, pane.height)
  g.clip()
  const sky = g.createLinearGradient(0, WINDOW.y, 0, WINDOW.y + WINDOW.height)
  sky.addColorStop(0, look.weather === 'dusk' ? '#2a2448' : '#0a1020')
  sky.addColorStop(1, look.weather === 'dusk' ? '#b8684a' : look.weather === 'snow' ? '#35405a' : '#1d2b48')
  g.fillStyle = sky
  g.fillRect(WINDOW.x, WINDOW.y, WINDOW.width, WINDOW.height)
  const next = random(7)
  for (const [base, colour, lit] of [[150, '#111a2d', 0.1], [95, '#0b111f', 0.22]] as const) {
    for (let x = WINDOW.x - 10; x < WINDOW.x + WINDOW.width;) {
      const w = 34 + next() * 46, h = base * (0.5 + next() * 0.8)
      const y = WINDOW.y + WINDOW.height - h
      rect(g, x, y, w, h, colour)
      for (let wy = y + 9; wy < WINDOW.y + WINDOW.height - 8; wy += 14)
        for (let wx = x + 6; wx < x + w - 8; wx += 12) if (next() < lit) rect(g, wx, wy, 5, 6, next() < 0.8 ? '#c9a25a' : '#8fb0d8')
      x += w + 3
    }
  }
  if (look.weather === 'clear') {
    glow(g, WINDOW.x + 320, WINDOW.y + 62, 60, 'rgba(190,208,255,0.35)')
    // Round enough, in blocks.
    rect(g, WINDOW.x + 312, WINDOW.y + 48, 16, 28, '#dfe8ff')
    rect(g, WINDOW.x + 306, WINDOW.y + 54, 28, 16, '#dfe8ff')
    rect(g, WINDOW.x + 318, WINDOW.y + 57, 6, 6, '#b9c6e6')
  }
  g.restore()
  rect(g, WINDOW.x - 14, WINDOW.y + WINDOW.height + 4, WINDOW.width + 28, 12, '#455268')

  // A clock that tells the real time.
  block(g, 494, 112, 74, 34, '#10151d', 6)
  text(g, time, 506, 136, 20, '#8fb0d8', MONO)

  // The monitoring screen: the same servers, in words as well as colour.
  block(g, 530, 176, 272, 168, '#0a0e14', 8)
  rect(g, 538, 184, 256, 152, '#0c1210')
  rect(g, 538, 184, 256, 24, '#18211e')
  text(g, 'Monitoring · this office', 548, 201, 15, '#8fa398')
  servers.forEach((s, i) => {
    const y = 228 + i * 20
    if (y > 332) return
    const down = s.state === 'trouble'
    if (down) rect(g, 541, y - 14, 250, 19, '#3a2a10')
    rect(g, 550, y - 9, 9, 9, down ? WARN : s.state === 'well' ? GOOD : '#46584f')
    text(g, s.name, 568, y, 14, INK, MONO)
    text(g, down ? 'DOWN' : s.state === 'well' ? 'up' : 'quiet', 726, y, 14, down ? WARN : DIM, MONO)
  })
  glow(g, 666, 270, 210, 'rgba(90,160,130,0.07)')

  // The network drawn on a whiteboard.
  block(g, 532, 366, 268, 104, '#c3c8c4', 6)
  g.strokeStyle = '#38506e'
  g.lineWidth = 2
  g.beginPath()
  g.moveTo(560, 424)
  g.lineTo(772, 424)
  servers.slice(0, 6).forEach((_, i) => {
    const x = 560 + i * 42, y = i % 2 ? 448 : 398
    g.moveTo(x, 424)
    g.lineTo(x, y)
  })
  g.stroke()
  servers.slice(0, 6).forEach((s, i) => text(g, s.name, 544 + i * 42, i % 2 ? 462 : 392, 11, '#263347', MONO))

  // The desk, with its lamp, laptop and mug.
  rect(g, 96, 584, 18, FLOOR - 584, '#2c241c')
  block(g, 404, 586, 96, FLOOR - 586, '#4a3a2b', 10)
  for (const y of [596, 636, 676]) { rect(g, 412, y, 80, 2, '#2c231a'); rect(g, 440, y + 14, 24, 4, '#9a8a70') }
  block(g, 80, 570, 424, 16, '#6b533a', 16)
  block(g, 122, 560, 44, 10, '#2e3440', 6)
  rect(g, 140, 488, 7, 72, '#596272')
  g.save()
  g.translate(143, 490)
  g.rotate(-0.35)
  block(g, -6, -26, 54, 28, lamp ? '#b98a42' : '#4a5264', 8)
  g.restore()
  if (lamp) {
    glow(g, 176, 500, 150, 'rgba(255,196,110,0.30)')
    g.fillStyle = 'rgba(255,205,130,0.09)'
    g.beginPath()
    g.moveTo(160, 488)
    g.lineTo(190, 482)
    g.lineTo(268, 570)
    g.lineTo(122, 570)
    g.fill()
  }
  const down = servers.filter((s) => s.state === 'trouble')
  block(g, 248, 494, 116, 68, '#1b212c', 5)
  rect(g, 253, 499, 106, 58, '#0c1210')
  text(g, 'On call', 261, 515, 12, DIM)
  text(g, down.length === 0 ? 'All clear' : `${down.length} open`, 261, 536, 18, down.length ? WARN : GOOD)
  down.slice(0, 2).forEach((s, i) => text(g, s.name, 261 + i * 52, 551, 10, INK, MONO))
  block(g, 232, 562, 148, 8, '#4a5264', 14)
  block(g, 410, 540, 26, 30, '#8c4a3a', 6)
  glow(g, 306, 528, 110, 'rgba(120,170,200,0.10)')

  // The chair, turned away from the desk as if someone has just got up.
  rect(g, 252, 668, 10, 42, '#59616e')
  block(g, 220, 708, 74, 7, '#3a414d', 10)
  for (const x of [220, 284]) rect(g, x, 715, 10, 9, '#10151d')
  block(g, 210, 656, 96, 14, '#34415a', 14)
  block(g, 198, 588, 18, 74, '#2c374c', 10)

  // Coffee machine on its cabinet.
  g.save()
  g.translate(look.coffee, 0)
  block(g, 552, 590, 122, FLOOR - 590, '#3a4150', 14)
  rect(g, 612, 604, 2, 100, '#272d38')
  block(g, 574, 514, 70, 76, '#232830', 10)
  rect(g, 584, 524, 50, 14, '#10151d')
  rect(g, 596, 546, 26, 8, '#59616e')
  block(g, 598, 570, 22, 20, '#d5ded6', 4)

  g.restore()

  // A plant.
  g.save()
  g.translate(look.plant, 0)
  block(g, 806, 676, 42, 44, '#7a4a38', 8)
  for (const [dx, dy, w, h] of [[-12, -52, 26, 40], [14, -84, 22, 62], [34, -46, 24, 34], [4, -30, 40, 30]])
    block(g, 806 + dx, 676 + dy, w, h, '#2f5a40', 8)

  g.restore()

  // The cat's cushion and the cat, whose breathing is drawn above.
  block(g, 704 + look.cat, 800, 110, 20, '#5b3f56', 14)

  // Glass wall between the two rooms.
  rect(g, 862, 90, 12, FLOOR - 90, '#3d4a5c')
  rect(g, 874, 90, 8, FLOOR - 90, 'rgba(150,190,220,0.12)')

  // The server room: cable tray, switch, racks and the console cart.
  rect(g, 886, 222, right - 886, 10, '#2b343f')
  for (let x = 900; x < right; x += 34) rect(g, x, 212, 4, 20, '#2b343f')
  block(g, 1414, 122, 136, 46, '#222b35', 10)
  text(g, 'switch', 1424, 138, 12, DIM, MONO)
  for (let i = 0; i < 12; i++) rect(g, 1424 + i * 10, 148, 7, 9, '#0a0e14')

  servers.forEach((s, i) => {
    const x = rackLeft(i)
    glow(g, x + RACK.width / 2, FLOOR + 6, 90, s.state === 'trouble' ? 'rgba(240,166,58,0.22)' : 'rgba(70,120,140,0.08)')
    block(g, x, RACK.y, RACK.width, RACK.height, '#1d242e', 14)
    rect(g, x + 7, RACK.y + 34, RACK.width - 14, RACK.height - 44, '#0c1016')
    for (let u = 0; u < 11; u++) {
      const y = RACK.y + 40 + u * 37
      rect(g, x + 10, y, RACK.width - 20, 30, (u * 7 + i * 3) % 5 === 0 ? '#171d26' : '#232b37')
      for (let v = 0; v < 5; v++) rect(g, x + 38 + v * 9, y + 8, 4, 14, '#10151d')
    }
    rect(g, x + 4, RACK.y + 5, RACK.width - 8, 23, s.state === 'trouble' ? '#4a3410' : '#10151d')
    text(g, s.name, x + 12, RACK.y + 22, 15, s.state === 'trouble' ? '#ffd9a0' : INK, MONO)
  })

  block(g, 934, 786, 152, 12, '#4a5264', 16)
  rect(g, 946, 798, 8, 54, '#59616e')
  rect(g, 1064, 798, 8, 54, '#59616e')
  rect(g, 946, 832, 126, 6, '#434b58')
  for (const x of [942, 1060]) rect(g, x, 852, 16, 10, '#10151d')
  block(g, 954, 682, 112, 78, '#1b212c', 8)
  rect(g, 960, 688, 100, 66, '#0c1210')
  text(g, 'console', 968, 704, 12, DIM, MONO)
  servers.filter((s) => s.state !== 'quiet').slice(0, 3).forEach((s, i) => {
    text(g, `${s.state === 'trouble' ? '!' : '✓'} ${s.name}`, 968, 722 + i * 15, 12, s.state === 'trouble' ? WARN : GOOD, MONO)
  })
  rect(g, 1002, 760, 16, 26, '#3a414d')
  block(g, 962, 780, 92, 6, '#2e3440', 10)
}

/**
 * What moves. Each has a small canvas of its own, so only that patch of the screen is redone, and only as often as it
 * needs. Something new that moves is one more entry in this list.
 */
type Mover = { x: number; y: number; width: number; height: number; rate: number; paint: (g: Pen, now: Now) => void }

type Now = { servers: FlatServer[]; look: Look; at: number; coffeeAt: number; catAt: number }

// One run of numbers for all of them: the first few from a small seed are all near nothing.
const scatter = random(48611)
const drops = Array.from({ length: 110 }, () => ({ x: scatter() * WINDOW.width, y: scatter() * WINDOW.height, speed: 260 + scatter() * 240, length: 9 + scatter() * 16 }))

/** How hard and fast it falls, and how long each streak is; nothing on a dry night. */
const falls: Record<Look['weather'], [amount: number, speed: number, length: number]> = {
  rain: [1, 1, 1], storm: [1, 1.5, 1.5], drizzle: [0.45, 0.6, 0.5], snow: [0.8, 0.12, 0], clear: [0, 0, 0], dusk: [0, 0, 0],
}

/** Rain or snow on the glass, as one path. */
const rain: Mover = {
  ...WINDOW, rate: 30,
  paint: (g, { at, look }) => {
    const [amount, speed, length] = falls[look.weather]
    if (!amount) return
    const t = at / 1000
    g.save()
    g.beginPath()
    for (const pane of PANES) g.rect(pane.x, pane.y, pane.width, pane.height)
    g.clip()
    g.strokeStyle = 'rgba(175,200,235,0.34)'
    g.lineWidth = 1.4
    g.beginPath()
    for (const drop of drops.slice(0, Math.round(drops.length * amount))) {
      const x = WINDOW.x + drop.x, y = WINDOW.y + ((drop.y + t * drop.speed * speed) % (WINDOW.height + 30)) - 20
      g.moveTo(x, y)
      // Snow is a dot of a line.
      g.lineTo(x - drop.length * 0.18 * length, y + Math.max(2.5, drop.length * length))
    }
    g.stroke()
    g.restore()
  },
}

/** The lights down the front of one rack, and the pulse above it when it needs someone. */
const rackLights = (i: number): Mover[] => {
  const x = rackLeft(i)
  return [{
    x: x + 11, y: RACK.y + 40, width: 24, height: 11 * 37, rate: 10,
    paint: (g, { servers, at }) => {
      const s = servers[i], t = at / 1000
      for (let u = 0; u < 11; u++) {
        const y = RACK.y + 40 + u * 37 + 12
        const beat = Math.sin(t * (2 + ((u * 5 + i) % 7)) + u * 1.7 + i * 4)
        const down = s.state === 'trouble'
        rect(g, x + 14, y, 6, 6, down ? (u % 3 === 0 && Math.sin(t * 4) > -0.2 ? WARN : '#3a2a10') : s.state === 'well' ? GOOD : '#3f7a62')
        rect(g, x + 25, y, 6, 6, beat > 0.35 && !down ? '#5aa0d8' : '#1a2a38')
      }
    },
  }, {
    x, y: RACK.y - 26, width: RACK.width, height: 14, rate: 10,
    paint: (g, { servers, at }) => {
      if (servers[i].state !== 'trouble') return
      g.globalAlpha = 0.55 + 0.45 * Math.sin(at / 1000 * 3)
      rect(g, x + 36, RACK.y - 24, 24, 10, WARN)
      g.globalAlpha = 1
    },
  }]
}

const switchLights: Mover = {
  x: 1424, y: 158, width: 120, height: 6, rate: 8,
  paint: (g, { at }) => {
    for (let i = 0; i < 12; i++) rect(g, 1426 + i * 10, 159, 3, 3, Math.sin(at / 1000 * (3 + (i % 5)) + i) > 0 ? GOOD : '#203528')
  },
}

/** Steam, for a few seconds after the coffee machine is used. */
const steam: Mover = {
  x: 584, y: 460, width: 56, height: 56, rate: 15,
  paint: (g, { at, coffeeAt }) => {
    const since = at - coffeeAt
    if (since < 0 || since >= 6000) return
    g.fillStyle = 'rgba(214,224,236,0.35)'
    for (let i = 0; i < 6; i++) {
      const rise = (at / 1000 * 0.55 + i / 6) % 1
      g.globalAlpha = (1 - rise) * Math.min(1, (6000 - since) / 1500)
      g.fillRect(604 + Math.sin(rise * 7 + i) * 7, 506 - rise * 34, 6 + rise * 6, 6 + rise * 6)
    }
    g.globalAlpha = 1
  },
}

/** The cat breathes, and flicks its tail when greeted. */
const cat: Mover = {
  x: 690, y: 728, width: 140, height: 72, rate: 12,
  paint: (g, { at, catAt }) => {
    const t = at / 1000, greeted = at - catAt < 3500
    const breath = Math.sin(t * 1.6) * 2
    block(g, 726, 772 - breath, 62, 28 + breath, '#b5793f', 12)
    block(g, 710, 766, 34, 30, '#c2874a', 10)
    rect(g, 712, 758, 9, 10, '#c2874a')
    rect(g, 733, 758, 9, 10, '#c2874a')
    rect(g, 718, 778, 5, greeted ? 5 : 2, '#20160e')
    rect(g, 731, 778, 5, greeted ? 5 : 2, '#20160e')
    block(g, 788, 786 - (greeted ? Math.abs(Math.sin(t * 9)) * 12 : 0), 26, 8, '#9c6534', 6)
    if (greeted) text(g, 'purr', 748, 748, 16, '#e9c59a', MONO)
  },
}

export type Fit = { scale: number; x: number; y: number }

export type FlatOffice = {
  update: (servers: FlatServer[]) => void
  /** Stops everything that moves. */
  still: (still: boolean) => void
  /** Plays the little effect of a thing that only does something in the room. */
  poke: (id: string) => void
  dispose: () => void
}

export function createFlatOffice(host: HTMLElement, options: { servers: FlatServer[]; look: Look; still: boolean; onFit: (fit: Fit) => void }): FlatOffice {
  const canvas = () => {
    const c = document.createElement('canvas')
    c.setAttribute('aria-hidden', 'true')
    c.style.cssText = 'position:absolute;left:0;top:0'
    host.appendChild(c)
    return c
  }
  const back = canvas()
  const under = back.getContext('2d', { alpha: false })!
  let layers: { mover: Mover; canvas: HTMLCanvasElement; pen: Pen; last: number }[] = []
  const look = options.look
  // Furniture that has moved takes what moves above it along.
  const moved = (mover: Mover, by: number): Mover => ({
    ...mover, x: mover.x + by,
    paint: (g, now) => { g.save(); g.translate(by, 0); mover.paint(g, now); g.restore() },
  })
  const pouring = moved(steam, look.coffee), purring = moved(cat, look.cat)
  let servers = options.servers, still = options.still, lamp = true
  let coffeeAt = -1e9, catAt = -1e9, frame = 0, seen = true, gone = false, minute = ''

  const clock = () => new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

  const paint = (layer: (typeof layers)[number], at: number) => {
    const { mover, pen } = layer
    pen.clearRect(mover.x, mover.y, mover.width, mover.height)
    mover.paint(pen, { servers, look, at, coffeeAt: still ? -1e9 : coffeeAt, catAt })
    layer.last = at
  }
  const paintAll = (at: number) => { for (const layer of layers) paint(layer, at) }

  /** Puts a canvas over one part of the drawing, sharp at that size. */
  const place = (c: HTMLCanvasElement, g: Pen, at: { left: number; top: number; width: number; height: number }) => {
    c.width = Math.max(1, Math.round(at.width))
    c.height = Math.max(1, Math.round(at.height))
    const ratio = sharpness()
    c.style.transform = `translate(${at.left / ratio}px, ${at.top / ratio}px)`
    c.style.width = `${c.width / ratio}px`
    c.style.height = `${c.height / ratio}px`
    g.setTransform(1, 0, 0, 1, 0, 0)
  }
  // Sharper than this costs fill rate and is hardly seen.
  const sharpness = () => Math.min(devicePixelRatio || 1, 1.5)

  const draw = () => {
    const width = host.clientWidth, height = host.clientHeight
    if (!width || !height) return
    const ratio = sharpness()
    const scale = Math.min(width / SIZE.width, height / SIZE.height)
    const x = (width - SIZE.width * scale) / 2, y = (height - SIZE.height * scale) / 2
    const s = scale * ratio
    minute = clock()
    place(back, under, { left: 0, top: 0, width: width * ratio, height: height * ratio })
    under.setTransform(s, 0, 0, s, x * ratio, y * ratio)
    paintStill(under, { servers, look, lamp, time: minute, bounds: { left: -x / scale, top: -y / scale, right: (width - x) / scale, bottom: (height - y) / scale } })
    const movers = [rain, switchLights, pouring, purring, ...servers.flatMap((_, i) => rackLights(i))]
    while (layers.length > movers.length) layers.pop()!.canvas.remove()
    layers = movers.map((mover, i) => {
      const c = layers[i]?.canvas ?? canvas()
      const pen = c.getContext('2d')!
      const left = Math.floor((x + mover.x * scale) * ratio), top = Math.floor((y + mover.y * scale) * ratio)
      place(c, pen, { left, top, width: Math.ceil(mover.width * s) + 1, height: Math.ceil(mover.height * s) + 1 })
      pen.setTransform(s, 0, 0, s, x * ratio - left, y * ratio - top)
      return { mover, canvas: c, pen, last: 0 }
    })
    paintAll(still ? 0 : performance.now())
    options.onFit({ scale, x, y })
  }

  const tick = (now: number) => {
    frame = requestAnimationFrame(tick)
    if (clock() !== minute) draw()
    for (const layer of layers) {
      // A little slack, or a 60 Hz screen would skip two frames in three.
      if (now - layer.last < 1000 / layer.mover.rate - 3) continue
      // Nothing to do for steam that is not rising.
      if (layer.mover === pouring && now - coffeeAt > 6500) continue
      paint(layer, now)
    }
  }
  const run = () => {
    const wanted = !still && seen && !document.hidden && !gone
    if (wanted && !frame) frame = requestAnimationFrame(tick)
    if (!wanted && frame) { cancelAnimationFrame(frame); frame = 0 }
  }

  // With nothing moving, the clock still has to tell the time.
  const timer = setInterval(() => { if (still && !document.hidden && clock() !== minute) draw() }, 5000)
  const resize = new ResizeObserver(draw)
  resize.observe(host)
  const sight = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; run() })
  sight.observe(host)
  document.addEventListener('visibilitychange', run)
  // Text drawn before its font arrives would stay in the fallback one.
  void Promise.all([document.fonts.load(`600 14px ${MONO}`), document.fonts.load(`600 14px ${SANS}`)]).then(() => { if (!gone) draw() })
  draw()
  run()

  return {
    update: (next) => { servers = next; draw() },
    still: (value) => { still = value; draw(); run() },
    poke: (id) => {
      if (id === 'desk-lamp') { lamp = !lamp; draw() }
      if (id === 'coffee') coffeeAt = performance.now()
      if (id === 'cat') catAt = performance.now()
      if (still) paintAll(id === 'cat' ? catAt : 0)
    },
    dispose: () => {
      gone = true
      run()
      clearInterval(timer)
      resize.disconnect()
      sight.disconnect()
      document.removeEventListener('visibilitychange', run)
      back.remove()
      for (const layer of layers) layer.canvas.remove()
    },
  }
}
