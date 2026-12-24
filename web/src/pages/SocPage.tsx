import { Loader2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import Investigations from '../components/Investigations'
import { ModelNeeded } from '../components/ModelPicker'
import SectionTabs from '../components/SectionTabs'
import { WritingChoice } from '../components/Written'
import Tuning from '../components/Tuning'
import { Alert, Button, Difficulty, Loading, Page, Section, cn } from '../components/ui'
import { post, request, skillName, useApi, when, type Attempt } from '../lib/api'
import type { InvestigationList } from '../lib/investigation'
import { useAiReady } from '../lib/models'
import { usePrefs, type Prefs } from '../lib/prefs'
import { optionsOf, type ShiftOptions, type SocOverview } from '../lib/soc'

/** Everything about security operations: the alert queue and its settings, past shifts and single investigations. */
export default function SocPage() {
  const { data, error } = useApi<SocOverview>('/api/soc')
  const { data: attempts } = useApi<Attempt[]>('/api/attempts')
  const { prefs, set } = usePrefs()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  // An opening the model wrote for the next shift.
  const [story, setStory] = useState('')
  const navigate = useNavigate()
  // Which tab is showing. The tabs are listed in lib/menus.ts.
  const view = useSearchParams()[0].get('view') ?? 'queue'
  if (!data) return <Loading error={error} />

  const past = attempts?.filter((a) => a.exerciseId === 'soc.shift' && a.status === 'completed') ?? []
  const start = async () => {
    setBusy(true)
    setFailure('')
    try {
      const attempt = await post<Attempt>('/api/soc/shifts', { options: optionsOf(prefs), story })
      navigate(`/attempts/${attempt.id}`)
    } catch (e) {
      setFailure((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Page title="SOC" subtitle="The daily work of a security analyst, on Windows and network logs.">
      <SectionTabs set="SOC" />

      {view === 'queue' && <Section title="Alert queue" aside="No VM needed.">
        <p className="reading">
          A shift puts alerts from several companies in one queue. Some are attacks and some only look like one. Search each
          company's logs, close the false alarms, escalate the rest, then build a timeline and write up what you found.
        </p>
        <p className="mt-3 flex flex-wrap items-center gap-x-4 text-sm text-muted">
          <Difficulty level={data.difficulty} />
          <span>About {prefs.socCompanies * 10} minutes with {prefs.socCompanies} {prefs.socCompanies === 1 ? 'company' : 'companies'}</span>
          {data.completed > 0 && <span>{data.completed} finished · best {data.bestScore}</span>}
        </p>
        <p className="mt-2 text-sm text-muted"><span className="font-semibold">Skills:</span> {data.skills.map(skillName).join(', ')}</p>
        {story && !data.openAttemptId && <p className="reading mt-3 border-l-3 border-accent pl-4">{story}</p>}
        <Alert>{failure}</Alert>
        {!data.available && <p className="note mt-3 text-sm [--note:var(--warn)]">The alert queue needs Veyra, which this copy of Veyra Labs was built without. To add it, clone Veyra beside Veyra Labs and build again, as the README describes. Lessons and problems work without it.</p>}
        {data.available && !data.openAttemptId && <div className="mt-4"><WritingChoice label="Require a written handover note" /></div>}
        <div className="mt-4">
          {data.openAttemptId ? (
            <Button asChild><Link to={`/attempts/${data.openAttemptId}`}>Continue your shift</Link></Button>
          ) : (
            <Button disabled={!data.available || busy} onClick={start}>
              {busy ? <><Loader2 size={16} className="animate-spin" /> Generating the logs…</> : 'Start a shift'}
            </Button>
          )}
        </div>
      </Section>}

      {view === 'settings' && <Settings prefs={prefs} set={set} planned={(options, written) => {
        set({
          socCompanies: options.companies, socMix: options.mix, socHardest: options.hardest, socAlerts: options.maxAlerts,
          socHints: options.hints, socGuidance: options.guidance,
        })
        setStory(written)
      }} />}

      {view === 'queue' && past.length > 0 && (
        <Section title="Past shifts">
          <ul className="divide-y divide-line">
            {past.slice(0, 10).map((a) => (
              <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2.5 first:pt-0">
                <Link to={`/attempts/${a.id}`} className="link">{when(a.startedAt)}</Link>
                <span className={cn('font-semibold', a.debrief?.card.resolved ? 'text-good' : 'text-warn')}>
                  {a.debrief?.card.resolved ? 'Solved' : 'Not solved'} · <span className="tabular-nums">{a.debrief?.card.score}</span>
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {view === 'investigations' && <SingleCases />}
      {view === 'tuning' && <Tuning />}
    </Page>
  )
}

const choice = 'flex items-center justify-between gap-3 text-sm font-semibold'

function Settings({ prefs, set, planned }:
  { prefs: Prefs; set: (patch: Partial<Prefs>) => void; planned: (options: ShiftOptions, story: string) => void }) {
  const { data } = useApi<InvestigationList>('/api/investigations')
  const skipped = prefs.socSkip.split(' ').filter(Boolean)
  const tick = (id: string, on: boolean) => set({ socSkip: (on ? skipped.filter((s) => s !== id) : [...skipped, id]).join(' ') })
  const toggle = (key: 'socHints' | 'socGuidance' | 'socAi', label: string, note: string) => (
    <label className="flex items-start gap-2.5">
      <input type="checkbox" className="mt-1" checked={prefs[key]} onChange={(e) => set({ [key]: e.target.checked })} />
      <span><span className="font-semibold">{label}</span><span className="block text-sm text-muted">{note}</span></span>
    </label>
  )
  return (
    <Section id="settings" title="Shift settings" aside="Used for your next shift and saved.">
      <div className="grid gap-x-10 gap-y-2 sm:grid-cols-2">
        <label className={choice}>Companies
          <select className="w-44 font-normal" value={prefs.socCompanies} onChange={(e) => set({ socCompanies: Number(e.target.value) })}>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label className={choice}>Longest queue
          <select className="w-44 font-normal" value={prefs.socAlerts} onChange={(e) => set({ socAlerts: Number(e.target.value) })}>
            <option value={0}>Every alert</option>
            {[...new Set([5, 8, 12, 20, prefs.socAlerts])].filter(Boolean).sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n} alerts</option>)}
          </select>
        </label>
        <label className={choice}>Companies under attack
          <select className="w-44 font-normal" value={prefs.socMix} onChange={(e) => set({ socMix: e.target.value as Prefs['socMix'] })}>
            <option value="fewer">About a quarter</option>
            <option value="some">About half</option>
            <option value="more">About three quarters</option>
          </select>
        </label>
        <label className={choice}>Hardest case
          <select className="w-44 font-normal" value={prefs.socHardest} onChange={(e) => set({ socHardest: Number(e.target.value) as Prefs['socHardest'] })}>
            <option value={1}>Easy only</option>
            <option value={2}>Up to medium</option>
            <option value={3}>Any</option>
          </select>
        </label>
      </div>
      {prefs.socCompanies < 4 && <p className="mt-2 text-sm text-muted">A shift with fewer than 4 companies earns less XP and counts for less toward your skills.</p>}

      <div className="mt-5 space-y-2">
        {toggle('socHints', 'Hints', 'Advice on an alert, for 10 points each.')}
        {toggle('socGuidance', 'Guidance', 'Says what each rule looks for and starts the log search on its records. Turn it off to find them yourself.')}
        {toggle('socAi', 'AI help', 'Your model can explain records and alerts and review your handover. It is never told the answers.')}
      </div>

      {!!data?.investigations.length && (
        <fieldset className="mt-5">
          <legend className="label">Cases a shift can draw from</legend>
          <ul className="mt-1 grid gap-x-10 sm:grid-cols-2">
            {data.investigations.map((i) => (
              <li key={i.id}>
                <label className="flex items-center gap-2.5 py-0.5">
                  <input type="checkbox" checked={!skipped.includes(i.id)} onChange={(e) => tick(i.id, e.target.checked)} /> {i.title}
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}

      {prefs.socAi && <Describe planned={planned} />}
    </Section>
  )
}

/** Plain words to settings, with a short opening, by the loaded model. */
function Describe({ planned }: { planned: (options: ShiftOptions, story: string) => void }) {
  const ai = useAiReady()
  const [wanted, setWanted] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const ask = async (event: FormEvent) => {
    event.preventDefault()
    if (!wanted.trim() || !ai.ready) return
    setBusy(true)
    setFailure('')
    setNote('')
    try {
      const plan = await post<{ options: ShiftOptions; story: string; note: string }>('/api/soc/plan', { request: wanted })
      planned(plan.options, plan.story)
      setNote(plan.note || 'The settings above are changed.')
    } catch (e) {
      setFailure((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={ask} className="mt-5 border-t border-line pt-4">
      <label htmlFor="describe" className="block font-semibold">Or describe the shift you want</label>
      <p className="text-sm text-muted">Your model sets the choices above and writes a short opening.</p>
      <div className="mt-2 flex gap-2">
        <input id="describe" maxLength={400} placeholder="A short, gentle one before work" value={wanted} onChange={(e) => setWanted(e.target.value)} />
        <Button type="submit" variant="secondary" disabled={busy || !wanted.trim() || !ai.ready}>
          {busy ? <><Loader2 size={16} className="animate-spin" /> Planning…</> : 'Plan it'}
        </Button>
      </div>
      {note && <p className="mt-2 text-sm" role="status">Your model: {note}</p>}
      <Alert>{failure}</Alert>
      <ModelNeeded />
    </form>
  )
}

/** One incident at a time, with questions and hints. Deleted ones are restored here. */
function SingleCases() {
  const removed = useApi<{ id: string; title: string }[]>('/api/exercises/removed')
  // Changing the key lists the investigations again after a restore.
  const [turn, setTurn] = useState(0)
  const [failure, setFailure] = useState('')
  const deleted = removed.data?.filter((r) => r.id.startsWith('veyra.')) ?? []
  const act = async (action: () => Promise<unknown>) => {
    setFailure('')
    try {
      await action()
    } catch (e) {
      setFailure((e as Error).message)
    }
    removed.reload()
    setTurn((n) => n + 1)
  }
  return (
    <>
      <Investigations key={turn} deleted={deleted.map((r) => r.id)} shown={() => true}
        remove={(id) => act(() => request(`/api/exercises/${id}`, 'DELETE'))} />
      {!!deleted.length && (
        <Section title="Deleted" aside="Past results and skills are kept." fold={{ id: 'deleted-investigations', summary: `${deleted.length} deleted` }}>
          <ul className="divide-y divide-line">
            {deleted.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="font-serif">{r.title}</span>
                <Button variant="secondary" size="sm" onClick={() => act(() => post(`/api/exercises/${r.id}/restore`))}>Restore</Button>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Alert>{failure}</Alert>
    </>
  )
}
