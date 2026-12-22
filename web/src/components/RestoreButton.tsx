import { Loader2, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { post, type Attempt } from '../lib/api'
import LabProgress from './LabProgress'
import { Alert, Button, Modal } from './ui'

/** Reverting a VM discards everything on it since the snapshot, so it always asks first. */
export default function RestoreButton({ attempt, onRestored }: { attempt: Attempt; onRestored: (next: Attempt) => void }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')

  const restore = async () => {
    setBusy(true)
    setFailure('')
    try {
      onRestored(await post<Attempt>(`/api/attempts/${attempt.id}/restore`, { confirmed: true }))
      setOpen(false)
    } catch (e) {
      setFailure((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button variant="danger" onClick={() => setOpen(true)}><RotateCcw size={16} /> Restore VM</Button>
      <Modal open={open} onClose={() => !busy && setOpen(false)} title={`Restore ${attempt.environment}?`}
        description="The VM reverts to its veyralab-baseline snapshot. Everything changed on it since then is lost.">
        <LabProgress active={busy} />
        <Alert>{failure}</Alert>
        <div className="mt-3 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
          <Button onClick={restore} disabled={busy}>{busy ? <><Loader2 size={16} className="animate-spin" /> Restoring…</> : 'Revert the VM'}</Button>
        </div>
      </Modal>
    </>
  )
}
