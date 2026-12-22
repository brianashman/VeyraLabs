import { useEffect, useState, type FormEvent } from 'react'
import { request, useApi } from '../lib/api'
import { Alert, Button, Section } from './ui'

type Limits = { memoryKeepGb: number; memoryKeepPercent: number; diskKeepGb: number; diskKeepPercent: number }
type Status = { enabled: boolean; folder: string; limits: Limits; memoryKeepMb: number; diskKeepMb: number }

const fields: { key: keyof Limits; label: string; min: number; max: number }[] = [
  { key: 'memoryKeepGb', label: 'Memory, at least (GB)', min: 1, max: 256 },
  { key: 'memoryKeepPercent', label: 'Memory, or this share (%)', min: 0, max: 90 },
  { key: 'diskKeepGb', label: 'Disk, at least (GB)', min: 5, max: 10000 },
  { key: 'diskKeepPercent', label: 'Disk, or this share (%)', min: 0, max: 90 },
]

/** How much of this computer an automatic VM must leave alone. */
export default function VmLimitsSection() {
  const status = useApi<Status>('/api/provision')
  const [form, setForm] = useState<Limits>()
  const [failure, setFailure] = useState('')
  const [notice, setNotice] = useState('')
  useEffect(() => setForm(status.data?.limits), [status.data])
  const data = status.data
  if (!data || !form) return <Section title="Automatic VM limits"><Alert>{status.error}</Alert></Section>

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setFailure('')
    setNotice('')
    try {
      status.setData(await request<Status>('/api/provision', 'PUT', { enabled: data.enabled, folder: data.folder, limits: form }))
      setNotice('Saved.')
    } catch (e) {
      setFailure((e as Error).message)
    }
  }

  return (
    <Section title="Automatic VM limits" fold={{ id: 'advanced.limits', summary: `Keep ${(data.memoryKeepMb / 1024).toFixed(1)} GB memory and ${(data.diskKeepMb / 1024).toFixed(0)} GB disk free` }}>
      <p className="max-w-[68ch]">
        What must stay free once a new VM is running and its disk is full. The larger of each pair applies, and creating a VM that would break one asks you first. On this computer that is{' '}
        {(data.memoryKeepMb / 1024).toFixed(1)} GB of memory and {(data.diskKeepMb / 1024).toFixed(0)} GB of disk.
      </p>
      <form onSubmit={save} className="mt-4 grid gap-3 sm:grid-cols-2">
        {fields.map((field) => (
          <label key={field.key}>{field.label}
            <input type="number" required className="mt-1" min={field.min} max={field.max} value={form[field.key]}
              onChange={(e) => setForm({ ...form, [field.key]: Number(e.target.value) })} />
          </label>
        ))}
        <Button type="submit" className="justify-self-start">Save limits</Button>
      </form>
      <div className="mt-3 space-y-2">
        <Alert>{failure}</Alert>
        {notice && <p role="status" className="note appear text-good [--note:var(--good)]">{notice}</p>}
      </div>
    </Section>
  )
}
