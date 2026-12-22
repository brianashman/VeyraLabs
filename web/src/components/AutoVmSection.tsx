import { Loader2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { post, request, useApi } from '../lib/api'
import { Link } from 'react-router'
import { Fold, Hint } from './disclosure'
import CopyButton from './CopyButton'
import ConfirmButton from './ConfirmButton'
import { Toggle } from './settings'
import { Alert, Button, Modal, Section } from './ui'

type Status = {
  enabled: boolean; folder: string; imageReady: boolean; imageMb: number
  freeMb: number; totalMb: number; freePercent: number; diskFreeMb: number; diskFreePercent: number
  memoryKeepMb: number; diskKeepMb: number; blocker: string; limitWarning: string
}
type Created = {
  labName: string; warning: string
  plan: { summary: string; memoryMb: number; cpus: number; diskGb: number; packages: string[]; users: string[]; folders: string[] }
}

const gb = (mb: number) => `${(mb / 1024).toFixed(1)} GB`

/** Lets the AI model size and set up a new lab VM from a description. */
export default function AutoVmSection({ onCreated }: { onCreated: () => void }) {
  const status = useApi<Status>('/api/provision')
  const [folder, setFolder] = useState('')
  const [description, setDescription] = useState('')
  const [created, setCreated] = useState<Created>()
  const [busy, setBusy] = useState('')
  const [failure, setFailure] = useState('')
  const [warning, setWarning] = useState('')
  useEffect(() => setFolder(status.data?.folder ?? ''), [status.data?.folder])
  const data = status.data
  if (!data) return <Section title="Automatic VMs"><Alert>{status.error}</Alert></Section>

  const run = async (name: string, action: () => Promise<void>) => {
    setBusy(name)
    setFailure('')
    try {
      await action()
    } catch (e) {
      setFailure((e as Error).message)
    } finally {
      setBusy('')
      status.reload()
    }
  }
  const save = (enabled: boolean) => run('save', async () => {
    status.setData(await request<Status>('/api/provision', 'PUT', { enabled, folder }))
  })
  const build = (overrideLimits: boolean) => {
    setWarning('')
    setCreated(undefined)
    void run('create', async () => {
      const response = await fetch('/api/provision/vms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description, confirmed: true, overrideLimits }),
      })
      const result = await response.json().catch(() => null)
      // 428: a limit of the learner's would be broken, which only they can allow.
      if (response.status === 428) return setWarning(result.error)
      if (!response.ok) throw new Error(result?.error ?? `The request failed (${response.status}).`)
      setCreated(result as Created)
      setDescription('')
      onCreated()
    })
  }
  const create = (event: FormEvent) => {
    event.preventDefault()
    if (data.limitWarning) setWarning(data.limitWarning)
    else build(false)
  }

  return (
    <Section title="Automatic VMs" aside={<>
      <p>{gb(data.freeMb)} of {gb(data.totalMb)} memory free ({data.freePercent}%)</p>
      <p>{gb(data.diskFreeMb)} free on the VM drive ({data.diskFreePercent}%)</p>
    </>}>
      <Toggle label="Let the AI create lab VMs" checked={data.enabled} onChange={(on) => void save(on)}
        help="Describe a task, and the AI sizes and sets up a small VMware VM for it." />
      <Fold id="settings.autovm.limits" title="What it will leave free" titleClassName="text-sm" className="mt-2 ml-7">
        <p className="text-sm text-muted">
          You are warned if a new VM would leave less than {gb(data.memoryKeepMb)} of memory or {gb(data.diskKeepMb)} of disk free.
          Change that under <Link to="/settings/advanced" className="link">Advanced</Link>.
        </p>
      </Fold>
      {data.enabled && (
        <div className="appear mt-4 space-y-4">
          <Fold id="settings.autovm.folder" title="Folder for new VMs" note={data.folder}>
            <div className="flex flex-wrap items-center gap-2">
              <input aria-label="Folder for new VMs" className="min-w-0 flex-1" placeholder="E:\Virtual Machines" value={folder} onChange={(e) => setFolder(e.target.value)} />
              {data.folder && <CopyButton text={data.folder} what="VM folder path" />}
              <Button type="button" variant="secondary" disabled={!!busy || folder === data.folder} onClick={() => void save(true)}>Save folder</Button>
            </div>
          </Fold>
          {!data.imageReady && (
            <div>
              <p className="text-muted">
                New VMs start from Ubuntu's official server image, about {data.imageMb} MB from cloud-images.ubuntu.com. It is downloaded once.
              </p>
              <div className="mt-2">
                {busy === 'image' ? (
                  <p role="status" className="flex items-center gap-2 text-sm"><Loader2 size={14} className="animate-spin" /> Downloading.</p>
                ) : (
                  <ConfirmButton size="sm" title="Download Ubuntu's image?" confirm={`Download ${data.imageMb} MB`}
                    description={`About ${data.imageMb} MB from cloud-images.ubuntu.com. It is saved once, in the images folder inside VeyraLabs' data folder.`}
                    action={async () => { void run('image', async () => { await post('/api/provision/image') }) }}>
                    Download the image
                  </ConfirmButton>
                )}
              </div>
            </div>
          )}
          <form onSubmit={create} className="space-y-2">
            <label className="block">What should the VM be for?
              <textarea required maxLength={1000} rows={3} className="mt-1" value={description} onChange={(e) => setDescription(e.target.value)}
                placeholder="A small web server behind a reverse proxy, to practise troubleshooting nginx" />
            </label>
            {data.blocker && <p className="note text-sm [--note:var(--warn)]">{data.blocker}</p>}
            {!data.blocker && data.limitWarning && <p className="note text-sm [--note:var(--warn)]">{data.limitWarning}</p>}
            <Button type="submit" disabled={!!busy || !!data.blocker}>
              {busy === 'create' && <Loader2 size={16} className="animate-spin" />} Create VM
            </Button>
            <Hint about="the network it uses">The VM is on NAT while Ubuntu installs its packages, then moved to Host-only before it is registered and snapshotted.</Hint>
          </form>
        </div>
      )}
      <Modal open={!!warning} onClose={() => setWarning('')} title="This VM would break your limits" description={warning}>
        <p className="text-sm text-muted">This computer may slow down or run short of space. The VM will still be kept small.</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setWarning('')}>Cancel</Button>
          <Button variant="danger" onClick={() => build(true)}>Create it anyway</Button>
        </div>
      </Modal>
      <div className="mt-3 space-y-2">
        <Alert>{failure}</Alert>
        {created && (
          <div role="status" className="note appear [--note:var(--good)]">
            <p><b>{created.labName}</b> was created: {created.plan.cpus} CPU, {gb(created.plan.memoryMb)} memory, {created.plan.diskGb} GB disk.</p>
            <p className="text-muted">{created.plan.summary}</p>
            {created.plan.packages.length > 0 && <p className="text-sm text-muted">Installed: {created.plan.packages.join(', ')}</p>}
          </div>
        )}
        <Alert>{created?.warning}</Alert>
      </div>
    </Section>
  )
}
