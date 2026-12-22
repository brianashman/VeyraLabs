import { Loader2, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { post, useApi } from '../lib/api'
import { Alert, Button, Modal } from './ui'

const maximum = 3

/** Writes a problem by hand: the learner's words, and faults the lab knows how to make and undo. */
export default function AddProblem({ added }: { added: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}><Plus size={15} aria-hidden /> Add a problem</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Add a problem"
        description="Pick what breaks and write the ticket. It needs no AI model.">
        <Form done={() => { setOpen(false); added() }} />
      </Modal>
    </>
  )
}

function Form({ done }: { done: () => void }) {
  const faults = useApi<{ id: string; label: string; category: string; family: string }[]>('/api/studio/faults')
  const [title, setTitle] = useState('')
  const [ticket, setTicket] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  // One problem is one kind of server, so picking a fault closes the other kinds.
  const family = faults.data?.find((f) => picked.includes(f.id))?.family
  const groups = [...new Set(faults.data?.map((f) => f.family))]

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setFailure('')
    try {
      await post('/api/exercises', { title, ticket, faults: picked })
      done()
    } catch (e) {
      setFailure((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <label className="block font-semibold">Title
        <input required maxLength={80} className="mt-1 font-normal" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Orders page is failing" />
      </label>
      <label className="block font-semibold">Ticket <span className="font-normal text-muted">(optional)</span>
        <textarea maxLength={700} rows={3} className="mt-1 font-normal" value={ticket} onChange={(e) => setTicket(e.target.value)}
          placeholder="What a user reports. Describe symptoms, not causes." />
      </label>
      <fieldset>
        <legend className="font-semibold">What breaks <span className="font-normal text-muted">(one to {maximum})</span></legend>
        <Alert>{faults.error}</Alert>
        {groups.map((group) => {
          const entries = faults.data!.filter((f) => f.family === group)
          return (
            <div key={group} className="mt-2">
              <p className="label">{{ web: 'Web service', share: 'Shared folder', backup: 'Nightly backup' }[group] ?? entries[0].category}</p>
              <ul className="mt-1 space-y-1">
                {entries.map((f) => (
                  <li key={f.id}>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={picked.includes(f.id)}
                        disabled={!picked.includes(f.id) && (picked.length >= maximum || (!!family && f.family !== family))}
                        onChange={(e) => setPicked(e.target.checked ? [...picked, f.id] : picked.filter((p) => p !== f.id))} />
                      {f.label}
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </fieldset>
      <p className="text-sm text-muted">
        Choosing faults yourself means you know the answer. To be surprised, <Link to="/create" className="link">describe it to your model</Link> instead.
      </p>
      <Alert>{failure}</Alert>
      <Button type="submit" className="w-full" disabled={busy || !title.trim() || picked.length === 0}>
        {busy && <Loader2 size={16} className="animate-spin" />} Add to Problems
      </Button>
    </form>
  )
}
