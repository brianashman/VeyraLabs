import { Loader2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Alert, Button, Modal } from './ui'

/** A button for something that changes a VM or discards work: it says what will happen and asks first. */
export default function ConfirmButton({ children, title, description, confirm, action, variant = 'secondary', size = 'md' }: {
  children: ReactNode; title: string; description: string; confirm: string; action: () => Promise<void>
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'sm' | 'md'
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')

  const run = async () => {
    setBusy(true)
    setFailure('')
    try {
      await action()
      setOpen(false)
    } catch (e) {
      setFailure((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button variant={variant} size={size} onClick={() => { setFailure(''); setOpen(true) }}>{children}</Button>
      <Modal open={open} onClose={() => !busy && setOpen(false)} title={title} description={description}>
        <Alert>{failure}</Alert>
        <div className="mt-3 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
          <Button onClick={run} disabled={busy}>{busy && <Loader2 size={16} className="animate-spin" />} {confirm}</Button>
        </div>
      </Modal>
    </>
  )
}
