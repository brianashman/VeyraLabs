import { useState } from 'react'
import { Alert, Button } from '../components/ui'
import { difficultyName, useApi, type Exercise } from '../lib/api'
import { suits } from './rackList'
import type { Server } from './useServer'

/**
 * The problems that suit one rack, to pick from. Nothing starts until "Open terminal" is pressed, and the problem that
 * was on the rack stays open in History.
 */
export default function Chooser({ server, done }: { server: Server; done: () => void }) {
  const { data, error } = useApi<Exercise[]>('/api/exercises')
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const found = (data ?? []).filter((e) => suits(server, e.id) && words.every((w) => `${e.title} ${e.category} ${difficultyName(e.difficulty)} ${e.solved ? 'solved' : 'unsolved'}`.toLowerCase().includes(w)))
    .sort((a, b) => Number(a.solved) - Number(b.solved) || a.difficulty - b.difficulty)
  const open = (id: string) => {
    setBusy(true)
    void server.pick(id).then((ok) => { setBusy(false); if (ok) done() })
  }
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
      <label className="label block" htmlFor="rack-problem">Problems for {server.name}</label>
      <input id="rack-problem" type="search" autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Title, level or unsolved" className="mt-1 w-full" />
      <Alert>{error}</Alert>
      <ul className="mt-2 divide-y divide-line border-y border-line">
        {found.map((e) => (
          <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{e.title}</span>
              <span className="text-sm text-muted">{difficultyName(e.difficulty)} · {e.solved ? 'Solved' : 'Not solved'}</span>
            </span>
            {server.attempt?.exerciseId === e.id && server.attempt.status === 'active'
              ? <span className="text-sm text-muted">On this rack now</span>
              : <Button size="sm" variant="secondary" disabled={busy} aria-label={`Open terminal with ${e.title}`} onClick={() => open(e.id)}>Open terminal</Button>}
          </li>
        ))}
      </ul>
      {data && found.length === 0 && <p className="mt-2 text-sm text-muted">No problem matches.</p>}
    </div>
  )
}
