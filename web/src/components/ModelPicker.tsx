import { ChevronDown, Cpu } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { request } from '../lib/api'
import { chooseModel, loadModel, refreshModels, unloadModel, useAiReady, useModels, type Model } from '../lib/models'
import ConfirmButton from './ConfirmButton'
import { fit, type Machine } from './ModelMemory'
import { Alert, Button, cn } from './ui'

const gb = (mb: number) => `${(mb / 1024).toFixed(1)} GB`
const LoadingBar = () => <div role="progressbar" aria-label="Loading the model" className="h-1 overflow-hidden bg-line"><div className="lab-progress h-full w-1/3 bg-accent" /></div>

/** Shows the model AI features will use, and switches, loads or unloads it. */
export default function ModelPicker({ placement = 'below', header }: { placement?: 'below' | 'above'; header?: boolean }) {
  const data = useModels()
  const [open, setOpen] = useState(false)
  const [machine, setMachine] = useState<Machine>()
  const [failure, setFailure] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<CSSProperties>()

  // The list hangs from the button's right edge, moved and narrowed as needed to stay inside the window, or inside
  // the lab partner, which clips whatever sticks out of it.
  useLayoutEffect(() => {
    if (!open || !root.current) return
    const place = () => {
      const anchor = root.current!.getBoundingClientRect()
      const panel = root.current!.closest('.partner')?.getBoundingClientRect()
      const low = (panel?.left ?? 0) + 8
      const high = (panel?.right ?? document.documentElement.clientWidth) - 8
      const width = Math.min(22 * parseFloat(getComputedStyle(document.documentElement).fontSize), high - low)
      const left = Math.min(Math.max(anchor.right - width, low), high - width)
      const room = panel && (placement === 'above' ? anchor.top - panel.top : panel.bottom - anchor.bottom) - 8
      setBox({ width, right: anchor.right - left - width, maxHeight: room, overflowY: room ? 'auto' : undefined })
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [open, placement])

  useEffect(() => {
    if (!open) return
    void refreshModels()
    request<Machine>('/api/machine').then(setMachine, () => {})
    // A confirmation dialog opened from the list is outside it on the page, and must not close it.
    const away = (e: PointerEvent) => {
      const target = e.target as Element
      if (!root.current?.contains(target) && !target.closest('.dialog-panel, .dialog-overlay')) setOpen(false)
    }
    // Escape closes the list and puts the keyboard back on its button. A dialog opened from the list takes it first.
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || (e.target as Element).closest('.dialog-panel')) return
      if (root.current?.contains(document.activeElement)) root.current.querySelector('button')?.focus()
      setOpen(false)
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  if (!data) return null
  const chat = data.models.filter((m) => !m.embedding)
  const nameOf = (key: string) => chat.find((m) => m.key === key)?.name ?? key
  const label = data.loading ? `Loading ${nameOf(data.loading)}…`
    : data.current ? nameOf(data.current)
      : data.ready ? 'AI model' : 'No model ready'

  const run = async (action: () => Promise<void>) => {
    setFailure('')
    try {
      await action()
    } catch (e) {
      setFailure((e as Error).message)
    }
  }
  const load = (m: Model) => run(async () => { await loadModel(m.key); await chooseModel(m.key) })

  return (
    <div ref={root} className={cn('relative flex items-center', header && 'h-11 sm:h-(--masthead)')}
      // Inside the lab partner, the first Escape closes this list and not the partner as well.
      onKeyDown={(e) => {
        if (!open || e.key !== 'Escape' || (e.target as Element).closest('.dialog-panel')) return
        e.stopPropagation()
        root.current?.querySelector('button')?.focus()
        setOpen(false)
      }}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} title="Choose the AI model"
        className={cn('flex cursor-pointer items-center gap-2 text-sm font-semibold hover:text-ink', data.ready ? 'text-muted' : 'text-warn')}>
        <Cpu size={16} aria-hidden className={cn(data.current && !data.loading && 'text-good')} />
        <span className="sr-only">AI model: </span>
        <span className={cn('max-w-44 truncate', header && 'hidden xl:inline')}>{label}</span>
        {header && <span className="sr-only xl:hidden">{label}</span>}
        <ChevronDown size={14} aria-hidden />
      </button>
      {data.loading && <div className="absolute inset-x-0 bottom-0"><LoadingBar /></div>}
      {open && (
        <div role="dialog" aria-label="AI models" style={box} className={cn('appear absolute right-0 z-40 border border-rule border-t-4 border-t-accent bg-surface p-3 text-left',
          placement === 'above' ? 'bottom-full mb-1' : 'top-full')}>
          {!data.ready && <p className="mb-2 text-sm text-warn">{data.reason}</p>}
          {!data.managed && data.ready && <p className="text-sm text-muted">This AI server does not report which models are loaded. Choose the model in Settings.</p>}
          <ul className="max-h-72 divide-y divide-line overflow-y-auto">
            {chat.map((m) => {
              const loaded = m.instances.length > 0
              const check = !loaded && data.local && machine ? fit(m, machine) : null
              return (
                <li key={m.key} className="py-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{m.name}</p>
                      <p className="text-xs text-muted">{gb(m.sizeMb)}{loaded && ' · loaded'}{m.key === data.current && ' · in use'}</p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      {data.loading === m.key ? <span role="status" className="text-xs text-muted">Loading…</span>
                        : loaded ? (
                          <>
                            {m.key !== data.current && <Button type="button" size="sm" onClick={() => void run(() => chooseModel(m.key))}>Use</Button>}
                            <Button type="button" size="sm" variant="ghost" onClick={() => void run(() => unloadModel(m.instances[0]))}>Unload</Button>
                          </>
                        ) : check && check.level !== 'ok' && !data.loading ? (
                          <ConfirmButton size="sm" title={`Load ${m.name}?`} confirm="Load anyway" description={check.text}
                            action={async () => { void load(m) }}>Load</ConfirmButton>
                        ) : <Button type="button" size="sm" variant="secondary" disabled={!!data.loading} onClick={() => void load(m)}>Load</Button>}
                    </div>
                  </div>
                  {data.loading === m.key && <div className="mt-1"><LoadingBar /></div>}
                  {check && check.level !== 'ok' && <p className={cn('text-xs', check.level === 'bad' ? 'text-bad' : 'text-warn')}>{check.text}</p>}
                </li>
              )
            })}
          </ul>
          <Alert>{failure}</Alert>
        </div>
      )}
    </div>
  )
}

/** Says why an AI action is unavailable, with the picker to fix it. */
export function ModelNeeded({ placement }: { placement?: 'below' | 'above' }) {
  const { ready, reason } = useAiReady()
  if (ready) return null
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p role="status" className="text-sm text-warn">{reason}</p>
      <ModelPicker placement={placement} />
    </div>
  )
}
