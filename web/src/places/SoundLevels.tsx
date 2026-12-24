import { useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/ui'
import { usePrefs, type Prefs } from '../lib/prefs'
import { inUse } from './quality'
import { levels, type Levels } from './sound'

/** The volumes of a 3D place and its music. */
export function SoundControls({ change }: { change: (next: Levels) => void }) {
  const [now, setNow] = useState(levels)
  const set = (next: Levels) => {
    setNow(next)
    change(next)
  }
  const slider = (key: 'effects' | 'ambience' | 'calls' | 'musicVolume', name: string) => (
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
      {slider('calls', 'Phone')}
      {tick('music', 'Music (M)')}
      {now.music && slider('musicVolume', 'Music volume')}
      {tick('muted', 'Mute all but music')}
      {now.music && <p className="text-xs text-muted">Music: Stable Audio</p>}
    </div>
  )
}

/** How the place looks and how you move in it. The rest, such as text size, is in All settings. */
export function ViewControls() {
  const { prefs, set } = usePrefs()
  const slider = (key: 'nightLook' | 'nightWalk' | 'fieldOfView' | 'brightness', name: string, min: number, max: number, step: number) => (
    <label className="flex items-center justify-between gap-3 text-sm">
      {name}
      <input type="range" min={min} max={max} step={step} value={prefs[key]} onChange={(e) => set({ [key]: Number(e.target.value) })} />
    </label>
  )
  const tick = (key: 'invertLook' | 'crosshair' | 'aimOutline' | 'placeHints' | 'pauseHidden', name: string) => (
    <label className="flex items-center justify-between gap-3 text-sm">{name}<input type="checkbox" checked={prefs[key]} onChange={(e) => set({ [key]: e.target.checked })} /></label>
  )
  const choice = <K extends 'nightQuality' | 'walkKeys' | 'incidentPace'>(key: K, name: string, options: [Prefs[K], string][]) => (
    <label className="flex items-center justify-between gap-3 text-sm">
      {name}
      <select className="border border-line bg-surface px-1 py-0.5" value={prefs[key]} onChange={(e) => set({ [key]: e.target.value })}>
        {options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
  )
  return (
    <div className="flex flex-col gap-2">
      {choice('nightQuality', 'Quality', [['auto', 'Automatic'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']])}
      {prefs.nightQuality === 'auto' && <p className="text-xs text-muted">Drawing now: {inUse.name}</p>}
      {slider('brightness', 'Brightness', 70, 150, 10)}
      {slider('fieldOfView', 'Field of view', 60, 100, 2)}
      {slider('nightLook', 'Mouse speed', 0.25, 3, 0.25)}
      {tick('invertLook', 'Invert up and down')}
      {slider('nightWalk', 'Walking speed', 0.5, 2, 0.25)}
      {choice('walkKeys', 'Walking keys', [['wasd', 'W A S D'], ['zqsd', 'Z Q S D']])}
      {tick('crosshair', 'Dot in the middle')}
      {tick('aimOutline', 'Outline usable things')}
      {choice('incidentPace', 'Incident speed', [['calm', 'Half'], ['normal', 'Normal'], ['fast', 'Double']])}
      {tick('pauseHidden', 'Pause when hidden')}
      {tick('placeHints', 'Hints on the phone')}
      <Link to="/settings/all?q=3d" className="link text-sm">All settings</Link>
    </div>
  )
}

/** Sound and view behind one button, for the rooms that have no phone to put them on. */
export function SoundLevels({ change }: { change: (next: Levels) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <Button size="sm" variant="secondary" className="bg-surface" aria-expanded={open} onClick={() => setOpen(!open)}>Settings</Button>
      {open && (
        <div className="absolute right-0 top-full z-20 mt-2 flex max-h-[70vh] w-72 flex-col gap-3 overflow-y-auto border border-line bg-surface p-3">
          <SoundControls change={change} />
          <hr className="border-line" />
          <ViewControls />
        </div>
      )}
    </div>
  )
}
