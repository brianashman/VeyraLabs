/** Ridges at first or last light, drawn in code. The colours are the look's, so light and dark are one drawing. */
import { LIGHT, RIDGES, SKY } from './paint'

export function LinuxWallpaper() {
  return (
    <svg className="os-wall" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <defs>
        <linearGradient id="lx-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--wall-top)' }} /><stop offset=".6" style={{ stopColor: 'var(--wall-mid)' }} />
        </linearGradient>
        <radialGradient id="lx-light" gradientUnits="userSpaceOnUse" cx={LIGHT.x} cy={LIGHT.y} r={LIGHT.r}>
          <stop offset="0" style={{ stopColor: 'var(--wall-light)' }} /><stop offset="1" style={{ stopColor: 'var(--wall-light)', stopOpacity: 0 }} />
        </radialGradient>
        {/* Each ridge catches the light along its crest and sinks into mist below. */}
        {RIDGES.map((_, n) => (
          <linearGradient key={n} id={`lx-ridge-${n}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: `var(--wall-${n + 1})` }} /><stop offset=".75" style={{ stopColor: `var(--wall-${n + 1}-low)` }} />
          </linearGradient>
        ))}
      </defs>
      <path fill="url(#lx-sky)" d={SKY} />
      <path fill="url(#lx-light)" d={SKY} />
      {RIDGES.map((d, n) => <path key={d} fill={`url(#lx-ridge-${n})`} style={{ stroke: 'var(--wall-line)', strokeWidth: 1.5 }} d={d} />)}
    </svg>
  )
}
