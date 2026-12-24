import { Loader2, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { post, request } from '../lib/api'
import { keptAs } from '../lib/kept'
import { Alert, Button, Modal, cn } from './ui'

type Part = { id: string; group: string; label: string; items: string; note: string; bytes: number; empty: boolean; warning: string }
type Summary = { folder: string; parts: Part[]; blocker: string; phrase: string }

export const size = (bytes: number) =>
  bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(2)} GB`
    : bytes >= 1024 ** 2 ? `${(bytes / 1024 ** 2).toFixed(1)} MB`
      : bytes > 0 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : '0 KB'

const history = ['problems', 'projects', 'investigations', 'places', 'questions', 'lessons']
// Parts that are made of attempts. What the browser keeps about an attempt goes when the attempt does.
const attemptParts = ['problems', 'projects', 'investigations']

// What this browser keeps for each part, as lib/kept.json lists it. A key it does not know goes with the preferences.
const browserKeys = (part: string, storage: Storage) => Object.keys(storage).filter((key) =>
  key.startsWith('veyralabs') && (keptAs(key)?.part ?? 'preferences') === part)

/** Drops what the browser kept about attempts that are gone. */
async function forgetAttempts() {
  const left = (await request<{ id: string }[]>('/api/attempts')).map((a) => a.id)
  for (const storage of [localStorage, sessionStorage])
    for (const key of Object.keys(storage))
      if (keptAs(key)?.part === 'attempt' && !left.some((id) => key.includes(id))) storage.removeItem(key)
}

const browserBytes = (part: string) => [localStorage, sessionStorage]
  .flatMap((s) => browserKeys(part, s).map((k) => (k.length + (s.getItem(k)?.length ?? 0)) * 2))
  .reduce((a, b) => a + b, 0)

/** Lists what Veyra Labs keeps with its size, and deletes only what is ticked, after a typed confirmation. */
export default function ClearData() {
  const [data, setData] = useState<Summary>()
  const [chosen, setChosen] = useState<Set<string>>(new Set())
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')

  const load = useCallback(() => request<Summary>('/api/data').then(setData, (e: Error) => setFailure(e.message)), [])
  useEffect(() => { void load() }, [load])

  if (!data) return failure ? <Alert>{failure}</Alert> : <p className="delayed mt-4 text-muted">Measuring…</p>

  const sizeOf = (p: Part) => p.bytes + browserBytes(p.id)
  const emptyPart = (p: Part) => p.empty && browserBytes(p.id) === 0
  const usable = data.parts.filter((p) => !emptyPart(p))
  const selected = usable.filter((p) => chosen.has(p.id))
  const total = selected.reduce((sum, p) => sum + sizeOf(p), 0)
  const groups = [...new Set(data.parts.map((p) => p.group))]
  const matches = typed.trim().toLowerCase() === data.phrase

  const toggle = (ids: string[], on: boolean) => setChosen((current) => {
    const next = new Set(current)
    ids.forEach((id) => (on ? next.add(id) : next.delete(id)))
    return next
  })
  // The SSH key is left out of the quick choices: it is rarely what someone means.
  const pick = (ids: string[]) => setChosen(new Set(usable.map((p) => p.id).filter((id) => ids.includes(id))))

  const review = () => {
    setTyped('')
    setFailure('')
    setOpen(true)
    void load() // sizes and blockers as they are now
  }

  const clear = async (event: FormEvent) => {
    event.preventDefault()
    if (!matches || data.blocker || busy) return
    setBusy(true)
    setFailure('')
    try {
      const ids = selected.map((p) => p.id)
      await post('/api/data/clear', { phrase: data.phrase, parts: ids })
      for (const storage of [localStorage, sessionStorage])
        ids.forEach((id) => browserKeys(id, storage).forEach((k) => storage.removeItem(k)))
      if (ids.some((id) => attemptParts.includes(id))) await forgetAttempts()
      // A fresh start, so nothing on screen still shows what was deleted.
      window.location.reload()
    } catch (e) {
      setFailure((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="mt-6">
      <h3 className="font-serif text-lg font-semibold">Delete data</h3>
      <p className="text-sm text-muted">Tick what you want gone. Nothing is deleted until you confirm.</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold">Select:</span>
        <Button size="sm" variant="secondary" onClick={() => pick(history)}>Learning history</Button>
        <Button size="sm" variant="secondary" onClick={() => pick(data.parts.map((p) => p.id).filter((id) => id !== 'key'))}>Everything</Button>
        <Button size="sm" variant="ghost" disabled={!chosen.size} onClick={() => setChosen(new Set())}>Nothing</Button>
      </div>
      {usable.some((p) => p.id === 'key') && (
        <p className="mt-1 text-sm text-muted">
          Everything keeps the lab SSH key, because without it your lab VMs cannot be reached. To delete it too, tick Lab SSH key at the bottom.
        </p>
      )}

      {groups.map((group) => {
        const ids = usable.filter((p) => p.group === group).map((p) => p.id)
        const all = ids.length > 0 && ids.every((id) => chosen.has(id))
        return (
          <fieldset key={group} className="mt-4">
            <legend className="flex w-full items-center justify-between gap-3 border-b-2 border-ink pb-1">
              <span className="label">{group}</span>
              {ids.length > 1 && <button type="button" className="link cursor-pointer text-sm" onClick={() => toggle(ids, !all)}>{all ? 'Untick these' : 'Tick all these'}</button>}
            </legend>
            <ul className="divide-y divide-line border-b border-line">
              {data.parts.filter((p) => p.group === group).map((p) => {
                const none = emptyPart(p)
                const on = !none && chosen.has(p.id)
                return (
                  <li key={p.id}>
                    <label className={cn('flex items-start gap-3 border-l-[3px] border-transparent py-2 pl-2', on && 'border-bad bg-bad/10', none && 'opacity-50')}>
                      <input type="checkbox" className="mt-1" checked={on} disabled={none} onChange={(e) => toggle([p.id], e.target.checked)} />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap justify-between gap-x-3">
                          <span className="font-semibold">{p.label}</span>
                          <span className="shrink-0 text-sm tabular-nums">{none ? 'nothing stored' : `${p.items} · ${size(sizeOf(p))}`}</span>
                        </span>
                        {p.note && <span className="block text-sm text-muted">{p.note}</span>}
                        {p.warning && (on || p.id === 'key') && <span className="block text-sm font-semibold text-warn">{p.warning}</span>}
                      </span>
                    </label>
                  </li>
                )
              })}
            </ul>
          </fieldset>
        )
      })}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold" role="status">
          {selected.length ? `${selected.length} selected, ${size(total)}` : 'Nothing selected'}
        </p>
        <Button variant="danger" disabled={!selected.length} onClick={review}><Trash2 size={16} aria-hidden /> Delete selected…</Button>
      </div>
      <p className="mt-2 text-xs break-all text-muted">Stored in {data.folder}. Your VMs, snapshots and AI models are never deleted.</p>

      <Modal open={open} onClose={() => !busy && setOpen(false)} title="Delete this data?" description="This is permanent. It cannot be undone.">
        <form onSubmit={clear} className="space-y-4">
          <ul className="divide-y divide-line border-y border-line text-sm">
            {selected.map((p) => (
              <li key={p.id} className="py-1.5">
                <span className="flex justify-between gap-3"><span className="font-semibold">{p.label}</span><span className="shrink-0 tabular-nums">{size(sizeOf(p))}</span></span>
                {p.note && <span className="block text-muted">{p.note}</span>}
                {p.warning && <span className="block text-warn">{p.warning}</span>}
              </li>
            ))}
            <li className="flex justify-between gap-3 py-1.5 font-semibold"><span>Total</span><span className="tabular-nums">{size(total)}</span></li>
          </ul>
          {data.blocker && <Alert>{data.blocker}</Alert>}
          <div className="border-2 border-bad bg-bad/10 p-3">
            <label htmlFor="confirm-delete" className="block font-semibold">Type this to confirm:</label>
            <p className="my-1 font-mono text-xl font-bold text-bad select-none">{data.phrase}</p>
            <input id="confirm-delete" className="confirm-blank" data-match={matches || undefined}
              placeholder="Type it here" autoComplete="off" spellCheck={false} value={typed} disabled={busy} onChange={(e) => setTyped(e.target.value)} />
          </div>
          <Alert>{failure}</Alert>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="danger" disabled={!matches || !!data.blocker || busy}>{busy && <Loader2 size={16} className="animate-spin" />} Delete permanently</Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
