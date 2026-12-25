import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/ui'
import { usePrefs, type Prefs } from '../lib/prefs'
import { inUse } from './inUse'
import { actions, feel } from './feel'
import { settings } from '../lib/settings'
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
  const tick = (key: 'invertLook' | 'crosshair' | 'aimOutline' | 'placeHints' | 'pauseHidden' | 'placeShadows', name: string) => (
    <label className="flex items-center justify-between gap-3 text-sm">{name}<input type="checkbox" checked={prefs[key]} onChange={(e) => set({ [key]: e.target.checked })} /></label>
  )
  const choice = <K extends 'nightQuality' | 'incidentPace'>(key: K, name: string, options: [Prefs[K], string][]) => (
    <label className="flex items-center justify-between gap-3 text-sm">
      {name}
      <select className="border border-line bg-surface px-1 py-0.5" value={prefs[key]} onChange={(e) => set({ [key]: e.target.value })}>
        {options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
  )
  return (
    <div className="flex flex-col gap-2">
      {choice('nightQuality', 'Quality', [['auto', 'For this computer'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']])}
      {prefs.nightQuality === 'auto' && <p className="text-xs text-muted">Drawing: {inUse.name}</p>}
      {slider('brightness', 'Brightness', 70, 150, 10)}
      {slider('fieldOfView', 'Field of view', 60, 100, 2)}
      {slider('nightLook', 'Mouse speed', 0.25, 3, 0.25)}
      {tick('invertLook', 'Invert up and down')}
      {slider('nightWalk', 'Walking speed', 0.5, 2, 0.25)}
      {tick('placeShadows', 'Shadows')}
      {tick('crosshair', 'Dot in the middle')}
      {tick('aimOutline', 'Outline usable things')}
      {choice('incidentPace', 'Incident speed', [['calm', 'Half'], ['normal', 'Normal'], ['fast', 'Double']])}
      {tick('pauseHidden', 'Pause when hidden')}
      {tick('placeHints', 'Hints on the phone')}
      <KeyControls />
      <Link to="/settings/all?q=3d" className="link text-sm">All settings</Link>
    </div>
  )
}

/** The keys, each changed by pressing the new one. A letter can only do one thing. */
export function KeyControls() {
  const { prefs, set } = usePrefs()
  const [waiting, setWaiting] = useState<(typeof actions)[number]['id']>()
  const [refused, setRefused] = useState('')
  useEffect(() => {
    if (!waiting) return
    // Keeps the key being chosen from also doing what it does now.
    feel.binding = true
    const press = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopImmediatePropagation()
      const letter = e.key.toLowerCase()
      if (letter === 'escape') return setWaiting(undefined)
      // Running is held down with the others, so Shift suits it.
      if (!/^[a-z]$/.test(letter) && !(letter === 'shift' && waiting === 'keyRun')) return setRefused(waiting === 'keyRun' ? 'Choose Shift or a letter. Escape cancels.' : 'Only letters can be chosen. Escape cancels.')
      const other = actions.find((a) => a.id !== waiting && prefs[a.id] === letter)
      if (other) return setRefused(`${letter.toUpperCase()} is already used for “${other.name}”. Change that one first, or press another letter.`)
      set({ [waiting]: letter })
      setWaiting(undefined)
    }
    // Straight from the window: this list is read inside the menu, whose keys the room does not hear.
    window.addEventListener('keydown', press, true)
    return () => {
      feel.binding = false
      window.removeEventListener('keydown', press, true)
    }
  }, [waiting, prefs, set])
  // The All settings page and the AI can give one letter to two actions, so that is said here too.
  const twice = actions.filter((a) => actions.some((b) => b !== a && prefs[b.id] === prefs[a.id]))
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="text-sm font-semibold">Keys</legend>
      {actions.map((a) => (
        <div key={a.id} className="flex items-center justify-between gap-3 text-sm">
          {a.name}
          <button type="button" aria-label={waiting === a.id ? `${a.name}: press a ${a.id === 'keyRun' ? 'key' : 'letter'}` : `${a.name}: ${prefs[a.id].toUpperCase()}. Change`} onClick={() => { setRefused(''); setWaiting(a.id) }} className="min-w-8 cursor-pointer border border-line px-2 py-0.5 uppercase">{waiting === a.id ? a.id === 'keyRun' ? 'Press a key' : 'Press a letter' : prefs[a.id]}</button>
        </div>
      ))}
      {waiting && refused && <p role="alert" className="text-xs text-warn">{refused}</p>}
      {twice.length > 0 && <p role="alert" className="text-xs text-warn">One letter has two uses: {twice.map((a) => a.name).join(' and ')}. Only the first works.</p>}
      <p className="text-xs text-muted">The arrows also walk. Esc opens the menu, Tab the notebook and ? this list. N takes the next track; comma and full stop change its volume.</p>
      <button type="button" className="link cursor-pointer self-start text-sm" onClick={() => set(Object.fromEntries(actions.map((a) => [a.id, settings.find((s) => s.id === a.id)!.default as string])))}>Reset the keys</button>
    </fieldset>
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
