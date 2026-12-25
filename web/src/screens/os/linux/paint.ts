/**
 * The Linux wallpapers, each drawn by code on a 1600 by 900 sheet. A wallpaper is painted once when it is chosen, at
 * the size of the screen, and never again each frame. The same painting makes its small preview and the frosted glass.
 */
type Paint = CanvasRenderingContext2D
export type Wall = {
  id: string
  name: string
  /** The accent that goes with it, on light windows and on dark ones. */
  accent: [light: string, dark: string]
  /** The colour along its foot, which carries on behind the dock. */
  base: (dark: boolean) => string
  paint: (p: Paint, dark: boolean) => void
}

const W = 1600, H = 900

/** The same numbers every time, so a wallpaper is the same picture each time it is painted. */
const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

function fade(p: Paint, stops: string[], x0 = 0, y0 = 0, x1 = 0, y1 = H) {
  const g = p.createLinearGradient(x0, y0, x1, y1)
  stops.forEach((colour, i) => g.addColorStop(i / (stops.length - 1), colour))
  return g
}
function fill(p: Paint, style: string | CanvasGradient, path?: string) {
  p.fillStyle = style
  if (path) p.fill(new Path2D(path))
  else p.fillRect(0, 0, W, H)
}
function glow(p: Paint, x: number, y: number, r: number, colour: string) {
  const g = p.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, colour)
  g.addColorStop(1, `${colour.slice(0, 7)}00`)
  p.fillStyle = g
  p.fillRect(x - r, y - r, 2 * r, 2 * r)
}
function dot(p: Paint, x: number, y: number, r: number, colour: string) {
  p.fillStyle = colour
  p.beginPath()
  p.arc(x, y, r, 0, 2 * Math.PI)
  p.fill()
}

/** Also drawn on the screens in the rooms. */
export const LIGHT = { x: 1130, y: 420, r: 620 }
export const RIDGES = [
  'M0 470C200 380 360 500 560 450S880 250 1100 330s330 40 500-70V900H0z',
  'M0 560C220 470 430 620 700 560S1080 330 1600 390V900H0z',
  'M0 660C260 590 470 720 760 660S1180 450 1600 500V900H0z',
  'M0 750C300 690 540 830 860 760S1300 580 1600 620V900H0z',
  'M0 840C340 790 620 890 980 850S1400 720 1600 740V900H0z',
]

const ridges: Wall = {
  id: 'ridges', name: 'Ridges', accent: ['#2763c4', '#6ea2f5'],
  base: (dark) => dark ? '#081320' : '#416f93',
  paint(p, dark) {
    fill(p, fade(p, dark ? ['#0b1026', '#2b2a5e', '#2b2a5e'] : ['#c9d8f2', '#f6dfd3', '#f6dfd3']))
    glow(p, 1130, 420, 620, dark ? '#c96f8a99' : '#fff1d6ff')
    const colours = dark
      ? [['#4a447e', '#2f2d5c'], ['#35467a', '#222b55'], ['#22456a', '#172a48'], ['#163852', '#0f2035'], ['#0c2233', '#081320']]
      : [['#bcc3e4', '#d9d3ea'], ['#97abd8', '#c0c6e4'], ['#6f93c4', '#9fb3da'], ['#47759f', '#7698c2'], ['#27506f', '#416f93']]
    p.strokeStyle = dark ? '#ffffff1f' : '#ffffff99'
    p.lineWidth = 1.5
    RIDGES.forEach((d, n) => {
      const top = [360, 400, 500, 610, 730][n]
      fill(p, fade(p, colours[n], 0, top, 0, top + 300), d)
      p.stroke(new Path2D(d))
    })
  },
}

const city: Wall = {
  id: 'city', name: 'City in rain', accent: ['#b0366b', '#f27fae'],
  base: () => '#070a14',
  paint(p) {
    const at = dice(7)
    fill(p, fade(p, ['#0a0f22', '#1b1c3d', '#4a2747']))
    glow(p, 420, 760, 620, '#d9528066')
    glow(p, 1320, 800, 540, '#3fb6c955')
    // Three rows of towers, each nearer one darker, with some windows lit.
    for (const [row, colour, high, lit] of [[0, '#232748', 420, .1], [1, '#151a33', 330, .16], [2, '#0a0e1d', 220, .12]] as const) {
      for (let x = -20 - row * 30; x < W;) {
        const wide = 60 + at() * 90, top = H - 90 - high * (.45 + at() * .75) + row * 30
        p.fillStyle = colour
        p.fillRect(x, top, wide, H - top)
        if (at() > .7) p.fillRect(x + wide / 2 - 2, top - 30, 4, 30)
        for (let y = top + 14; y < H - 100; y += 18) {
          for (let wx = x + 10; wx < x + wide - 12; wx += 16) {
            if (at() > lit) continue
            p.fillStyle = at() > .25 ? '#ffd68acc' : '#8fe3f0cc'
            p.fillRect(wx, y, 6, 8)
          }
        }
        x += wide + 4 + at() * 10
      }
    }
    fill(p, fade(p, ['#07102000', '#070a14'], 0, 760, 0, 880))
    p.strokeStyle = '#cfe2ff33'
    p.lineWidth = 1.2
    p.beginPath()
    for (let n = 0; n < 520; n++) {
      const x = at() * (W + 100), y = at() * H, long = 14 + at() * 26
      p.moveTo(x, y)
      p.lineTo(x - long * .22, y + long)
    }
    p.stroke()
  },
}

const circuit: Wall = {
  id: 'circuit', name: 'Circuit', accent: ['#14766a', '#4fd1bd'],
  base: (dark) => dark ? '#06181a' : '#cfe4df',
  paint(p, dark) {
    const at = dice(23), step = 40
    fill(p, fade(p, dark ? ['#0b2a2c', '#06181a'] : ['#eef7f4', '#cfe4df'], 0, 0, W, H))
    glow(p, 1150, 300, 700, dark ? '#1f8f8055' : '#ffffffcc')
    p.lineWidth = 3
    p.lineCap = 'round'
    p.lineJoin = 'round'
    // Tracks run along the grid and turn at half a right angle, ending in pads.
    for (let n = 0; n < 90; n++) {
      let x = Math.round(at() * W / step) * step, y = Math.round(at() * H / step) * step
      const colour = at() > .85 ? (dark ? '#5ee6cf' : '#1d8f7f') : (dark ? '#2a6f6a' : '#8fc4ba')
      p.strokeStyle = colour
      p.beginPath()
      p.moveTo(x, y)
      const from = [x, y]
      for (let leg = 0; leg < 3; leg++) {
        const long = (1 + Math.floor(at() * 4)) * step, way = at()
        if (way < .4) x += long
        else if (way < .65) y += long
        else if (way < .82) { x += long / 2; y += long / 2 }
        else { x += long / 2; y -= long / 2 }
        p.lineTo(x, y)
      }
      p.stroke()
      for (const [px, py] of [from, [x, y]]) {
        dot(p, px, py, 7, colour)
        dot(p, px, py, 3, dark ? '#06181a' : '#eef7f4')
      }
    }
    for (const [x, y, size] of [[1080, 240, 160], [320, 600, 120]]) {
      p.fillStyle = dark ? '#0f3a3b' : '#b5d9d1'
      p.strokeStyle = dark ? '#5ee6cf88' : '#1d8f7f88'
      p.beginPath()
      p.roundRect(x, y, size, size, 14)
      p.fill()
      p.stroke()
      for (let pin = 20; pin < size - 10; pin += 20) {
        p.fillStyle = dark ? '#5ee6cf88' : '#1d8f7f88'
        for (const [px, py, wide, high] of [[x + pin, y - 14, 6, 14], [x + pin, y + size, 6, 14], [x - 14, y + pin, 14, 6], [x + size, y + pin, 14, 6]]) p.fillRect(px, py, wide, high)
      }
    }
  },
}

const waves: Wall = {
  id: 'waves', name: 'Waves', accent: ['#a34a1f', '#ff9d6c'],
  base: (dark) => dark ? '#3a1230' : '#d9634f',
  paint(p, dark) {
    const colours = dark
      ? ['#140f2b', '#2a1745', '#4b1d52', '#6d2455', '#8a2f4d', '#6a1f43', '#3a1230']
      : ['#fdf0dc', '#fbdcb6', '#f7bf92', '#f0a077', '#e88565', '#e27257', '#d9634f']
    fill(p, colours[0])
    for (let n = 1; n < colours.length; n++) {
      const y = 140 + n * 105, swing = n % 2 ? 130 : -130
      fill(p, colours[n], `M0 ${y}C260 ${y - swing} 520 ${y - swing} 800 ${y}S1340 ${y + swing} 1600 ${y}V900H0z`)
    }
  },
}

const stars: Wall = {
  id: 'stars', name: 'Starry sky', accent: ['#5b4bb7', '#a99bff'],
  base: () => '#060914',
  paint(p) {
    const at = dice(91)
    fill(p, fade(p, ['#04060f', '#0d1230', '#2a2353']))
    // The band of the galaxy, from soft patches and many faint stars.
    for (let n = 0; n < 26; n++) {
      const t = n / 25
      glow(p, 100 + t * 1400 + (at() - .5) * 160, 760 - t * 640 + (at() - .5) * 120, 110 + at() * 130, at() > .5 ? '#7d6bd122' : '#4f8ac922')
    }
    for (let n = 0; n < 1500; n++) {
      const t = at(), near = n < 800
      const x = near ? 100 + t * 1400 + (at() - .5) * (at() * 340) : at() * W
      const y = near ? 760 - t * 640 + (at() - .5) * (at() * 340) : at() * H * .92
      dot(p, x, y, at() * at() * 1.6 + .35, at() > .9 ? '#ffd9b0' : at() > .6 ? '#ffffff' : '#c8d4ff99')
    }
    for (let n = 0; n < 12; n++) {
      const x = at() * W, y = at() * H * .7
      glow(p, x, y, 14, '#dfe6ff88')
      dot(p, x, y, 2.2, '#ffffff')
    }
    fill(p, '#060914', 'M0 800C180 760 260 800 420 790S700 720 860 770s300 50 420 0 220-30 320-10V900H0z')
  },
}

const plain: Wall = {
  id: 'plain', name: 'Plain', accent: ['#4a5568', '#aab4c8'],
  base: (dark) => dark ? '#171c27' : '#c9d0dc',
  paint(p, dark) {
    fill(p, fade(p, dark ? ['#252c3b', '#171c27'] : ['#e8ecf2', '#c9d0dc']))
  },
}

export const WALLS = [ridges, city, circuit, waves, stars, plain]
export const wallOf = (id: string) => WALLS.find((wall) => wall.id === id) ?? ridges

/** Paints a wallpaper over a whole canvas, cropped from the top and sides as a picture that fills the screen is. */
export function paintWall(canvas: HTMLCanvasElement, wall: Wall, dark: boolean) {
  const p = canvas.getContext('2d')!
  const scale = Math.max(canvas.width / W, canvas.height / H)
  p.setTransform(scale, 0, 0, scale, (canvas.width - W * scale) / 2, canvas.height - H * scale)
  wall.paint(p, dark)
  return p
}

/**
 * Frosted glass without live blur: the wallpaper painted once small and blurred, under a wash of the panel's colour.
 */
export function frost(wall: Wall, dark: boolean): string {
  const sharp = document.createElement('canvas'), soft = document.createElement('canvas')
  sharp.width = soft.width = 320
  sharp.height = soft.height = 180
  paintWall(sharp, wall, dark)
  const p = soft.getContext('2d')!
  p.filter = 'blur(9px)'
  // A little larger than the sheet, so the blur has something to take from at the edges.
  p.drawImage(sharp, -18, -10, 356, 200)
  p.filter = 'none'
  p.fillStyle = dark ? '#1a2030cc' : '#f7f9fccc'
  p.fillRect(0, 0, 320, 180)
  return soft.toDataURL()
}
