import { Loader2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { post, request, useApi } from '../lib/api'
import ConfirmButton from './ConfirmButton'
import { Toggle } from './settings'
import { Alert, Button, Section } from './ui'

type Status = {
  enabled: boolean; folder: string; imageReady: boolean; imageMb: number
  freeMb: number; totalMb: number; freePercent: number; diskFreeMb: number; diskFreePercent: number
  minimumFreePercent: number; blocker: string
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
  const create = (event: FormEvent) => {
    event.preventDefault()
    setCreated(undefined)
    void run('create', async () => {
      setCreated(await post<Created>('/api/provision/vms', { description, confirmed: true }))
      setDescription('')
      onCreated()
    })
  }

  return (
    <Section title="Automatic VMs" aside={<>
      <p>{gb(data.freeMb)} of {gb(data.totalMb)} memory free ({data.freePercent}%)</p>
      <p>{gb(data.diskFreeMb)} free on the VM drive ({data.diskFreePercent}%)</p>
    </>}>
      <Toggle label="Let the AI create lab VMs" checked={data.enabled} onChange={(on) => void save(on)}
        help={`Describe a task and the AI sizes and sets up a VMware VM for it. VMs are kept small, and none is created while less than ${data.minimumFreePercent}% of memory or disk is free.`} />
      {data.enabled && (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-0 flex-1">Folder for new VMs
              <input className="mt-1" value={folder} onChange={(e) => setFolder(e.target.value)} />
            </label>
            <Button type="button" variant="secondary" disabled={!!busy || folder === data.folder} onClick={() => void save(true)}>Save folder</Button>
          </div>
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
            <p className="text-sm text-muted">
              The VM is on NAT while Ubuntu installs its packages, then moved to Host-only before it is registered and snapshotted.
            </p>
            <Button type="submit" disabled={!!busy || !!data.blocker}>
              {busy === 'create' && <Loader2 size={16} className="animate-spin" />} Create VM
            </Button>
          </form>
        </div>
      )}
      <div className="mt-3 space-y-2">
        <Alert>{failure}</Alert>
        {created && (
          <div role="status" className="note [--note:var(--good)]">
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
