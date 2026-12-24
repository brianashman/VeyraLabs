import { SoundLevels } from './SoundLevels'
import type { Levels } from './sound'
/**
 * What every place shows over its 3D room, so moving between places feels the same: the title corner, the two buttons,
 * the dot and prompt, the sheets, and one set of keys. W A S D or the arrows walk, E uses, Tab opens the notebook,
 * Esc steps back.
 */
import { useEffect, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { Button, cn } from '../components/ui'

export function Hud({ title, sub, prompt, locked, open, notebook, actions, sound, notices }:
  { title: string; sub: ReactNode; prompt?: string; locked: boolean; open: boolean; notebook: () => void; actions?: ReactNode; sound?: (next: Levels) => void; notices?: ReactNode }) {
  const navigate = useNavigate()
  return (
    <>
      {/* Notices stack under the title, on the side that has no controls, so they never cover one. */}
      <Corner notices={notices}>
        <h1 className="font-serif text-lg font-semibold">{title}</h1>
        <div className="text-sm text-muted">{sub}</div>
      </Corner>
      {!open && (
        <>
          <span aria-hidden className="pointer-events-none absolute top-1/2 left-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80" />
          {prompt && <p className="pointer-events-none absolute bottom-12 left-1/2 -translate-x-1/2 border border-line bg-surface/92 px-3 py-1.5 text-sm font-semibold whitespace-nowrap"><kbd>E</kbd> {prompt}</p>}
          <p className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 bg-surface/80 px-3 py-1 text-sm whitespace-nowrap text-muted">
            {locked ? 'W A S D walk · E use · Tab notebook · Esc free the mouse' : 'Click to look around · Tab opens the notebook'}
          </p>
          <div className="absolute top-4 right-4 flex max-w-[48%] flex-wrap justify-end gap-2">
            <Button size="sm" variant="secondary" onClick={() => navigate('/places')}>All places</Button>
            <Button size="sm" variant="secondary" onClick={notebook}>Notebook</Button>
            {actions}
            {sound && <SoundLevels change={sound} />}
          </div>
        </>
      )}
    </>
  )
}

/** The top left corner: the title, and whatever wants attention under it. */
export function Corner({ children, notices }: { children: ReactNode; notices?: ReactNode }) {
  return (
    <div className="pointer-events-none absolute top-4 left-4 flex max-w-[min(22rem,48%)] flex-col items-start gap-2 [&_button]:pointer-events-auto">
      <header className="border-l-3 border-warn bg-surface/85 py-2 pr-4 pl-3">{children}</header>
      {notices}
    </div>
  )
}

/** A panel over the room. `wide` fills the view, for long records. */
export function Sheet({ label, title, size = 'narrow', children }: { label: string; title?: ReactNode; size?: 'narrow' | 'broad' | 'wide'; children: ReactNode }) {
  return (
    <section aria-label={label} className={cn('absolute flex flex-col gap-3 border border-line bg-surface',
      size === 'wide' ? 'inset-4 overflow-hidden p-4' : 'top-1/2 left-1/2 max-h-[88%] -translate-x-1/2 -translate-y-1/2 overflow-y-auto p-5',
      size === 'narrow' && 'w-[min(34rem,92%)]', size === 'broad' && 'w-[min(46rem,94%)]')}>
      {title && <h2 className="font-serif text-xl font-semibold">{title}</h2>}
      {children}
    </section>
  )
}

/** Esc steps back, Tab opens the notebook, and E also puts down whatever is only being read. */
export function useRoomKeys(open: boolean, reading: boolean, close: () => void, notebook: () => void) {
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement
      if (e.key === 'Escape') close()
      else if (e.key === 'Tab' && !open) { e.preventDefault(); notebook() }
      else if (e.key.toLowerCase() === 'e' && reading && !typing) { e.stopImmediatePropagation(); close() }
    }
    window.addEventListener('keydown', press, true)
    return () => window.removeEventListener('keydown', press, true)
  }, [open, reading, close, notebook])
}
