import { Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { post, useApi } from '../lib/api'
import { Fold, Hint } from './disclosure'
import ConfirmButton from './ConfirmButton'
import { Alert, Button, Section, cn } from './ui'

type Model = { key: string; name: string; sizeMb: number; embedding: boolean; instances: string[]; loadedContext: number }
type ModelList = { managed: boolean; local: boolean; models: Model[]; problem: string }
type Ram = { totalMb: number; freeMb: number }
type Gpu = { name: string; totalMb: number; usedMb: number }
type Machine = { ram: Ram | null; gpus: Gpu[] }

const gb = (mb: number) => `${(mb / 1024).toFixed(1)} GB`
// Weights plus a fifth for the context and working buffers: a rough estimate, and labelled as one.
const needs = (model: Model) => model.sizeMb * 1.2

/** Calls `tick` now and every `ms` while the page is on screen. */
function usePoll(tick: () => void, ms: number) {
  useEffect(() => {
    const run = () => { if (!document.hidden) tick() }
    const timer = setInterval(run, ms)
    document.addEventListener('visibilitychange', run)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', run) }
  }, [tick, ms])
}

/** Whether a model would fit in what is free right now. */
function fit(model: Model, { ram, gpus }: Machine) {
  const need = needs(model)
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

/** The model to use, and why, judged by what would be free once other models are unloaded. */
function recommend(models: Model[], { ram, gpus }: Machine) {
  const chat = models.filter((m) => !m.embedding).sort((a, b) => b.sizeMb - a.sizeMb)
  if (!chat.length || (!ram && !gpus.length)) return null
  const loaded = chat.filter((m) => m.instances.length)
  const reclaim = loaded.reduce((sum, m) => sum + needs(m), 0)
  const used = gpus.reduce((sum, g) => sum + g.usedMb, 0)
  const onCard = gpus.reduce((sum, g) => sum + g.totalMb - g.usedMb, 0) + Math.min(reclaim, used)
  const spare = Math.max(0, (ram?.freeMb ?? 0) - 2048)
  const room = gpus.length ? onCard : spare + reclaim
  const where = gpus.length ? 'graphics memory' : 'free memory'
  const fits = chat.find((m) => needs(m) <= room)
  const model = fits ?? chat[chat.length - 1]
  const others = loaded.filter((m) => m.key !== model.key).map((m) => m.name).join(' and ')
  const reason = fits
    ? `It is the largest of your models that fits entirely in ${where}${others ? ` once ${others} is unloaded` : ''}: it needs about ${gb(needs(model))} of the ${gb(room)} available. Larger models usually give more reliable structured answers, which Create and grading depend on.`
    : `None of your models fits entirely in ${where}. This is the smallest, at about ${gb(needs(model))}, so it will slow things down the least.`
  return { model, reason }
}

/** What to unload when memory runs short. Empty when nothing is short. */
function relief(models: Model[], { ram, gpus }: Machine, keepMb: number, chosen: string) {
  const fullCard = gpus.some((g) => g.usedMb / g.totalMb >= 0.85)
  const lowRam = !!ram && ram.freeMb < (keepMb || ram.totalMb * 0.15)
  if (!fullCard && !lowRam) return null
  const short = [fullCard && 'Graphics memory is nearly full.', lowRam && `Only ${gb(ram!.freeMb)} of system memory is free.`].filter(Boolean).join(' ')
  const loaded = models.filter((m) => m.instances.length)
  if (!loaded.length) return { short, model: undefined, advice: 'No model is loaded, so other programs are using it. Closing some would help.' }
  // Give up what VeyraLabs does not use first.
  const spare = loaded.find((m) => m.embedding) ?? loaded.find((m) => chosen && m.key !== chosen)
  const model = spare ?? [...loaded].sort((a, b) => b.sizeMb - a.sizeMb)[0]
  const why = model.embedding ? 'VeyraLabs does not use it.'
    : spare ? 'VeyraLabs is set to use a different model.' : 'Do this when you are not using the AI features.'
  return { short, model, advice: `Unload ${model.name} to free about ${gb(needs(model))}. ${why}` }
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
        <div className={cn('h-full', percent >= 90 ? 'bg-bad' : percent >= 75 ? 'bg-warn' : 'bg-accent')} style={{ width: `${percent}%` }} />
      </div>
    </div>
  )
}

export default function ModelMemory() {
  const machine = useApi<Machine>('/api/machine')
  const list = useApi<ModelList>('/api/ai/models')
  const [busy, setBusy] = useState('')
  const [failure, setFailure] = useState('')
  const vms = useApi<{ memoryKeepMb: number; enabled: boolean }>('/api/provision')
  const settings = useApi<{ model: string }>('/api/ai/settings')
  usePoll(settings.reload, 10000)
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
  const models = list.data?.managed ? list.data.models : []
  const local = !!list.data?.local
  const chosen = settings.data?.model ?? ''
  const best = local && reading ? recommend(models, reading) : null
  const short = local && reading ? relief(models, reading, vms.data?.enabled ? vms.data.memoryKeepMb : 0, chosen) : null
  const loadedCount = models.filter((m) => m.instances.length).length

  return (
    <Section title="Models and memory" aside={<>Updates live<Hint about="these meters">Graphics and system memory on this computer, read every 3 seconds while this page is open. A model has to fit in them to run well.</Hint></>}>
      <div className="space-y-3">
        {reading?.gpus.map((g, i) => <Meter key={i} label={g.name} used={g.usedMb} total={g.totalMb} />)}
        {reading && !reading.gpus.length && <p className="text-sm text-muted">Graphics memory could not be read. Only NVIDIA cards are supported for this.</p>}
        {ram && <Meter label="System memory (RAM)" used={ram.totalMb - ram.freeMb} total={ram.totalMb} />}
        {short && (
          <div className="note flex flex-wrap items-center justify-between gap-3 [--note:var(--warn)]">
            <p className="min-w-0 flex-1 basis-64 text-sm"><b>{short.short}</b> {short.advice}</p>
            {short.model && (
              <Button size="sm" variant="secondary" disabled={!!busy}
                onClick={() => change(short.model!.key, 'unload', { instanceId: short.model!.instances[0] })}>
                {busy === short.model.key ? 'Unloading…' : 'Unload it'}
              </Button>
            )}
          </div>
        )}
        {best && (
          <Fold id="settings.recommended" className="note text-sm [--note:var(--accent)]"
            title={<>{best.model.instances.length ? 'Keep using' : 'Recommended:'} {best.model.name}</>} note="Why">
            <p>{best.reason}{chosen !== best.model.key && ' To have VeyraLabs use it, choose it under AI model above.'}</p>
          </Fold>
        )}
        <Alert>{machine.error}</Alert>
      </div>

      {list.data && !list.data.local && (
        <p className="note mt-4 text-sm [--note:var(--warn)]">The AI server is on another computer. The memory above is this computer's, so it says nothing about what fits there.</p>
      )}
      {list.data && !list.data.managed && <p className="mt-4 text-muted">{list.data.problem}</p>}
      {list.data?.managed && (
        <Fold id="settings.models" title="LLM models" note={`${models.length} downloaded, ${loadedCount} loaded`} className="mt-4">
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {list.data.models.map((m) => {
              const loaded = m.instances.length > 0
              const check = !loaded && list.data!.local && reading ? fit(m, reading) : null
              const load = () => change(m.key, 'load', { model: m.key })
              return (
                <li key={m.key} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1 basis-64">
                    <p className="font-semibold">{m.name} {loaded && <span className="ml-1 text-sm text-good">Loaded</span>}</p>
                    <p className="text-sm text-muted">
                      {gb(m.sizeMb)} on disk{m.embedding && <> · embedding model<Hint about="an embedding model">It turns text into numbers for searching. It cannot answer questions, and VeyraLabs does not use it.</Hint></>}{loaded && m.loadedContext > 0 && ` · ${m.loadedContext.toLocaleString()} token context`}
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
        </Fold>
      )}
      <div className="mt-3"><Alert>{failure || list.error}</Alert></div>
    </Section>
  )
}
