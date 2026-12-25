/** Long swells seen from above, drawn in code. The colours are the look's, so light and dark are one drawing. */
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
