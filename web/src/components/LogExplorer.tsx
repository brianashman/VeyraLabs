import { ChevronDown, ChevronRight } from 'lucide-react'
import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { request } from '../lib/api'
import { stamp, type LogEvent, type LogPage } from '../lib/investigation'
import { usePrefs } from '../lib/prefs'
import AskModel from './AskModel'
import CopyButton from './CopyButton'
import { Alert, Button, cn } from './ui'

const pageSize = 100
// A value with spaces is quoted so it stays one search term.
const term = (name: string, value: string) => /\s/.test(value) ? `${name}="${value.replaceAll('"', '')}"` : `${name}=${value}`

/** Every record of the incident on one timeline, with filtering, counting by field and the raw fields of each record. */
export default function LogExplorer({ url, sources, hosts, initial, alert, actions, explain }: {
  /** The search address of one case's records. */
  url: string; sources: string[]; hosts: string[]
  /** What the search starts with, such as what an alert is about. */
  initial?: { eventId?: string; text?: string }
  /** An alert to open on: its computer's records from just before it, with its own records marked. */
  alert?: { title: string; host: string; time: string; records: string[]; offset: number } | null
  /** What can be done with a record, shown under its fields. */
  actions?: (event: LogEvent) => ReactNode
  /** Whose logs these are, so a record can be explained by the model. */
  explain?: { attemptId: string; caseId?: string }
}) {
  const { prefs } = usePrefs()
  const around = { source: '', host: alert?.host ?? '', eventId: '', text: '', groupBy: '', offset: alert?.offset ?? 0 }
  const everything = { source: '', host: '', eventId: '', text: '', groupBy: '', offset: 0 }
  const [filter, setFilter] = useState(alert ? around : { ...everything, eventId: initial?.eventId ?? '', text: initial?.text ?? '' })
  const [page, setPage] = useState<LogPage>()
  const [error, setError] = useState('')
  const [open, setOpen] = useState('')
  // The rows on screen belong to the previous filter until the search returns.
  const [stale, setStale] = useState(false)
  const change = (next: Partial<typeof filter>) => setFilter((f) => ({ ...f, offset: 0, ...next }))

  useEffect(() => {
    const controller = new AbortController()
    const query = new URLSearchParams()
    for (const [key, value] of Object.entries(filter)) if (value) query.set(key, String(value))
    setStale(true)
    // Waits for typing to pause, so each keystroke does not search every record.
    const timer = setTimeout(() => request<LogPage>(`${url}?${query}`, 'GET', undefined, controller.signal)
      .then((p) => { setPage(p); setError(''); setStale(false) }, (e: Error) => { if (!controller.signal.aborted) { setError(e.message); setStale(false) } }), 200)
    return () => { clearTimeout(timer); controller.abort() }
  }, [url, filter])

  const addTerm = (name: string, value: string) => change({ text: [filter.text.trim(), term(name, value)].filter(Boolean).join(' ') })

  return (
    <div className="flex h-full min-h-0 flex-col">
      <form className="grid grid-cols-6 gap-2 border-b border-line p-3 *:col-span-2 2xl:grid-cols-[1fr_1fr_6rem_2fr_1fr] 2xl:*:col-span-1" onSubmit={(e) => e.preventDefault()}>
        <select aria-label="Source" value={filter.source} onChange={(e) => change({ source: e.target.value })}>
          <option value="">All sources</option>
          {sources.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select aria-label="Host" value={filter.host} onChange={(e) => change({ host: e.target.value })}>
          <option value="">All hosts</option>
          {hosts.map((h) => <option key={h}>{h}</option>)}
        </select>
        <input aria-label="Event ID" placeholder="Event ID" title="The number Windows gives each kind of event" inputMode="numeric" value={filter.eventId} onChange={(e) => change({ eventId: e.target.value.replace(/\D/g, '').slice(0, 5) })} />
        <input aria-label="Search" className="col-span-4! 2xl:col-span-1!" placeholder="Search words, or Field=value" title="Words must all appear. Field=value matches one field exactly." value={filter.text} onChange={(e) => change({ text: e.target.value })} />
        <select aria-label="Count by field" title="Groups the matching records by one field and counts each value" value={filter.groupBy} onChange={(e) => change({ groupBy: e.target.value })}>
          <option value="">Count by…</option>
          {filter.groupBy && !page?.fields.includes(filter.groupBy) && <option>{filter.groupBy}</option>}
          {page?.fields.map((f) => <option key={f}>{f}</option>)}
        </select>
        {(filter.source || filter.host || filter.eventId || filter.text || filter.groupBy) && (
          <Button type="button" size="sm" variant="ghost" className="col-span-6! justify-self-start px-0 2xl:col-span-5!" onClick={() => change({ source: '', host: '', eventId: '', text: '', groupBy: '' })}>
            Clear filters
          </Button>
        )}
      </form>

      {alert && (
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-line bg-sunk px-3 py-2 text-sm">
          <p className="min-w-0 flex-1"><b>The alert:</b> {alert.title}, on {alert.host} at {stamp(alert.time)}. Its records are marked.</p>
          <button type="button" className="link cursor-pointer" onClick={() => setFilter(around)}>Go to the alert</button>
          <button type="button" className="link cursor-pointer" onClick={() => setFilter(everything)}>All records</button>
        </div>
      )}
      <Alert>{error}</Alert>
      {page && filter.groupBy && (
        <div className="max-h-48 shrink-0 overflow-y-auto border-b border-line bg-sunk px-3 py-2 text-sm">
          <p className="label">{page.distinct} different values of {filter.groupBy}{page.distinct > page.groups.length && `, the ${page.groups.length} most common shown`}</p>
          <ul>
            {page.groups.map((g) => (
              <li key={g.value} className="flex gap-3">
                <span className="w-14 shrink-0 text-right tabular-nums">{g.count}</span>
                <button type="button" className="link min-w-0 cursor-pointer truncate text-left font-mono text-xs leading-5" title="Show only these" onClick={() => addTerm(filter.groupBy, g.value)}>{g.value}</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Dimming waits a moment, so a quick search does not flicker. */}
      <div aria-busy={stale} className={cn('min-h-0 flex-1 overflow-auto transition-opacity', stale && 'opacity-50 delay-300')}>
        <table className="w-full table-fixed border-collapse text-left text-sm">
          <thead className="sticky top-0 bg-surface">
            <tr className="border-b border-ink">
              <th scope="col" className="w-36 px-3 py-1.5 font-semibold">Time (UTC)</th>
              <th scope="col" className="hidden w-32 py-1.5 font-semibold sm:table-cell">Host</th>
              <th scope="col" className="hidden w-44 py-1.5 font-semibold xl:table-cell">Source</th>
              <th scope="col" className="py-1.5 pr-3 font-semibold">Record</th>
            </tr>
          </thead>
          <tbody>
            {page?.events.map((event) => (
              <Row key={event.id} event={event} marked={alert?.records.includes(event.id)} open={open === event.id} toggle={() => setOpen(open === event.id ? '' : event.id)}
                addTerm={addTerm} actions={actions} explain={prefs.socAi ? explain : undefined} />
            ))}
          </tbody>
        </table>
        {page?.total === 0 && <p className="p-4 font-serif text-muted italic">No record matches these filters.</p>}
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-line px-3 py-2 text-sm text-muted">
        <span aria-live="polite" className="tabular-nums">
          {page ? page.total === 0 ? '0 records' : `${filter.offset + 1}–${filter.offset + page.events.length} of ${page.total.toLocaleString()} records` : 'Loading…'}
        </span>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" disabled={filter.offset === 0} onClick={() => setFilter((f) => ({ ...f, offset: Math.max(0, f.offset - pageSize) }))}>Earlier</Button>
          <Button size="sm" variant="secondary" disabled={!page || filter.offset + pageSize >= page.total} onClick={() => setFilter((f) => ({ ...f, offset: f.offset + pageSize }))}>Later</Button>
        </div>
      </div>
    </div>
  )
}

function Row({ event, marked, open, toggle, addTerm, actions, explain }: {
  event: LogEvent; marked?: boolean; open: boolean; toggle: () => void; addTerm: (name: string, value: string) => void
  actions?: (event: LogEvent) => ReactNode
  explain?: { attemptId: string; caseId?: string }
}) {
  const Icon = open ? ChevronDown : ChevronRight
  return (
    <Fragment>
      <tr className={cn('border-b border-line align-top', marked && 'bg-sunk')}>
        <td className={cn('border-l-3 py-1 pr-3 pl-2 font-mono text-xs leading-5 whitespace-nowrap text-muted', marked ? 'border-l-warn' : 'border-l-transparent')}>{stamp(event.time)}{marked && <span className="sr-only">, part of the alert</span>}</td>
        <td className="hidden truncate py-1 pr-2 sm:table-cell">{event.host}</td>
        <td className="hidden truncate py-1 pr-2 text-muted xl:table-cell">{event.source}{event.eventId > 0 && ` · ${event.eventId}`}</td>
        <td className="py-1 pr-3">
          <button type="button" aria-expanded={open} onClick={toggle} className="flex w-full cursor-pointer items-start gap-1 text-left hover:text-accent">
            <Icon size={14} aria-hidden className="mt-0.5 shrink-0" />
            <span className={open ? 'break-words' : 'truncate'}>{event.summary}</span>
          </button>
        </td>
      </tr>
      {open && (
        <tr className="appear border-b border-line bg-sunk">
          <td colSpan={4} className="px-3 py-2">
            <p className="text-muted">{event.source}{event.eventId > 0 && ` · event ${event.eventId}`} · {event.host} · record <span className="font-mono text-xs">{event.id}</span>
              <CopyButton what="record" text={[`${stamp(event.time)} UTC ${event.host} ${event.source} ${event.id}`, event.summary, ...event.fields.map((f) => `${f.name}=${f.value}`)].join('\n')} />
            </p>
            <dl className="mt-1 grid grid-cols-[minmax(7rem,12rem)_minmax(0,1fr)] gap-x-3 font-mono text-xs leading-5">
              {event.fields.map((f) => (
                <Fragment key={f.name}>
                  <dt className="truncate text-muted">{f.name}</dt>
                  <dd className="break-all">
                    {f.value ? <button type="button" className="cursor-pointer text-left hover:underline" title="Search for this value" onClick={() => addTerm(f.name, f.value)}>{f.value}</button> : '–'}
                  </dd>
                </Fragment>
              ))}
            </dl>
            {actions?.(event)}
            {explain && <AskModel quiet url="/api/logs/explain" body={() => ({ ...explain, record: event.id })} label="Explain this record" />}
          </td>
        </tr>
      )}
    </Fragment>
  )
}
