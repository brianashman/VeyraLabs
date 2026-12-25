import { Loader2 } from 'lucide-react'
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ModelNeeded } from '../components/ModelPicker'
import SettingChanges from '../components/SettingChanges'
import { SettingsTabs } from '../components/settings'
import { Alert, Button, Loading, Page, Section } from '../components/ui'
import { useApi } from '../lib/api'
import { useAiReady } from '../lib/models'
import { usePrefs } from '../lib/prefs'
import { askSettings, preview, settings, type Proposal, type Setting, type Value } from '../lib/settings'
import { useSettingChanges } from '../lib/useSettingChanges'

const FILE = 'veyraLabsSettings'
const anchor = (group: string) => group.toLowerCase().replace(/[^a-z]+/g, '-')
const matches = (s: Setting, query: string) => {
  const text = `${s.id} ${s.group} ${s.name} ${s.description} ${s.keywords ?? ''}`.toLowerCase()
  return query.toLowerCase().split(/\s+/).every((word) => text.includes(word))
}

/** Every setting on one page, drawn from the registry: search, change, reset, take to another computer. */
export default function AllSettingsPage() {
  const values = useApi<{ values: Record<string, Value> }>('/api/settings')
  // Changes made elsewhere while this page is open, by the lab partner say, show here too.
  const { prefs } = usePrefs()
  const [proposal, setProposal] = useState<Proposal>()
  const { reload } = values
  useEffect(reload, [prefs, proposal, reload])
  const { apply, propose } = useSettingChanges()
  const [search, setSearch] = useSearchParams()
  const query = search.get('q') ?? ''
  const [failure, setFailure] = useState('')
  const [notice, setNotice] = useState('')
  const [wish, setWish] = useState('')
  const [asking, setAsking] = useState(false)
  const ai = useAiReady()
  const file = useRef<HTMLInputElement>(null)
  const result = useRef<HTMLDivElement>(null)
  useEffect(() => { if (proposal) result.current?.scrollIntoView({ block: 'nearest' }) }, [proposal])
  if (!values.data) return <Loading error={values.error} />
  const now = values.data.values

  const run = async (action: () => Promise<void>) => {
    setFailure('')
    setNotice('')
    try {
      await action()
    } catch (e) {
      setFailure((e as Error).message)
    } finally {
      reload()
    }
  }
  // One setting, changed by hand: at once, unless it needs a yes.
  const change = (id: string, value: Value) => run(async () => {
    const plan = await preview({ [id]: value })
    if (!plan.changes.length) return
    if (plan.changes[0].confirm) setProposal(await propose(plan, true))
    else {
      await apply({ [id]: value }, false)
      setProposal(undefined)
    }
  })
  // Several at once are listed first, and made on a yes.
  const review = (changes: Record<string, unknown>, nothing: string) => run(async () => {
    const plan = await preview(changes, true)
    if (plan.changes.length) setProposal(await propose(plan, true))
    else {
      setProposal(undefined)
      setNotice([nothing, ...plan.skipped].join(' '))
    }
  })
  const ask = (event: FormEvent) => {
    event.preventDefault()
    setAsking(true)
    void run(async () => {
      const plan = await askSettings(wish)
      if (plan.changes.length) setProposal(await propose(plan))
      else {
        setProposal(undefined)
        setNotice(plan.reply || 'The model found no setting to change for that. Try the search below.')
      }
    }).finally(() => setAsking(false))
  }
  const save = () => {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([JSON.stringify({ [FILE]: 1, settings: now }, null, 2)], { type: 'application/json' }))
    link.download = 'veyra-labs-settings.json'
    link.click()
    URL.revokeObjectURL(link.href)
  }
  const load = async (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0]
    event.target.value = ''
    if (!chosen) return
    try {
      const read = chosen.size < 100_000 ? JSON.parse(await chosen.text()) : null
      if (read?.[FILE] !== 1 || typeof read.settings !== 'object') throw new Error()
      await review(read.settings, 'That file matches your settings already.')
    } catch {
      setFailure('That is not a Veyra Labs settings file.')
    }
  }

  const found = settings.filter((s) => !query || matches(s, query))
  const groups = [...new Set(found.map((s) => s.group))]

  return (
    <Page title="Settings" subtitle="Everything you can change, in one place." actions={<SettingsTabs />}>
      {/* Room on the right, so the lab partner button floating there covers no control. */}
      <div className="max-sm:pr-11 sm:max-[104rem]:pr-36">
      <div className="mb-7 space-y-4">
        <form onSubmit={ask} className="flex flex-wrap items-end gap-2">
          <label className="min-w-0 flex-1">Ask your AI model to change something
            <input className="mt-1" maxLength={200} placeholder="Make the terminal text bigger" value={wish} onChange={(e) => setWish(e.target.value)} />
          </label>
          <Button type="submit" disabled={!wish.trim() || asking || !ai.ready}>{asking && <Loader2 size={16} className="animate-spin" />} Ask</Button>
        </form>
        <div className="empty:hidden"><ModelNeeded /></div>
        <label className="block">Search settings
          <input type="search" className="mt-1" placeholder="timer, terminal, hypothesis…" value={query}
            onChange={(e) => setSearch(e.target.value ? { q: e.target.value } : {}, { replace: true })} />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={save}>Export</Button>
          <Button size="sm" variant="secondary" onClick={() => file.current?.click()}>Import…</Button>
          <input ref={file} type="file" accept=".json,application/json" className="hidden" onChange={(e) => void load(e)} />
          <Button size="sm" variant="ghost" onClick={() => void review(Object.fromEntries(settings.map((s) => [s.id, s.default])), 'Everything is at its default.')}>Reset all…</Button>
        </div>
        <div ref={result} className="space-y-2 empty:hidden">
          <Alert>{failure}</Alert>
          {notice && <p role="status" className="note">{notice}</p>}
          {proposal && <SettingChanges proposal={proposal} onChange={setProposal} />}
        </div>
      </div>

      {!query && (
        <nav aria-label="Groups of settings" className="mb-7 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold">
          {groups.map((group) => <Link key={group} className="link" to={{ hash: anchor(group) }}>{group}</Link>)}
        </nav>
      )}
      {groups.length === 0 && <p className="text-muted" role="status">No setting matches “{query}”.</p>}
      {groups.map((group) => (
        <Section key={group} id={anchor(group)} title={group}>
          <ul className="divide-y divide-line">
            {found.filter((s) => s.group === group).map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 first:pt-0">
                <div className="min-w-48 flex-1">
                  <label htmlFor={`set-${s.id}`} className="font-semibold">{s.name}</label>
                  <p id={`help-${s.id}`} className="text-sm text-muted">{s.description}</p>
                </div>
                <Button size="sm" variant="ghost" className={now[s.id] === s.default ? 'invisible' : ''} aria-label={`Reset ${s.name}`}
                  onClick={() => void change(s.id, s.default)}>Reset</Button>
                <div className="flex w-52 items-center gap-2"><Control setting={s} value={now[s.id]} change={(v) => void change(s.id, v)} /></div>
              </li>
            ))}
          </ul>
        </Section>
      ))}
      </div>
    </Page>
  )
}

function Control({ setting: s, value, change }: { setting: Setting; value: Value; change: (value: Value) => void }) {
  const id = `set-${s.id}`
  const described = `help-${s.id}`
  // A number is sent once it is finished, not at each key.
  const [typed, setTyped] = useState(String(value))
  useEffect(() => setTyped(String(value)), [value])
  // Shift is taken as the key when it was pressed here and let go alone, so Shift+Tab only leaves the box.
  const shiftAlone = useRef(false)
  if (s.type === 'toggle') return <>
    <input id={id} type="checkbox" aria-describedby={described} checked={value === true} onChange={(e) => change(e.target.checked)} />
    <span className="text-sm text-muted" aria-hidden>{value ? 'On' : 'Off'}</span>
  </>
  if (s.type === 'order') return <Link id={id} aria-describedby={described} className="link text-sm" to="/settings/appearance#tabs">Change the order</Link>
  if (s.type === 'key') return (
    <input id={id} aria-describedby={described} className="w-12 text-center uppercase" value={String(value)} onFocus={(e) => e.target.select()}
      onKeyDown={(e) => { shiftAlone.current = e.key === 'Shift' }}
      onKeyUp={(e) => { if (e.key === 'Shift' && shiftAlone.current && s.default === 'shift') change('shift') }}
      onChange={(e) => { const letter = e.target.value.slice(-1).toLowerCase(); if (/^[a-z]$/.test(letter)) change(letter) }} />
  )
  if (s.type === 'choice') return (
    <select id={id} aria-describedby={described} value={String(value)}
      onChange={(e) => change(s.options!.find((o) => String(o.value) === e.target.value)!.value)}>
      {s.options!.map((o) => <option key={String(o.value)} value={String(o.value)}>{o.label}</option>)}
    </select>
  )
  const commit = () => {
    if (typed.trim() && Number(typed) !== value) change(Number(typed))
    else setTyped(String(value))
  }
  return <>
    <input id={id} type="number" aria-describedby={described} min={s.min} max={s.max} step={s.step} value={typed}
      onChange={(e) => setTyped(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit() }} />
    {s.unit && <span className="text-sm text-muted">{s.unit}</span>}
  </>
}
