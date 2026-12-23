import { Server } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { post, request } from '../lib/api'
import ConfirmButton from './ConfirmButton'
import { Alert, Button, Modal, cn } from './ui'

export type Vm = { id: string; name: string; running: boolean; openProblems: number; problem: string; shutsDownAt: string | null }

const wantsNotice = () => typeof Notification !== 'undefined' && Notification.permission === 'granted' && localStorage.getItem('veyralabs.notify') === 'on'

/** How many lab VMs are on, on every page, and a way into each one for free experimenting. */
export default function VmSwitch() {
  const [vms, setVms] = useState<Vm[]>([])
  const [open, setOpen] = useState(false)

  const reload = useCallback(() => {
    // In a background tab it only looks when it may have to say something.
    if (!document.hidden || wantsNotice()) request<Vm[]>('/api/vms').then(setVms, () => {})
  }, [])
  useEffect(() => {
    reload()
    const timer = setInterval(reload, open ? 3000 : 15000)
    return () => clearInterval(timer)
  }, [reload, open])

  const closing = vms.filter((v) => v.running && v.shutsDownAt)
  const closingIds = closing.map((v) => v.id).join()
  useEffect(() => {
    if (closingIds && document.hidden && wantsNotice())
      new Notification('An idle VM is about to shut down', { body: 'Open Veyra Labs to keep it on.', tag: 'veyralabs.idle' })
  }, [closingIds])

  if (!vms.length) return null
  const running = vms.filter((v) => v.running).length
  const label = running === 0 ? 'No VMs on' : `${running} active VM${running === 1 ? '' : 's'}`

  const act = (vm: Vm, verb: 'start' | 'shutdown') => async () => {
    await post(`/api/vms/${vm.id}/${verb}`, { confirmed: true })
    reload()
  }
  const holding = (vm: Vm) => vm.openProblems === 0 ? ''
    : ` ${vm.openProblems} open problem${vm.openProblems === 1 ? ' is' : 's are'} on it: files are kept, but running programs and open terminals end.`

  return (
    <>
      <button type="button" onClick={() => { reload(); setOpen(true) }}
        className={cn('flex h-11 cursor-pointer items-center gap-2 text-[0.9rem] font-semibold whitespace-nowrap sm:h-(--masthead) sm:text-base', running ? 'text-ink' : 'text-muted hover:text-ink')}>
        <Server size={16} aria-hidden className={cn(running && 'text-good')} />
        {label}
      </button>

      {closing.length > 0 && (
        <div role="alert" className="appear fixed bottom-4 left-4 z-50 w-[min(24rem,calc(100vw-2rem))] border border-l-4 border-rule border-l-warn bg-surface p-4">
          {closing.map((vm) => (
            <div key={vm.id} className="flex items-center justify-between gap-3">
              <p className="min-w-0 text-sm"><b>{vm.name}</b> is idle and shuts down at {new Date(vm.shutsDownAt!).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.</p>
              <Button size="sm" variant="secondary" onClick={() => void post(`/api/vms/${vm.id}/keep`).then(reload, () => {})}>Keep on</Button>
            </div>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Lab VMs" description="Experiment freely on a VM, outside any problem.">
        <ul className="divide-y divide-line border-y border-line">
          {vms.map((vm) => (
            <li key={vm.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0 flex-1 basis-40">
                <p className="font-semibold break-words">{vm.name}</p>
                <p className="flex items-center gap-1.5 text-sm text-muted">
                  <span aria-hidden className={cn('h-2 w-2 border', vm.running ? 'border-good bg-good' : 'border-rule')} />
                  {vm.running ? 'On' : 'Off'}{vm.openProblems > 0 && ` · ${vm.openProblems} open problem${vm.openProblems === 1 ? '' : 's'}`}
                </p>
                <Alert>{vm.problem}</Alert>
              </div>
              <div className="flex flex-wrap gap-2">
                {vm.running ? (
                  <>
                    <Button asChild size="sm"><Link to={`/sandbox/${vm.id}`} onClick={() => setOpen(false)}>Experiment</Link></Button>
                    <ConfirmButton size="sm" title={`Shut down ${vm.name}?`} confirm="Shut down"
                      description={`The VM is powered off.${holding(vm)}`} action={act(vm, 'shutdown')}>
                      Shut down
                    </ConfirmButton>
                  </>
                ) : (
                  <ConfirmButton size="sm" title={`Start ${vm.name}?`} confirm="Start"
                    description="The VM is powered on in the background and uses this computer's memory until you shut it down." action={act(vm, 'start')}>
                    Start
                  </ConfirmButton>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Modal>
    </>
  )
}
