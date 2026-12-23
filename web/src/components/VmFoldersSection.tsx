import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { request, useApi } from '../lib/api'
import { Alert, Button, Section } from './ui'

type Status = { enabled: boolean; folder: string; vmwareFolder: string; imageFolder: string }

/** Where new VMs and downloaded images go. Nothing already there is moved. */
export default function VmFoldersSection() {
  const status = useApi<Status>('/api/provision')
  const [folder, setFolder] = useState('')
  const [imageFolder, setImageFolder] = useState('')
  const [failure, setFailure] = useState('')
  const [notice, setNotice] = useState('')
  const data = status.data
  useEffect(() => {
    setFolder(data?.folder ?? '')
    setImageFolder(data?.imageFolder ?? '')
  }, [data?.folder, data?.imageFolder])
  if (!data) return <Section id="folders" title="VM folders"><Alert>{status.error}</Alert></Section>

  const save = async (change: { folder: string; imageFolder?: string }) => {
    setFailure('')
    setNotice('')
    try {
      status.setData(await request<Status>('/api/provision', 'PUT', { enabled: data.enabled, ...change }))
      setNotice('Saved.')
    } catch (e) {
      setFailure((e as Error).message)
    }
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    void save({ folder, ...(imageFolder !== data.imageFolder && { imageFolder }) })
  }

  return (
    <Section id="folders" title="VM folders">
      <form onSubmit={submit} className="space-y-3">
        <label className="block">Folder for new VMs
          <input className="mt-1" placeholder="Full path of a folder" value={folder} onChange={(e) => setFolder(e.target.value)} />
        </label>
        <p className="text-sm text-muted">
          {!data.vmwareFolder ? 'VMware has no default VM folder set, so enter one here.'
            : data.folder === data.vmwareFolder ? "This is VMware's own default folder, and follows it if you change it in VMware."
              : <>VMware's default is <code className="break-all">{data.vmwareFolder}</code>.{' '}
                <button type="button" className="cursor-pointer font-semibold underline" onClick={() => void save({ folder: '' })}>Use it</button></>}
        </p>
        <label className="block">Folder for downloaded images
          <input className="mt-1" placeholder="Full path of a folder" value={imageFolder} onChange={(e) => setImageFolder(e.target.value)} />
        </label>
        <p className="text-sm text-muted">
          Changing a folder moves nothing: your VMs and downloads stay where they are and keep working. <Link className="font-semibold underline" to="/settings/storage">See what is there</Link>.
        </p>
        <Button type="submit">Save folders</Button>
      </form>
      <div className="mt-3 space-y-2">
        <Alert>{failure}</Alert>
        {notice && <p role="status" className="note appear text-good [--note:var(--good)]">{notice}</p>}
      </div>
    </Section>
  )
}
