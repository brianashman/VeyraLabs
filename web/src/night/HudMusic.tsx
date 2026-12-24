import { Music, SkipForward } from 'lucide-react'
import { useEffect, useState } from 'react'
import { cn } from '../components/ui'
import { useKeys } from './hudKeys'
import { tracks } from './playlist'
import type { SoundChoice } from './sound'

/**
 * The music, always in reach: M switches it, N takes the next track, comma and full stop turn it down and up.
 * While walking it is only a small mark; with the mouse free it has its controls.
 */
export default function HudMusic({ choice, choose, track, skip, small }: {
  choice: SoundChoice; choose: (next: SoundChoice) => void; track: number; skip: () => void; small: boolean
}) {
  const [named, setNamed] = useState(false)
  const on = choice.music
  const toggle = () => choose({ ...choice, music: !on })
  const level = (n: number) => choose({ ...choice, musicVolume: Math.round(Math.min(1, Math.max(0, n)) * 100) / 100 })
  useKeys((key) => {
    if (key === 'm') toggle()
    else if (on && key === 'n') skip()
    else if (on && (key === ',' || key === '.')) level(choice.musicVolume + (key === ',' ? -0.1 : 0.1))
  })
  // What is playing is said for a few seconds when it changes.
  useEffect(() => {
    setNamed(on)
    if (!on) return
    const away = setTimeout(() => setNamed(false), 5000)
    return () => clearTimeout(away)
  }, [on, track, choice.musicVolume])
  const quiet = 'flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-muted hover:text-ink'
  return (
    <div role="group" aria-label="Music" onMouseDown={(e) => { if (!(e.target instanceof HTMLInputElement)) e.preventDefault() }} className="relative flex items-center gap-3">
      <p role="status" className={cn('hud-veil hud-small pointer-events-none absolute bottom-full left-0 mb-6 whitespace-nowrap transition-opacity duration-500', !named && 'opacity-0')}>
        {on && <>Track {track + 1} of {tracks.length} · volume {Math.round(choice.musicVolume * 100)} · <span className="text-muted">Music: Stable Audio</span></>}
      </p>
      <button type="button" aria-pressed={on} aria-label={`Music ${on ? 'on' : 'off'}`} onClick={toggle} title="Music (M)" className={quiet}>
        <Music size={16} aria-hidden className={on ? 'text-accent' : ''} />
        {!small && <span>Music {on ? 'on' : 'off'}</span>}
        <kbd>M</kbd>
      </button>
      {on && !small && (
        <>
          <button type="button" onClick={skip} title="Next track (N)" aria-label="Next track" className={quiet}>
            <SkipForward size={16} aria-hidden /> <kbd>N</kbd>
          </button>
          <span className="w-20" title="Music volume (comma and full stop)">
            <input type="range" aria-label="Music volume" min={0} max={100} value={Math.round(choice.musicVolume * 100)} onChange={(e) => level(Number(e.target.value) / 100)} />
          </span>
        </>
      )}
    </div>
  )
}
