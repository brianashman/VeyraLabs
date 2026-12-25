/** What is running on the server. Ending a process stops the service it is, as Get-Process and Stop-Process do. */
import { useState } from 'react'
import { setService, type Site } from '../../site/model'
import { processes, serviceNames } from '../clinicSite'

export function TaskManager({ site, change }: { site: Site; change: (next: Site) => void }) {
  const running = processes(site)
  const [chosen, setChosen] = useState<number>()
  const one = running.find((p) => p.id === chosen)
  return (
    <div className="os-tasklist">
      <table aria-label="Processes">
        <thead><tr><th scope="col">Name</th><th scope="col">PID</th><th scope="col">Service</th></tr></thead>
        <tbody>
          {running.map((p) => (
            <tr key={p.id} aria-selected={p.id === chosen} onClick={() => setChosen(p.id)}>
              <td><button type="button" aria-pressed={p.id === chosen} onClick={() => setChosen(p.id)}>{p.name}</button></td><td>{p.id}</td><td>{serviceNames[p.service]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!running.length && <p>No service is running.</p>}
      <p className="os-actions">
        <span role="status">{running.length} service {running.length === 1 ? 'process' : 'processes'}</span>
        <button type="button" className="os-btn" disabled={!one} onClick={() => one && change(setService(site, 'server', one.service, { state: 'stopped' }))}>End task</button>
      </p>
    </div>
  )
}
