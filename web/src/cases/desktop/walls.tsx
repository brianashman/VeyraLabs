/** The Windows desktop's wallpapers, all drawn in code. Only the chosen one is on the screen. */
import { useId, type ReactNode } from 'react'
import type { Wall } from '../../screens/os/personal'
import { Wallpaper } from '../../screens/os/Wallpaper'

type Stop = [offset: number, color: string]

/** A picture that fills the screen: a sky from top to bottom, and whatever lies on it. */
function Scene({ sky, children }: { sky: Stop[]; children?: ReactNode }) {
  // A thumbnail and the screen can show the same picture at once, so each needs its own names.
  const id = useId()
  return (
    <svg className="os-wall" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">{sky.map(([at, color]) => <stop key={at} offset={at} stopColor={color} />)}</linearGradient>
      <rect width="1600" height="900" fill={`url(#${id})`} />
      {children}
    </svg>
  )
}

/** Points scattered the same way every time. */
const scatter = (n: number, wide: number, high: number) => Array.from({ length: n }, (_, i) => [(i * 617 + 89) % wide, (i * i * 37 + i * 211) % high, i] as const)

/** Towers along the bottom, with a few windows lit. */
const City = () => (
  <Scene sky={[[0, '#070b18'], [0.65, '#152447'], [1, '#2d4a7a']]}>
    {scatter(70, 1600, 420).map(([x, y, i]) => <circle key={i} cx={x} cy={y} r={i % 9 ? 1.2 : 2.4} fill="#dbe6ff" opacity={0.35 + (i % 4) * 0.15} />)}
    <circle cx="1240" cy="190" r="62" fill="#e8eefc" /><circle cx="1214" cy="172" r="56" fill="#0b1226" />
    {[0, 1].map((row) => scatter(row ? 17 : 22, 100, 100).map(([jitter, lift, i]) => {
      const width = row ? 96 : 74, x = i * (row ? 98 : 76) - 20, top = (row ? 640 : 520) + lift * (row ? 1.3 : 1.8) + jitter / 2
      return (
        <g key={`${row}${i}`}>
          <rect x={x} y={top} width={width} height={900 - top} fill={row ? '#080d1c' : '#131f3d'} />
          {scatter(row ? 7 : 4, width - 22, 150).map(([wx, wy, w]) => (i + w) % 3 ? null : <rect key={w} x={x + 8 + wx} y={top + 14 + wy} width="7" height="10" fill="#f2cd7e" opacity={row ? 0.85 : 0.5} />)}
        </g>
      )
    }))}
  </Scene>
)

const Dunes = () => (
  <Scene sky={[[0, '#e9b872'], [0.5, '#f3d49b'], [1, '#f9e8c2']]}>
    <circle cx="420" cy="330" r="110" fill="#fff6df" />
    <path fill="#d99a58" d="M0 560C260 470 440 470 700 560S1200 640 1600 470V900H0z" />
    <path fill="#c17f45" d="M0 700C300 560 560 590 820 690S1340 760 1600 640V900H0z" />
    <path fill="#a96a39" d="M0 800C200 760 420 700 700 760S1250 900 1600 770V900H0z" />
    <path fill="#8d542f" d="M0 900V850C380 790 640 830 900 900z" />
  </Scene>
)

const Aurora = () => (
  <Scene sky={[[0, '#030a10'], [1, '#0c2430']]}>
    {scatter(90, 1600, 600).map(([x, y, i]) => <circle key={i} cx={x} cy={y} r={i % 11 ? 1 : 2} fill="#e6fff6" opacity={0.25 + (i % 5) * 0.12} />)}
    <g fill="none" strokeLinecap="round">
      <path stroke="#3ddc97" strokeWidth="190" opacity=".12" d="M-60 420C250 120 520 470 860 260s560-40 820-190" />
      <path stroke="#57e3b0" strokeWidth="80" opacity=".22" d="M-60 420C250 120 520 470 860 260s560-40 820-190" />
      <path stroke="#b8ffe0" strokeWidth="10" opacity=".55" d="M-60 440C250 140 520 490 860 280s560-40 820-190" />
      <path stroke="#7a8cff" strokeWidth="120" opacity=".14" d="M-60 250C300 330 560 60 900 140s520 210 780 60" />
    </g>
    <path fill="#04141a" d="M0 900V720l150-90 90 70 170-170 190 200 130-80 160 120 230-210 190 190 130-90 160 90V900z" />
  </Scene>
)

const Sea = () => (
  <Scene sky={[[0, '#4b3a6b'], [0.42, '#c9657a'], [0.62, '#f6ad83']]}>
    <circle cx="800" cy="560" r="150" fill="#ffe3b0" />
    <rect y="560" width="1600" height="340" fill="#7d4466" />
    {Array.from({ length: 9 }, (_, i) => <rect key={i} x={800 - 190 + i * 16} y={580 + i * 30} width={380 - i * 32} height={5 + i} rx="4" fill="#ffd9a6" opacity={0.85 - i * 0.07} />)}
    <path fill="#57304f" d="M0 760q200-26 400 0t400 0 400 0 400 0V900H0z" />
    <path fill="#3b2140" d="M0 830q200-24 400 0t400 0 400 0 400 0V900H0z" />
  </Scene>
)

/** Contour lines on dark paper: quiet enough to work over all day. */
const Contours = () => (
  <Scene sky={[[0, '#2a1f37'], [1, '#1a1424']]}>
    {[[430, 300], [1180, 640]].map(([cx, cy], peak) => (
      <g key={peak} fill="none" stroke="#b693d6" strokeWidth="1.6">
        {Array.from({ length: 11 }, (_, i) => {
          const r = 40 + i * 46
          return <path key={i} opacity={0.5 - i * 0.032} d={`M${cx - r} ${cy}C${cx - r} ${cy - r * 0.9} ${cx - r * 0.2} ${cy - r * 0.55} ${cx + r * 0.3} ${cy - r * 0.8}S${cx + r * 1.25} ${cy - r * 0.1} ${cx + r} ${cy + r * 0.35}S${cx + r * 0.2} ${cy + r * 0.6} ${cx - r * 0.35} ${cy + r * 0.75}S${cx - r} ${cy + r * 0.5} ${cx - r} ${cy}Z`} />
        })}
      </g>
    ))}
  </Scene>
)

export const WALLS: Wall[] = [
  { id: 'hills', name: 'Hills at dusk', accent: 'teal', Draw: Wallpaper },
  { id: 'city', name: 'City at night', accent: 'blue', Draw: City },
  { id: 'aurora', name: 'Northern lights', accent: 'green', Draw: Aurora },
  { id: 'dunes', name: 'Desert noon', accent: 'amber', Draw: Dunes },
  { id: 'sea', name: 'Sunrise at sea', accent: 'rose', Draw: Sea },
  { id: 'contours', name: 'Contour map', accent: 'plum', Draw: Contours },
]
