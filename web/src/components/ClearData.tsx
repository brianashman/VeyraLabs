import { Loader2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { post, request } from '../lib/api'
import { Alert, Button, Modal } from './ui'

type Part = { id: string; label: string; detail: string; bytes: number; optional: boolean; default: boolean }
type Summary = { folder: string; parts: Part[]; warnings: string[]; blocker: string; phrase: string }

export const size = (bytes: number) =>
  bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(2)} GB`
    : bytes >= 1024 ** 2 ? `${(bytes / 1024 ** 2).toFixed(1)} MB`
      : bytes > 0 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : 'nothing'

// What this browser keeps: preferences, lab partner conversations and what is folded away.
const browserKeys = (storage: Storage) => Object.keys(storage).filter((k) => k.startsWith('veyralabs'))
const browserBytes = () => [localStorage, sessionStorage]
  .flatMap((s) => browserKeys(s).map((k) => (k.length + (s.getItem(k)?.length ?? 0)) * 2))
  .reduce((a, b) => a + b, 0)

/** Deletes everything VeyraLabs has stored, after showing what and how much, and a typed confirmation. */
export default function ClearData() {
  const [data, setData] = useState<Summary>()
  const [open, setOpen] = useState(false)
  const [chosen, setChosen] = useState<Record<string, boolean>>({})
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')

  const review = async () => {
    setOpen(true)
    setData(undefined)
    setTyped('')
    setFailure('')
    try {
      const summary = await request<Summary>('/api/data')
      setChosen(Object.fromEntries(summary.parts.map((p) => [p.id, p.default])))
      setData(summary)
    } catch (e) {
      setFailure((e as Error).message)
    }
  }

  const included = (p: Part) => !p.optional || chosen[p.id]
  const browser = open ? browserBytes() : 0
  const total = (data?.parts.filter(included).reduce((sum, p) => sum + p.bytes, 0) ?? 0) + browser
  const ready = !!data && !data.blocker && typed === data.phrase && !busy

  const clear = async (event: FormEvent) => {
    event.preventDefault()
    if (!ready) return
    setBusy(true)
    setFailure('')
    try {
      await post('/api/data/clear', { phrase: typed, image: !!chosen.image, key: !!chosen.key })
      for (const storage of [localStorage, sessionStorage]) browserKeys(storage).forEach((k) => storage.removeItem(k))
      // A fresh start, so nothing on screen still shows what was deleted.
      window.location.assign('/')
    } catch (e) {
      setFailure((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="mt-4">
      <Button variant="danger" onClick={() => void review()}>Clear all data…</Button>
      <p className="mt-1 text-sm text-muted">Shows what would be deleted and how big it is before anything happens.</p>
      <Modal open={open} onClose={() => !busy && setOpen(false)} title="Clear all data?" description="This permanently deletes what VeyraLabs has stored. It cannot be undone.">
        <form onSubmit={clear} className="max-h-[65dvh] space-y-3 overflow-y-auto">
          {!data && !failure && <p className="delayed text-muted">Measuring…</p>}
          {data && (
            <>
              <ul className="divide-y divide-line border-y border-line">
                {data.parts.map((p) => (
                  <li key={p.id} className="py-2">
                    <label className="flex items-start gap-2">
                      <input type="checkbox" className="mt-1" checked={!!included(p)} disabled={!p.optional || busy}
                        onChange={(e) => setChosen({ ...chosen, [p.id]: e.target.checked })} />
                      <span className="min-w-0 flex-1">
                        <span className="flex justify-between gap-3 text-sm font-semibold"><span>{p.label}</span><span className="shrink-0 tabular-nums">{size(p.bytes)}</span></span>
                        <span className="block text-xs text-muted">{p.detail}</span>
                      </span>
                    </label>
                  </li>
                ))}
                <li className="flex justify-between gap-3 py-2 pl-6 text-sm"><span>Kept in this browser</span><span className="tabular-nums">{size(browser)}</span></li>
              </ul>
              <p className="flex justify-between gap-3 font-semibold"><span>Total to delete</span><span className="tabular-nums">{size(total)}</span></p>
              <p className="text-xs break-all text-muted">From {data.folder}</p>
              {data.warnings.map((w) => <p key={w} className="note text-sm [--note:var(--warn)]">{w}</p>)}
              {data.blocker && <Alert>{data.blocker}</Alert>}
              <label className="block text-sm font-semibold">
                Type <code>{data.phrase}</code> to confirm
                <input className="mt-1 font-normal" autoComplete="off" spellCheck={false} value={typed} disabled={busy} onChange={(e) => setTyped(e.target.value)} />
              </label>
            </>
          )}
          <Alert>{failure}</Alert>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="danger" disabled={!ready}>{busy && <Loader2 size={16} className="animate-spin" />} Delete permanently</Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
