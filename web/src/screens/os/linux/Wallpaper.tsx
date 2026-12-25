/** Long swells seen from above, drawn in code. The colours are the look's, so light and dark are one drawing. */
<<<<<<< HEAD
export function LinuxWallpaper() {
  return (
    <svg className="os-wall lx-wall" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <defs>
        <linearGradient id="lx-sky" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--wall-top)" /><stop offset="1" stopColor="var(--wall-mid)" />
        </linearGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#lx-sky)" />
      <path fill="var(--wall-1)" d="M0 560C220 470 430 620 700 560S1080 250 1600 240V900H0z" />
      <path fill="var(--wall-2)" d="M0 660C260 590 470 740 760 680S1180 400 1600 420V900H0z" />
      <path fill="var(--wall-3)" d="M0 760C300 700 540 850 860 790S1300 570 1600 600V900H0z" />
      <path fill="var(--wall-base)" d="M0 850C340 810 620 900 980 868S1400 750 1600 770V900H0z" />
      <path fill="none" stroke="var(--wall-line)" strokeWidth="2" d="M0 560C220 470 430 620 700 560S1080 250 1600 240" />
    </svg>
  )
}
=======
const SKY = 'M0 0H1600V900H0z'
const SWELLS: [string, string][] = [
  ['--wall-1', 'M0 560C220 470 430 620 700 560S1080 250 1600 240V900H0z'],
  ['--wall-2', 'M0 660C260 590 470 740 760 680S1180 400 1600 420V900H0z'],
  ['--wall-3', 'M0 760C300 700 540 850 860 790S1300 570 1600 600V900H0z'],
  ['--wall-base', 'M0 850C340 810 620 900 980 868S1400 750 1600 770V900H0z'],
]

export function LinuxWallpaper() {
  return (
    <svg className="os-wall" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <defs>
        <linearGradient id="lx-sky" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--wall-top)' }} /><stop offset="1" style={{ stopColor: 'var(--wall-mid)' }} />
        </linearGradient>
      </defs>
      <path fill="url(#lx-sky)" d={SKY} />
      {SWELLS.map(([colour, d]) => <path key={colour} style={{ fill: `var(${colour})` }} d={d} />)}
      <path fill="none" style={{ stroke: 'var(--wall-line)' }} strokeWidth="2" d="M0 560C220 470 430 620 700 560S1080 250 1600 240" />
    </svg>
  )
}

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
  const sky = paint.createLinearGradient(0, 0, 1600, 900)
  sky.addColorStop(0, colour('--wall-top'))
  sky.addColorStop(1, colour('--wall-mid'))
  paint.fillStyle = sky
  paint.fill(new Path2D(SKY))
  for (const [name, d] of SWELLS) {
    paint.fillStyle = colour(name)
    paint.fill(new Path2D(d))
  }
  paint.fillStyle = colour('--frost-wash')
  paint.fill(new Path2D(SKY))
  return canvas.toDataURL()
}
>>>>>>> 643cb0632af512c2afa5ad853a6af020812e001c
