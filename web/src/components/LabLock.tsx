import * as Dialog from '@radix-ui/react-dialog'
import { useEffect, useState } from 'react'
import { request } from '../lib/api'

type Status = { step: string | null; startedAt: string | null }

/**
 * Locks the whole app while a VM task runs, and says what it is doing and for how long. The server is asked,
 * so the lock also shows after a reload or in a second tab. VMware reports no percentage, so none is shown.
 */
export default function LabLock() {
  const [status, setStatus] = useState<Status>()
  const [now, setNow] = useState(Date.now)
  const [detail, setDetail] = useState('')
  const locked = !!status?.step
  useEffect(() => {
    // What the task involves, such as a download's size and where it goes, comes from the activity log.
    if (locked) request<{ detail: string; step: string; endedAt: string | null }[]>('/api/activity')
      .then((jobs) => setDetail(jobs.find((j) => !j.endedAt && j.step)?.detail ?? ''), () => {})
    else setDetail('')
  }, [locked])

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now())
      // If the app cannot be reached there is nothing to report, so the screen is unlocked.
      request<Status>('/api/labs/progress').then(setStatus, () => setStatus(undefined))
    }, 1000)
    return () => clearInterval(timer)
  }, [])

  if (!status?.step) return null
  const seconds = Math.max(0, Math.floor((now - Date.parse(status.startedAt!)) / 1000))
  return (
    <Dialog.Root open>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay fixed inset-0 z-[60] bg-black/70" />
        <Dialog.Content className="dialog-overlay fixed top-1/2 left-1/2 z-[60] w-[min(32rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 border border-rule border-t-4 border-t-accent bg-surface p-6"
          onEscapeKeyDown={(e) => e.preventDefault()} onPointerDownOutside={(e) => e.preventDefault()}>
          <Dialog.Title className="font-serif text-xl font-semibold">Working on your VM</Dialog.Title>
          <Dialog.Description className="mt-1 text-muted">
            This can take several minutes. Leave Veyra Labs running and don't change the VM in VMware.
          </Dialog.Description>
          {detail && <p className="mt-3 text-sm break-words">{detail}</p>}
          <div role="progressbar" aria-label="VM task in progress" className="mt-5 h-1.5 overflow-hidden bg-line">
            <div className="lab-progress h-full w-1/3 bg-accent" />
          </div>
          <p className="mt-2 flex justify-between gap-3">
            <span role="status">{status.step}</span>
            <span className="text-muted tabular-nums">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>
          </p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
