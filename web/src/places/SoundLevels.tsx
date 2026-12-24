import { useState } from 'react'
import { Button } from '../components/ui'
import { levels, type Levels } from './sound'

/** The volumes of a 3D place and its music. */
export function SoundControls({ change }: { change: (next: Levels) => void }) {
  const [now, setNow] = useState(levels)
  const set = (next: Levels) => {
    setNow(next)
    change(next)
  }
  const slider = (key: 'effects' | 'ambience' | 'musicVolume', name: string) => (
    <label className="flex items-center justify-between gap-3 text-sm">
      {name}
      <input type="range" min={0} max={1} step={0.05} value={now[key]} onChange={(e) => set({ ...now, [key]: Number(e.target.value) })} />
    </label>
  )
  const tick = (key: 'music' | 'muted', name: string) => (
    <label className="flex items-center justify-between gap-3 text-sm">{name}<input type="checkbox" checked={now[key]} onChange={(e) => set({ ...now, [key]: e.target.checked })} /></label>
  )
  return (
    <div className="flex flex-col gap-2">
      {slider('effects', 'Effects')}
      {slider('ambience', 'The room')}
      {tick('music', 'Music (M)')}
      {now.music && slider('musicVolume', 'Music volume')}
      {tick('muted', 'Mute effects and room')}
      {now.music && <p className="text-xs text-muted">Music: Stable Audio</p>}
    </div>
  )
}

/** The same behind one button, for the rooms that have no phone to put it on. */
export function SoundLevels({ change }: { change: (next: Levels) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <Button size="sm" variant="secondary" className="bg-surface" aria-expanded={open} onClick={() => setOpen(!open)}>Sound</Button>
      {open && <div className="absolute right-0 top-full z-20 mt-2 w-64 border border-line bg-surface p-3"><SoundControls change={change} /></div>}
    </div>
  )
}
