import { useState } from 'react'
import { Button } from '../components/ui'
import { levels, type Levels } from './sound'

/** The volumes of a 3D place and its music, behind one button. */
export function SoundLevels({ change }: { change: (next: Levels) => void }) {
  const [open, setOpen] = useState(false)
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
  return (
    <div className="relative">
      <Button size="sm" variant="secondary" className="bg-surface" aria-expanded={open} onClick={() => { setNow(levels()); setOpen(!open) }}>Sound</Button>
      {open && (
        <div className="absolute right-0 top-full mt-2 w-64 space-y-2 border border-line bg-surface p-3">
          {slider('effects', 'Effects')}
          {slider('ambience', 'The room')}
          <label className="flex items-center justify-between gap-3 text-sm">Music (M)<input type="checkbox" checked={now.music} onChange={(e) => set({ ...now, music: e.target.checked })} /></label>
          {now.music && slider('musicVolume', 'Music volume')}
          <label className="flex items-center justify-between gap-3 text-sm">Mute effects and room<input type="checkbox" checked={now.muted} onChange={(e) => set({ ...now, muted: e.target.checked })} /></label>
          {now.music && <p className="text-xs text-muted">Music: Stable Audio</p>}
        </div>
      )}
    </div>
  )
}
