import { keyName } from '../places/feel'
import { useEffect, useState } from 'react'
import { useKeys } from './hudKeys'

const SEEN = 'veyralabs.night.keys'
const keys: [string[], string][] = [
  [['W', 'A', 'S', 'D'], 'walk'], [['E'], 'use what is in front of you'], [[keyName('p')], 'the phone'], [['M'], 'music'],
  [['H'], 'hint, on the phone'], [['C'], 'check, on the phone'], [['N'], 'next track, on the phone'], [['Esc'], 'free the mouse'], [['?'], 'these keys'],
]

/** Every key, for a few seconds on a first visit and after that when asked for with ?. */
export default function HudKeyList({ ready, shown, setShown }: { ready: boolean; shown: boolean; setShown: (shown: boolean) => void }) {
  const [first] = useState(() => !localStorage.getItem(SEEN))
  useEffect(() => {
    if (!ready || !first) return
    localStorage.setItem(SEEN, '1')
    setShown(true)
    const away = setTimeout(() => setShown(false), 10000)
    return () => clearTimeout(away)
  }, [ready, first, setShown])
  useKeys((key) => {
    if (key === '?') setShown(!shown)
    else if (key === 'escape') setShown(false)
  })
  if (!shown) return null
  return (
    <ul aria-label="Keys" className="night-hud hud-veil pointer-events-none absolute bottom-24 left-1/2 grid w-max -translate-x-1/2 grid-cols-2 gap-x-10 gap-y-1 max-md:hidden">
      {keys.map(([names, does]) => (
        <li key={does} className="flex items-center gap-2">
          <span className="flex w-28 justify-end gap-1">{names.map((n) => <kbd key={n}>{n}</kbd>)}</span> <span className="text-muted">{does}</span>
        </li>
      ))}
    </ul>
  )
}
