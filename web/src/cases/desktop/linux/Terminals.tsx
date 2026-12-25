/** The terminal window: tabs, two shells side by side, and a choice of colors. All are shells on the same machine. */
import { useState } from 'react'
import Terminal from '../../../components/Terminal'
import { terminalSchemes } from '../../../lib/terminal'
import { Tabbed } from '../../../screens/os/apps/Tabbed'

type Colours = NonNullable<Parameters<typeof Terminal>[0]['colours']>
const dark = terminalSchemes.dark.theme

/** Kept in this browser for the desktop only; the app's own terminal setting is left alone. */
const choices: Record<string, Colours | undefined> = {
  // The desktop's own, the colour behind a terminal window (--term-back), so the window is one surface.
  Desktop: { name: 'Desktop', bar: 'border-white/10 text-[#9fa9bd]', theme: { ...dark, background: '#111723', foreground: '#e3e8f2', cursor: '#e3e8f2', selectionBackground: '#2b3b5c' } },
  'As in the app': undefined,
  Dark: terminalSchemes.dark,
  Light: terminalSchemes.light,
  'High contrast': terminalSchemes.contrast,
  Ocean: { name: 'Ocean', bar: 'border-white/10 text-[#9fb6cc]', theme: { ...dark, background: '#0d1b2a', foreground: '#dbe7f3', cursor: '#7fd1ff', selectionBackground: '#27496d' } },
  Amber: { name: 'Amber', bar: 'border-white/10 text-[#c9a66b]', theme: { ...dark, background: '#181206', foreground: '#ffcc73', cursor: '#ffcc73', selectionBackground: '#4a3a17' } },
  Green: { name: 'Green', bar: 'border-white/10 text-[#8fb996]', theme: { ...dark, background: '#06120a', foreground: '#8ef0a0', cursor: '#8ef0a0', selectionBackground: '#1d4a2b' } },
}
const KEPT = 'veyralabs.desk.terminal'

export function Terminals({ attempt }: { attempt: string }) {
  const [choice, setChoice] = useState(() => { const kept = localStorage.getItem(KEPT) ?? ''; return kept in choices ? kept : 'Desktop' })
  return (
    <Tabbed name="Terminal" make={(key) => <div key={key}><Terminal attemptId={attempt} colours={choices[choice]} short /></div>}
      tools={(
        <select aria-label="Terminal colors" value={choice} onChange={(e) => { setChoice(e.target.value); localStorage.setItem(KEPT, e.target.value) }}>
          {Object.keys(choices).map((name) => <option key={name}>{name}</option>)}
        </select>
      )} />
  )
}
