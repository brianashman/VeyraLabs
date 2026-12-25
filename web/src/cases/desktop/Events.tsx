/** The server's event logs: a filtered list, and the whole of the entry that is chosen. */
import { useState } from 'react'
import type { Site, SiteEvent } from '../../site/model'
import { securityLog, systemLog } from '../powershell'

type Row = { key: string; log: 'Security' | 'System'; id: number; message: string; event: SiteEvent }

const rows = (site: Site): Row[] => site.events.flatMap((event, n) => [
  ...securityLog([event]).map(([id, message], i): Row => ({ key: `${n}s${i}`, log: 'Security', id, message, event })),
  ...systemLog([event]).map(([id, message], i): Row => ({ key: `${n}y${i}`, log: 'System', id, message, event })),
]).reverse()
const when = (time: number) => new Date(time).toISOString().slice(11, 19)

export function Events({ site }: { site: Site }) {
  const [log, setLog] = useState('All')
  const [words, setWords] = useState('')
  const [chosen, setChosen] = useState('')
  const asked = words.trim().toLowerCase()
  const shown = rows(site).filter((r) => (log === 'All' || r.log === log) && `${r.id} ${r.message}`.toLowerCase().includes(asked))
  const one = shown.find((r) => r.key === chosen)
  return (
    <div className="os-events">
      <p className="os-actions">
        <label>Log <select value={log} onChange={(e) => setLog(e.target.value)}>{['All', 'Security', 'System'].map((name) => <option key={name}>{name}</option>)}</select></label>
        <input type="search" aria-label="Find in the events" placeholder="Find an ID or words" data-own-keys value={words} autoComplete="off" onChange={(e) => setWords(e.target.value)} />
        <span role="status">{shown.length} {shown.length === 1 ? 'event' : 'events'}</span>
      </p>
      <div className="os-rows">
        <table aria-label="Events">
          <thead><tr><th scope="col">Time</th><th scope="col">Log</th><th scope="col">ID</th><th scope="col">Message</th></tr></thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.key} aria-selected={r.key === chosen} onClick={() => setChosen(r.key)}>
                <td><button type="button" aria-pressed={r.key === chosen} onClick={() => setChosen(r.key)}>{when(r.event.time)}</button></td><td>{r.log}</td><td>{r.id}</td><td>{r.message}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!shown.length && <p>{asked || log !== 'All' ? 'No event matches.' : 'Nothing has been logged yet.'}</p>}
      </div>
      {one && (
        <section className="os-detail" aria-label="Event details">
          <p>{one.message}</p>
          <dl className="os-facts">
            <dt>Log</dt><dd>{one.log}</dd>
            <dt>Event ID</dt><dd>{one.id}</dd>
            <dt>Computer</dt><dd>{site.devices[one.event.computer]?.name ?? one.event.computer}</dd>
            {one.event.user && <><dt>Account</dt><dd>{one.event.user}</dd></>}
            {one.event.source && <><dt>From</dt><dd>{one.event.source}</dd></>}
          </dl>
        </section>
      )}
    </div>
  )
}
