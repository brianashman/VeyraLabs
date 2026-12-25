/**
 * A web browser on the server, for the pages on the clinic's own network: the intranet, the router and the server's
 * status. Every page is drawn from the site as it is at that moment, so it agrees with the room and the other windows.
 */
import { useState, type ReactNode } from 'react'
import { addressFault, addressOf, type Site } from '../../site/model'
import { Icon, type IconName } from '../../screens/os/kit'
import { lookUp, serviceNames, stockFault } from '../clinicSite'

export const HOME = 'intranet'
/** The pages there are, by what is typed to reach them. */
export const PAGES: [string, string][] = [[HOME, 'Clinic intranet'], ['192.168.10.1', 'Router'], ['server', 'File server status']]

/** What was typed, down to the name of the page. */
const hostOf = (typed: string) => {
  const host = typed.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '')
  return host === 'localhost' ? 'server' : host === 'router' ? '192.168.10.1' : host || HOME
}

export function Browser({ site, at, go }: { site: Site; at: string; go: (page: string) => void }) {
  const [trail, setTrail] = useState<{ back: string[]; on: string[] }>({ back: [], on: [] })
  const [typed, setTyped] = useState<string>()
  const show = (page: string) => {
    setTyped(undefined)
    if (page === at) return
    setTrail({ back: [...trail.back, at], on: [] })
    go(page)
  }
  const back = () => { const to = trail.back.at(-1); if (to) { setTrail({ back: trail.back.slice(0, -1), on: [at, ...trail.on] }); go(to) } }
  const forward = () => { const [to, ...rest] = trail.on; if (to) { setTrail({ back: [...trail.back, at], on: rest }); go(to) } }
  const tool = (icon: IconName, label: string, run: () => void, off?: boolean) => (
    <button type="button" className="os-tool" aria-label={label} title={label} disabled={off} onClick={run}><Icon name={icon} /></button>
  )
  const link = (page: string, words: ReactNode) => <button type="button" className="os-link" onClick={() => show(page)}>{words}</button>
  const down = addressFault(site, 'server')
  const services = Object.entries(site.devices.server.services ?? {})
  const stock = stockFault(site)
  // A name has to be looked up before a page can be fetched; the server's own pages need no network.
  const found = lookUp(site, at)

  const page = 'error' in found ? (
    <>
      <h3>This site can’t be reached</h3>
      <p>{found.error}</p>
      <p>{link('server', 'File server status')}</p>
    </>
  ) : at === HOME ? (
    <>
      <h3>Clinic intranet</h3>
      <p>Stock list: <b className={stock ? 'os-bad' : 'os-good'}>{stock ? 'not answering' : 'working'}</b></p>
      <h4>Shared folders</h4>
      <ul>{Object.values(site.shares).map((s) => <li key={s.name}>\\server\{s.name}</li>)}</ul>
      <h4>Printers</h4>
      <ul>{Object.values(site.printers).map((p) => <li key={p.name}>{p.name}</li>)}</ul>
      <h4>Staff accounts</h4>
      <ul>{Object.values(site.accounts).map((a) => <li key={a.name}>{a.name}</li>)}</ul>
      <p>{link('server', 'File server status')} · {link('192.168.10.1', 'Router')}</p>
    </>
  ) : at === 'server' ? (
    <>
      <h3>File server status</h3>
      <p>Address {addressOf(site, 'server')}</p>
      <table>
        <thead><tr><th scope="col">Service</th><th scope="col">State</th></tr></thead>
        <tbody>{services.map(([id, s]) => <tr key={id}><td>{serviceNames[id] ?? id}</td><td className={s.state === 'running' ? 'os-good' : 'os-bad'}>{s.state === 'running' ? 'Running' : 'Stopped'}</td></tr>)}</tbody>
      </table>
      <p>{link(HOME, 'Back to the intranet')}</p>
    </>
  ) : found.address === '192.168.10.1' && !down ? (
    <>
      <h3>Router</h3>
      <p>Devices the router knows on the clinic’s network.</p>
      <table>
        <thead><tr><th scope="col">Name</th><th scope="col">Address</th><th scope="col">Hardware address</th><th scope="col">Link</th></tr></thead>
        <tbody>{Object.values(site.devices).map((d) => {
          const fault = addressFault(site, d.id)
          return <tr key={d.id}><td>{d.name}</td><td>{addressOf(site, d.id)}</td><td>{d.mac}</td><td className={fault ? 'os-bad' : 'os-good'}>{fault ? 'Not reachable' : 'Connected'}</td></tr>
        })}</tbody>
      </table>
    </>
  ) : (
    <>
      <h3>This site can’t be reached</h3>
      <p>{at === '192.168.10.1' ? `The server is off the network: ${down}.` : `${at} answers, but it has no web page.`}</p>
      <p>{link(HOME, 'Go to the intranet')}</p>
    </>
  )

  return (
    <div className="os-browser">
      <div className="os-toolbar">
        {tool('back', 'Back', back, !trail.back.length)}
        {tool('forward', 'Forward', forward, !trail.on.length)}
        {tool('home', 'Home', () => show(HOME))}
        <input className="os-path" aria-label="Address" data-own-keys spellCheck={false} autoComplete="off" list="os-pages"
          value={typed ?? `http://${at}/`} onFocus={(e) => e.target.select()} onChange={(e) => setTyped(e.target.value)} onBlur={() => setTyped(undefined)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && typed !== undefined) show(hostOf(typed))
            if (e.key === 'Escape') { e.stopPropagation(); setTyped(undefined); e.currentTarget.blur() }
          }} />
        <datalist id="os-pages">{PAGES.map(([host, title]) => <option key={host} value={`http://${host}/`}>{title}</option>)}</datalist>
      </div>
      <div className="os-page">{page}</div>
    </div>
  )
}
