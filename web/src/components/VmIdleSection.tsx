import { useEffect, useState, type FormEvent } from 'react'
import { request, useApi } from '../lib/api'
import { Toggle } from './settings'
import { Alert, Button, Section } from './ui'

type Idle = { enabled: boolean; minutes: number }

/** Turns off lab VMs that nobody is using. */
export default function VmIdleSection() {
  const saved = useApi<Idle>('/api/vms/idle')
  const [form, setForm] = useState<Idle>()
  const [failure, setFailure] = useState('')
  const [notice, setNotice] = useState('')
  useEffect(() => setForm(saved.data), [saved.data])
  if (!form) return <Section title="Idle VMs"><Alert>{saved.error}</Alert></Section>

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setFailure('')
    setNotice('')
    try {
      saved.setData(await request<Idle>('/api/vms/idle', 'PUT', form))
      setNotice(form.enabled ? `Saved. Idle VMs shut down after ${form.minutes} minutes.` : 'Saved. VMs stay on until you shut them down.')
    } catch (e) {
      setFailure((e as Error).message)
    }
  }

  return (
    <Section title="Idle VMs">
      <form onSubmit={save} className="space-y-3">
        <Toggle label="Shut down VMs that are not being used" checked={form.enabled} onChange={(enabled) => setForm({ ...form, enabled })}
          help="Only VMs registered in Veyra Labs. You are warned 2 minutes before, and the VM is shut down properly, not switched off." />
        <label className="block max-w-48">Minutes without use
          <input type="number" required className="mt-1" min={5} max={1440} disabled={!form.enabled} value={form.minutes}
            onChange={(e) => setForm({ ...form, minutes: Number(e.target.value) })} />
        </label>
        <p className="max-w-[68ch] text-sm text-muted">
          An open terminal or a running task counts as use. Work done directly in VMware or your own SSH window cannot be seen.
          Veyra Labs has to be running.
        </p>
        <Button type="submit">Save</Button>
      </form>
      <div className="mt-3 space-y-2">
        <Alert>{failure}</Alert>
        {notice && <p role="status" className="note appear text-good [--note:var(--good)]">{notice}</p>}
      </div>
    </Section>
  )
}
