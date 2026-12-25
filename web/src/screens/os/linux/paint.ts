/** The wallpaper's shapes: a sky, a low light, and ridges from the far one to the near one. */
export const SKY = 'M0 0H1600V900H0z'
export const LIGHT = { x: 1130, y: 420, r: 620 }
export const RIDGES = [
  'M0 470C200 380 360 500 560 450S880 250 1100 330s330 40 500-70V900H0z',
  'M0 560C220 470 430 620 700 560S1080 330 1600 390V900H0z',
  'M0 660C260 590 470 720 760 660S1180 450 1600 500V900H0z',
  'M0 750C300 690 540 830 860 760S1300 580 1600 620V900H0z',
  'M0 840C340 790 620 890 980 850S1400 720 1600 740V900H0z',
]

/**
 * Frosted glass without live blur: the wallpaper painted once very small, which the browser smooths when it stretches
 * it, under a wash of the panel's colour.
 */
export function frost(desk: Element): string {
  const colour = (name: string) => getComputedStyle(desk).getPropertyValue(name).trim()
  const canvas = document.createElement('canvas')
  canvas.width = 48
  canvas.height = 27
  const paint = canvas.getContext('2d')!
  paint.scale(canvas.width / 1600, canvas.height / 900)
  const fill = (style: string | CanvasGradient, path = SKY) => { paint.fillStyle = style; paint.fill(new Path2D(path)) }
  const sky = paint.createLinearGradient(0, 0, 0, 900)
  sky.addColorStop(0, colour('--wall-top'))
  sky.addColorStop(.6, colour('--wall-mid'))
  fill(sky)
  const light = paint.createRadialGradient(LIGHT.x, LIGHT.y, 0, LIGHT.x, LIGHT.y, LIGHT.r)
  light.addColorStop(0, colour('--wall-light'))
  light.addColorStop(1, 'transparent')
  fill(light)
  RIDGES.forEach((d, n) => fill(colour(`--wall-${n + 1}`), d))
  fill(colour('--frost-wash'))
  return canvas.toDataURL()
}
