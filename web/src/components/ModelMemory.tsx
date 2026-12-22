import { Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { post, useApi } from '../lib/api'
import ConfirmButton from './ConfirmButton'
import { Alert, Button, Section, cn } from './ui'

type Model = { key: string; name: string; sizeMb: number; embedding: boolean; instances: string[]; loadedContext: number }
type ModelList = { managed: boolean; local: boolean; models: Model[]; problem: string }
type Ram = { totalMb: number; freeMb: number }
type Gpu = { name: string; totalMb: number; usedMb: number }
type Machine = { ram: Ram | null; gpus: Gpu[] }

const gb = (mb: number) => `${(mb / 1024).toFixed(1)} GB`
// VMs are only created while at least this share of system memory is free (see VmPlan.cs).
const VM_MINIMUM_FREE = 30

/** Calls `tick` now and every `ms` while the page is on screen. */
function usePoll(tick: () => void, ms: number) {
  useEffect(() => {
    const run = () => { if (!document.hidden) tick() }
    const timer = setInterval(run, ms)
    document.addEventListener('visibilitychange', run)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', run) }
  }, [tick, ms])
}

/** A rough estimate: the weights, plus a fifth for the context and working buffers. */
function fit(model: Model, { ram, gpus }: Machine) {
  const need = model.sizeMb * 1.2
  const onCard = gpus.reduce((free, g) => free + g.totalMb - g.usedMb, 0)
  const spare = Math.max(0, (ram?.freeMb ?? 0) - 2048) // leave Windows some room
  const about = `Needs about ${gb(need)}.`
  if (!ram && !gpus.length) return { level: 'ok', text: about }
  if (need <= onCard) return { level: 'ok', text: `${about} Fits in graphics memory.` }
  if (need <= onCard + spare) {
    return gpus.length
      ? { level: 'warn', text: `${about} Only ${gb(onCard)} of graphics memory is free, so part of it would use system memory and reply more slowly.` }
      : { level: 'ok', text: `${about} Fits in free memory.` }
  }
  return { level: 'bad', text: `${about} Only ${gb(onCard + spare)} is free for it. Loading may fail or slow the whole computer down. Unload a model or close programs first.` }
}

function Meter({ label, used, total }: { label: string; used: number; total: number }) {
  const percent = Math.round((used / total) * 100)
  return (
    <div>
      <div className="flex flex-wrap justify-between gap-x-3 text-sm">
        <span className="font-semibold">{label}</span>
        <span className="tabular-nums text-muted">{gb(used)} of {gb(total)} used · {gb(total - used)} free</span>
      </div>
      <div role="meter" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="mt-1 h-2 bg-sunk">
        <div className={cn('h-full', percent >= 90 ? 'bg-bad' : percent >= 100 - VM_MINIMUM_FREE ? 'bg-warn' : 'bg-accent')} style={{ width: `${percent}%` }} />
      </div>
    </div>
  )
}

export default function ModelMemory() {
  const machine = useApi<Machine>('/api/machine')
  const list = useApi<ModelList>('/api/ai/models')
  const [busy, setBusy] = useState('')
  const [failure, setFailure] = useState('')
  usePoll(machine.reload, 3000)
  usePoll(list.reload, 10000)

  const change = async (key: string, path: 'load' | 'unload', body: object) => {
    setBusy(key)
    setFailure('')
    try {
      list.setData(await post<ModelList>(`/api/ai/models/${path}`, body))
      machine.reload()
    } catch (e) {
      setFailure((e as Error).message)
    } finally {
      setBusy('')
    }
  }

  const reading = machine.data
  const ram = reading?.ram
  const lowRam = ram && (ram.freeMb / ram.totalMb) * 100 < VM_MINIMUM_FREE
  const fullCard = reading?.gpus.some((g) => g.usedMb / g.totalMb >= 0.9)

  return (
    <Section title="Models and memory">
      <div className="space-y-3">
        {reading?.gpus.map((g, i) => <Meter key={i} label={g.name} used={g.usedMb} total={g.totalMb} />)}
        {reading && !reading.gpus.length && <p className="text-sm text-muted">Graphics memory could not be read. Only NVIDIA cards are supported for this.</p>}
        {ram && <Meter label="System memory (RAM)" used={ram.totalMb - ram.freeMb} total={ram.totalMb} />}
        <p className="text-sm text-muted">Updates every 3 seconds while this page is open.</p>
        {lowRam && <p className="note text-sm [--note:var(--warn)]">Less than {VM_MINIMUM_FREE}% of system memory is free. New lab VMs are not created until more is free.</p>}
        {fullCard && <p className="note text-sm [--note:var(--warn)]">Graphics memory is nearly full. Games and other programs that use the card may stutter.</p>}
        <Alert>{machine.error}</Alert>
      </div>

      {list.data && !list.data.local && (
        <p className="note mt-4 text-sm [--note:var(--warn)]">The AI server is on another computer. The memory above is this computer's, so it says nothing about what fits there.</p>
      )}
      {list.data && !list.data.managed && <p className="mt-4 text-muted">{list.data.problem}</p>}
      {list.data?.managed && (
        <>
          <ul className="mt-5 divide-y divide-line border-y border-line">
            {list.data.models.map((m) => {
              const loaded = m.instances.length > 0
              const check = !loaded && list.data!.local && reading ? fit(m, reading) : null
              const load = () => change(m.key, 'load', { model: m.key })
              return (
                <li key={m.key} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1 basis-64">
                    <p className="font-semibold">{m.name} {loaded && <span className="ml-1 text-sm text-good">Loaded</span>}</p>
                    <p className="text-sm text-muted">
                      {gb(m.sizeMb)} on disk{m.embedding && ' · embedding model'}{loaded && m.loadedContext > 0 && ` · ${m.loadedContext.toLocaleString()} token context`}
                    </p>
                    {check && <p className={cn('text-sm', check.level === 'bad' ? 'text-bad' : check.level === 'warn' ? 'text-warn' : 'text-muted')}>{check.text}</p>}
                  </div>
                  {busy === m.key ? (
                    <p role="status" className="flex items-center gap-2 text-sm"><Loader2 size={16} className="animate-spin" /> {loaded ? 'Unloading…' : 'Loading, which can take a few minutes…'}</p>
                  ) : loaded ? (
                    <Button size="sm" variant="secondary" disabled={!!busy} onClick={() => change(m.key, 'unload', { instanceId: m.instances[0] })}>Unload</Button>
                  ) : check && check.level !== 'ok' && !busy ? (
                    <ConfirmButton size="sm" title={`Load ${m.name}?`} confirm="Load anyway" description={check.text} action={load}>Load</ConfirmButton>
                  ) : (
                    <Button size="sm" variant="secondary" disabled={!!busy} onClick={load}>Load</Button>
                  )}
                </li>
              )
            })}
          </ul>
          <p className="mt-2 text-sm text-muted">Sizes needed are estimates. Using an AI feature can make LM Studio load its model again by itself.</p>
        </>
      )}
      <div className="mt-3"><Alert>{failure || list.error}</Alert></div>
    </Section>
  )
}
