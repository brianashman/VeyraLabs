import { preloaded } from '../lib/preload'
import { Suspense, useState } from 'react'
import { Link, useParams } from 'react-router'
import ConfirmButton from '../components/ConfirmButton'
import { Alert, Button, Loading } from '../components/ui'
import { post, useApi } from '../lib/api'
import type { Vm } from '../components/VmSwitch'

const Terminal = preloaded(() => import('../components/Terminal'))

/** A terminal on a lab VM that belongs to no problem. */
export default function SandboxPage() {
  const { id } = useParams()
  const vms = useApi<Vm[]>('/api/vms')
  const info = useApi<{ container: boolean; blocker: string }>(`/api/vms/${id}/sandbox`)
  const [session, setSession] = useState(0)
  const [accepted, setAccepted] = useState(false)
  const vm = vms.data?.find((v) => v.id === id)
  if (!info.data) return <Loading error={info.error} />
  const { container, blocker } = info.data
  // The VM itself keeps what is typed on it, so that needs a yes; a scratch container does not.
  const ready = !blocker && (container || accepted)

  return (
    <main id="main" className="appear flex w-full flex-col gap-4 px-5 pt-6 pb-8 sm:px-8 lg:h-[calc(100vh-var(--masthead))]">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-ink pb-3">
        <div className="min-w-0">
          <h1 className="font-serif text-[1.5rem] leading-tight font-semibold">Experimenting on {vm?.name ?? 'a lab VM'}</h1>
          <p className="max-w-[80ch] text-muted">
            {container
              ? 'A scratch container of its own inside the VM. Nothing here is scored, and it does not touch your problems or the VM itself. It has no network beyond itself, and keeps your changes until you reset it.'
              : 'This VM cannot run containers, so this is the VM itself. Changes stay until you restore the VM from Settings.'}
          </p>
        </div>
        <div className="flex gap-2">
          {container && (
            <ConfirmButton size="sm" title="Reset the scratch container?" confirm="Reset"
              description="Everything you changed in it is deleted. Your problems and the VM are not touched."
              action={async () => { await post(`/api/vms/${id}/sandbox-reset`, { confirmed: true }); setSession((s) => s + 1) }}>
              Reset
            </ConfirmButton>
          )}
          <Button asChild size="sm" variant="ghost"><Link to="/">Done</Link></Button>
        </div>
      </header>
      <Alert>{blocker}</Alert>
      {blocker && <p className="text-sm">After fixing that, open this page again. Your VM is listed in <Link to="/settings" className="link">Settings</Link>.</p>}
      {!blocker && !ready && (
        <div className="note [--note:var(--warn)]">
          <p>Anything you do here changes the VM. Problems set up later would start from the changed machine until you restore it.</p>
          <Button size="sm" variant="secondary" className="mt-2" onClick={() => setAccepted(true)}>Open the terminal</Button>
        </div>
      )}
      {ready && (
        <section aria-label="Terminal" className="h-[30rem] min-w-0 lg:h-auto lg:min-h-0 lg:flex-1">
          <Suspense fallback={<p className="delayed p-4 font-serif text-muted italic">Opening the terminal…</p>}>
            <Terminal key={session} attemptId={`lab:${id}`} />
          </Suspense>
        </section>
      )}
    </main>
  )
}
