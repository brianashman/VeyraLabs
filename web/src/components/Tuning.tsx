import { Check, Loader2, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { post, useApi } from '../lib/api'
import { stamp, type LogEvent } from '../lib/investigation'
import { Alert, Button, Loading, Section, cn } from './ui'

type Setting = { id: string; label: string; choices: { value: string; label: string }[]; default: string }
type Goal = { id: string; text: string }
type Rule = { id: string; title: string; about: string; settings: Setting[]; goals: Goal[] }
type TuningList = { available: boolean; rules: { rule: Rule; solved: string[] }[] }
type Outcome = { id: string; day: number; time: string; attack: boolean; title: string; flagged: boolean; measure: string; records: number; examples: LogEvent[] }
type Result = {
  seed: number; organization: string; days: number; events: number; alerts: number; attacks: number; caught: number; falseAlarms: number
  episodes: Outcome[]; passed: string[]; solved: string[]; explanation: string[]
}

/** Change a detection rule, run it over days Veyra generates, and see what it catches and what it gets wrong. */
export default function Tuning() {
  const { data, error } = useApi<TuningList>('/api/soc/tuning')
  const [chosen, setChosen] = useState('')
  if (!data) return <Loading error={error} />
  const open = data.rules.find((r) => r.rule.id === chosen) ?? data.rules[0]

  return (
    <>
      <Section title="Rule tuning" aside="No VM needed.">
        <p className="reading">
          A detection rule that never misses is usually unbearable to work with. Change a rule, run it over several days of
          logs, and find settings that meet the goal. Any settings that do are right.
        </p>
        <p className="mt-2 text-sm text-muted">New to this? <Link to="/learn/tuning-rules" className="link">Read the short lesson.</Link></p>
        {!data.available && <p className="note mt-3 text-sm [--note:var(--warn)]">This needs Veyra, which this copy of Veyra Labs was built without.</p>}
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {data.rules.map(({ rule, solved }) => (
            <li key={rule.id}>
              <button type="button" aria-pressed={rule.id === open.rule.id} onClick={() => setChosen(rule.id)}
                className={cn('flex w-full items-baseline justify-between gap-4 border-l-3 py-2.5 pl-3 text-left',
                  rule.id === open.rule.id ? 'border-accent font-semibold' : 'border-transparent text-muted hover:text-ink')}>
                <span className="font-serif">{rule.title}</span>
                <span className="text-sm tabular-nums">{solved.length} of {rule.goals.length} goals met</span>
              </button>
            </li>
          ))}
        </ul>
      </Section>
      <Bench key={open.rule.id} rule={open.rule} solved={open.solved} available={data.available}
        record={(solved) => { open.solved = solved }} />
    </>
  )
}

function Bench({ rule, solved, available, record }: { rule: Rule; solved: string[]; available: boolean; record: (solved: string[]) => void }) {
  const [values, setValues] = useState(() => Object.fromEntries(rule.settings.map((s) => [s.id, s.default])))
  const [result, setResult] = useState<Result>()
  // The settings the shown result was made with, to say when they have since changed.
  const [ran, setRan] = useState('')
  const [met, setMet] = useState(solved)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')

  const run = async (seed?: number) => {
    setBusy(true)
    setFailure('')
    try {
      const next = await post<Result>(`/api/soc/tuning/${rule.id}/run`, { values, seed })
      setResult(next)
      setRan(JSON.stringify(values))
      setMet(next.solved)
      record(next.solved)
    } catch (e) {
      setFailure((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const stale = result && ran !== JSON.stringify(values)
  const flagged = result?.episodes.filter((e) => !e.attack && e.flagged) ?? []
  const quiet = result?.episodes.filter((e) => !e.attack && !e.flagged) ?? []

  return (
    <>
      <Section title={rule.title}>
        <p className="reading">{rule.about}</p>
        <div className="mt-4 grid gap-x-10 gap-y-2 sm:grid-cols-2">
          {rule.settings.map((s) => (
            <label key={s.id} className="flex flex-wrap items-center justify-between gap-x-3 text-sm font-semibold">
              {s.label}
              <select className="w-64 max-w-full font-normal" value={values[s.id]} onChange={(e) => setValues({ ...values, [s.id]: e.target.value })}>
                {s.choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </label>
          ))}
        </div>
        <ul className="mt-4 space-y-1">
          {rule.goals.map((g) => (
            <li key={g.id} className="flex items-start gap-2">
              <span className="w-24 shrink-0 text-sm font-semibold">
                {result?.passed.includes(g.id) && !stale ? <span className="text-good">Passes</span>
                  : met.includes(g.id) ? <span className="text-muted">Met before</span> : <span className="text-muted">Goal</span>}
              </span>
              <span>{g.text}</span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button disabled={!available || busy} onClick={() => run(result?.seed)}>
            {busy ? <><Loader2 size={16} className="animate-spin" /> Running…</> : 'Run the rule'}
          </Button>
          {result && <Button variant="secondary" disabled={busy} onClick={() => run()}>Try other days</Button>}
          {stale && <span className="text-sm text-muted" role="status">Settings changed. Run again to see the effect.</span>}
        </div>
        <Alert>{failure}</Alert>
      </Section>

      {result && (
        <div className={cn(stale && 'opacity-60')}>
          <Section title="Result" aside={`${result.organization} · ${result.days} days · ${result.events.toLocaleString()} records`}>
            <p className="text-lg font-semibold" role="status">
              Caught {result.caught} of {result.attacks} attacks, with {result.falseAlarms} false {result.falseAlarms === 1 ? 'alarm' : 'alarms'}
              <span className="font-normal text-muted"> ({result.alerts} {result.alerts === 1 ? 'alert' : 'alerts'} in all)</span>
            </p>
            <h3 className="label mt-4">Attacks</h3>
            <Episodes list={result.episodes.filter((e) => e.attack)} />
            <h3 className="label mt-4">Normal activity it flagged</h3>
            {flagged.length ? <Episodes list={flagged} /> : <p className="mt-1 text-sm text-muted">None.</p>}
            {quiet.length > 0 && (
              <details className="mt-4">
                <summary className="cursor-pointer text-sm font-semibold text-muted">Normal activity it left alone ({quiet.length})</summary>
                <Episodes list={quiet} />
              </details>
            )}
          </Section>
          {result.explanation.length > 0 && (
            <Section title="The trade-off">
              <ul className="reading space-y-2">{result.explanation.map((line) => <li key={line}>{line}</li>)}</ul>
            </Section>
          )}
        </div>
      )}
    </>
  )
}

function Episodes({ list }: { list: Outcome[] }) {
  return (
    <ul className="mt-1 divide-y divide-line">
      {list.map((e) => {
        const good = e.attack === e.flagged
        const Mark = good ? Check : X
        return (
          <li key={e.id} className="py-2">
            <details>
              <summary className="flex cursor-pointer flex-wrap items-baseline gap-x-3">
                <span className={cn('inline-flex w-24 shrink-0 items-center gap-1 text-sm font-semibold', good ? 'text-good' : 'text-bad')}>
                  <Mark size={14} aria-hidden />
                  {e.attack ? (e.flagged ? 'Caught' : 'Missed') : e.flagged ? 'False alarm' : 'Quiet'}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block">{e.title}</span>
                  <span className="block text-sm text-muted">Day {e.day}, {stamp(e.time).slice(6, 11)} · {e.measure}</span>
                </span>
              </summary>
              <ul className="mt-2 space-y-1 pl-4 font-mono text-xs text-muted sm:pl-27">
                {e.examples.map((r) => <li key={r.id} className="break-all">{stamp(r.time)} {r.host.split('.')[0]} {r.summary}</li>)}
                {e.records > e.examples.length && <li>and {e.records - e.examples.length} more records</li>}
              </ul>
            </details>
          </li>
        )
      })}
    </ul>
  )
}
