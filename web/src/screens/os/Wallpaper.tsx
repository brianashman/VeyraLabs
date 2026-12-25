import { useId } from 'react'

/** Hills at dusk, drawn in code: nothing to download, and it costs nothing once painted. */
export function Wallpaper() {
  const id = useId()
  return (
    <svg className="os-wall" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1c3140" /><stop offset=".55" stopColor="#3d6468" /><stop offset="1" stopColor="#9bb5a6" />
        </linearGradient>
        <radialGradient id={`${id}sun`}>
          <stop offset="0" stopColor="#f3e3bd" stopOpacity=".85" /><stop offset=".22" stopColor="#f3e3bd" stopOpacity=".35" /><stop offset="1" stopColor="#f3e3bd" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1600" height="900" fill={`url(#${id}sky)`} />
      <circle cx="1120" cy="520" r="330" fill={`url(#${id}sun)`} />
      <path fill="#4f7670" d="M0 640C180 590 300 520 470 548S760 660 930 610s300-150 440-132 170 70 230 84V900H0z" />
      <path fill="#365a56" d="M0 700c150-46 280-20 420 6s270-10 420-60 280-8 400 40 250 20 360-24V900H0z" />
      <path fill="#23413f" d="M0 790c200-70 360-48 520-6s300 34 470-22 330-42 610 28V900H0z" />
      <path fill="#152c2d" d="M0 850c240-44 430-10 640 8s420-52 620-46 240 30 340 44v44H0z" />
    </svg>
  )
}
