import { Music, SkipForward } from 'lucide-react'
import { useEffect, useState } from 'react'
import { cn } from '../components/ui'
import { useKeys } from './hudKeys'
import type { SoundChoice } from './sound'

/** The music, always in reach: M switches it, N takes the next track, comma and full stop turn it down and up. */
export default function HudMusic({ choice, choose, track, skip }: { choice: SoundChoice; choose: (next: SoundChoice) => void; track: number; skip: () => void }) {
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
  const quiet = 'cursor-pointer px-2 py-1.5 text-muted hover:text-ink'
  return (
    <div role="group" aria-label="Music" onMouseDown={(e) => { if (!(e.target instanceof HTMLInputElement)) e.preventDefault() }} className="night-hud relative flex items-center border border-line bg-surface/90 px-1 text-sm">
      <p role="status" className={cn('pointer-events-none absolute bottom-full left-0 mb-1 border border-line bg-surface/95 px-2.5 py-1 whitespace-nowrap night-fade', !named && 'opacity-0')}>
        {on && <>Track {track + 1} of 4 · volume {Math.round(choice.musicVolume * 100)} · <span className="text-muted">Music: Stable Audio</span></>}
      </p>
      <button type="button" aria-pressed={on} onClick={toggle} title="Music (M)" className={cn(quiet, 'flex items-center gap-1.5 whitespace-nowrap', on && 'text-ink')}>
        <Music size={14} aria-hidden className={on ? 'text-accent' : ''} />
        Music {on ? 'on' : 'off'} <kbd>M</kbd>
      </button>
      {on && (
        <>
          <button type="button" onClick={skip} title="Next track (N)" aria-label="Next track" className={cn(quiet, 'flex items-center gap-1')}>
            <SkipForward size={14} aria-hidden /> <kbd>N</kbd>
          </button>
          <span className="w-20 px-1" title="Music volume (comma and full stop)">
            <input type="range" aria-label="Music volume" min={0} max={100} value={Math.round(choice.musicVolume * 100)} onChange={(e) => level(Number(e.target.value) / 100)} />
          </span>
        </>
      )}
    </div>
  )
}
