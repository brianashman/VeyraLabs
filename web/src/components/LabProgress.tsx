import { useEffect, useState } from 'react'
import { request } from '../lib/api'

type Status = { step: string | null; startedAt: string | null }

/** Shown while a VM task runs: what it is doing and for how long. VMware reports no percentage, so none is shown. */
export default function LabProgress({ active }: { active: boolean }) {
  const [status, setStatus] = useState<Status>()
  const [seconds, setSeconds] = useState(0)

  useEffect(() => {
    if (!active) return
    const began = Date.now()
    setStatus(undefined)
    setSeconds(0)
    const timer = setInterval(() => {
      setSeconds(Math.floor((Date.now() - began) / 1000))
      request<Status>('/api/labs/progress').then(setStatus, () => {})
    }, 1000)
    return () => clearInterval(timer)
  }, [active])

  if (!active) return null
  return (
    <div className="space-y-1">
      <div role="progressbar" aria-label="VM task in progress" className="h-1.5 overflow-hidden bg-line">
        <div className="lab-progress h-full w-1/3 bg-accent" />
      </div>
      <p className="flex justify-between gap-3 text-sm">
        <span role="status">{status?.step ?? 'Working on the VM.'}</span>
        <span className="text-muted tabular-nums">{seconds} s</span>
      </p>
    </div>
  )
}
