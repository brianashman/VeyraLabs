// A throwaway page for pictures of the look. The window contents stand in for the apps another thread makes.
import '@fontsource-variable/source-sans-3'
import '@fontsource-variable/jetbrains-mono'
import '../src/index.css'
import { createRoot } from 'react-dom/client'
import Shell, { type App } from '../src/screens/os/Shell'
import { Icon } from '../src/screens/os/kit'
import { linuxDesktopLook } from '../src/screens/os/linux/look'

const rows: [string, string, string][] = [['backups', 'root', 'drwxr-x---'], ['reports', 'jmorgan', 'drwxrwxr-x'], ['www', 'www-data', 'drwxr-xr-x'], ['deploy.sh', 'deploy', '-rwxr-x---'], ['inventory.conf', 'root', '-rw-r-----'], ['notes.txt', 'jmorgan', '-rw-rw-r--']]
const files = (
  <div className="os-files">
    <div className="os-toolbar">
      <button type="button" className="os-tool" aria-label="Back"><Icon name="back" /></button>
      <button type="button" className="os-tool" aria-label="Forward"><Icon name="forward" /></button>
      <button type="button" className="os-tool" aria-label="Up"><Icon name="up" /></button>
      <div className="os-path"><button type="button">/</button><button type="button">srv</button></div>
    </div>
    <div className="os-split">
      <ul className="os-places">{['Home', 'srv', 'etc', 'var/log'].map((p) => <li key={p}><button type="button" aria-current={p === 'srv'}><Icon name="folder" />{p}</button></li>)}</ul>
      <div className="os-rows"><table><thead><tr><th>Name</th><th>Owner</th><th>Permissions</th></tr></thead><tbody>
        {rows.map(([name, owner, mode]) => <tr key={name} aria-selected={name === 'reports'}><td><button type="button"><span className={mode[0] === 'd' ? 'os-kind-folder' : 'os-kind-file'}><Icon name={mode[0] === 'd' ? 'folder' : 'file'} /></span>{name}</button></td><td>{owner}</td><td>{mode}</td></tr>)}
      </tbody></table></div>
    </div>
    <p className="os-status">6 items</p>
  </div>
)
const terminal = (
  <div className="term" style={{ flex: 1, margin: 0 }}>
    <div className="term-main"><div className="term-log">{`jmorgan@inventory:~$ systemctl status inventory
● inventory.service - Stock list
     Loaded: loaded (/etc/systemd/system/inventory.service; enabled)
     Active: failed (Result: exit-code) since 20:14:02

jmorgan@inventory:~$ journalctl -u inventory -n 2
Dec 24 20:14:02 inventory[812]: cannot listen on :8080
Dec 24 20:14:02 systemd[1]: Failed with result 'exit-code'.

jmorgan@inventory:~$ `}</div></div>
  </div>
)
const app = (id: string, title: string, icon: App['icon'], body: App['body'], more?: Partial<App>): App => ({ id, title, icon, body, ...more })
const asked = new URLSearchParams(location.search)
const fault = asked.get('fault')
// ?windows shows the other look with two windows from the start, to see that the shared parts still suit it.
const other = asked.has('windows')
createRoot(document.getElementById('root')!).render(
  <div style={{ position: 'fixed', inset: 0 }}>
    <Shell desk="preview" name="inventory" note="Simulated computer" close={() => {}} first={other ? ['files', 'shell'] : 'files'} network={{ open: 'settings', fault: fault ?? undefined }} {...(other ? {} : linuxDesktopLook)} extra={<button type="button" aria-label="Lab partner" title="Lab partner"><Icon name="info" /></button>} apps={[
      app('files', 'Files', 'files', files, { size: [660, 440] }),
      app('shell', 'Terminal', 'shell', terminal, { dark: true, wide: true, size: [640, 420] }),
      app('monitor', 'System monitor', 'monitor', null),
      app('services', 'Services', 'services', null),
      app('log', 'Logs', 'log', null),
      app('settings', 'Settings', 'settings', null),
    ]} />
  </div>,
)
