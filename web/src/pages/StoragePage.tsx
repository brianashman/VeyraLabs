import { FolderOpen } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { size } from '../components/ClearData'
import ConfirmButton from '../components/ConfirmButton'
import CopyButton from '../components/CopyButton'
import { SettingsTabs } from '../components/settings'
import { Alert, Badge, Button, Loading, Page, Section } from '../components/ui'
import { post, request, useApi } from '../lib/api'

type Item = { id: string; group: string; name: string; folder: string; bytes: number; note: string; tags: string[]; removable: boolean }
type Report = { vmFolder: string; imageFolder: string; items: Item[] }

const groups = [
  { id: 'data', title: 'App data' },
  { id: 'vms', title: 'Virtual machines' },
  { id: 'images', title: 'Installer images' },
]

/** Where everything is and how large it is, with what is safe to remove. */
export default function StoragePage() {
  const report = useApi<Report>('/api/storage')
  const [failure, setFailure] = useState('')
  const data = report.data
  if (!data) return <Loading error={report.error} />

  const open = async (id: string) => {
    setFailure('')
    try {
      await post('/api/storage/open', { id })
    } catch (e) {
      setFailure((e as Error).message)
    }
  }
  const about: Record<string, React.ReactNode> = {
    data: <>To clear your history or settings, use <Link className="font-semibold underline" to="/settings/advanced#data">Your data</Link>.</>,
    vms: <>Every VM in {data.vmFolder ? <code className="break-all">{data.vmFolder}</code> : 'your VM folder'} and every registered lab. Veyra Labs never deletes a VM from here.</>,
    images: <>Disc and disk images in that folder and in <code className="break-all">{data.imageFolder}</code>.</>,
  }

  return (
    <Page title="Settings" subtitle="What is on this computer, and what is safe to remove." actions={<SettingsTabs />}>
      <Alert>{failure}</Alert>
      {groups.map((group) => {
        const items = data.items.filter((i) => i.group === group.id)
        return (
          <Section key={group.id} title={group.title}>
            <p className="max-w-[68ch] text-muted">{about[group.id]}</p>
            {items.length === 0 && <p className="mt-3">Nothing here.</p>}
            <ul className="mt-3 divide-y divide-line border-y border-line empty:hidden" aria-label={group.title}>
              {items.map((item) => (
                <li key={item.id} className="py-3">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <b className="min-w-0 break-all">{item.name}</b>
                    {item.tags.map((tag) => <Badge key={tag}>{tag}</Badge>)}
                    <span className="ml-auto whitespace-nowrap tabular-nums">{size(item.bytes)}</span>
                  </div>
                  <p className="flex items-center gap-1 text-xs text-muted">
                    <span className="min-w-0 break-all">{item.folder}</span><CopyButton text={item.folder} what={`folder of ${item.name}`} />
                  </p>
                  <p className="max-w-[68ch] text-sm">{item.note}</p>
                  <div className="mt-2 flex gap-2">
                    <Button variant="secondary" size="sm" onClick={() => void open(item.id)}><FolderOpen size={14} /> Open folder</Button>
                    {item.removable && (
                      <ConfirmButton variant="danger" size="sm" title={`Remove ${item.name}?`} confirm="Remove"
                        description={`This deletes the file from ${item.folder}. ${item.note}`}
                        action={async () => report.setData(await request<Report>('/api/storage/remove', 'POST', { id: item.id, confirmed: true }))}>
                        Remove
                      </ConfirmButton>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </Section>
        )
      })}
    </Page>
  )
}
