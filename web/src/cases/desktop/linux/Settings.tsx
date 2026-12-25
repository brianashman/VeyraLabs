/** Settings: the network, the accounts, and what this machine is. */
import { useEffect, useState } from 'react'
import { request } from '../../../lib/api'
import { deskUrl, size, upTime, type Machine } from './machine'
import { OnMachine, Tabs, useCommands } from './parts'

export function Settings({ attempt, start = 'Network' }: { attempt: string; start?: 'Network' | 'Users' | 'About' }) {
  const [tab, setTab] = useState(start)
  return (
    <OnMachine attempt={attempt}>
      {(machine) => (
        <>
          <Tabs tabs={['Network', 'Users', 'About'] as const} at={tab} go={setTab} />
          {tab === 'Network' ? <Network attempt={attempt} machine={machine} /> : tab === 'Users' ? <Users attempt={attempt} machine={machine} /> : <About machine={machine} />}
        </>
      )}
    </OnMachine>
  )
}

/** A file as it is now, read again when the machine changes. */
function useFile(attempt: string, path: string, machine: Machine) {
  const [text, setText] = useState('')
  useEffect(() => {
    void request<{ text: string | null }>(`${deskUrl(attempt)}/file?path=${path}&admin=false`).then((file) => setText(file.text ?? ''), () => setText(''))
  }, [attempt, path, machine])
  return text
}

function Network({ attempt, machine }: { attempt: string; machine: Machine }) {
  const hosts = useFile(attempt, '/etc/hosts', machine)
  const resolver = useFile(attempt, '/etc/resolv.conf', machine)
  const dns = [...resolver.matchAll(/^nameserver\s+(\S+)/gm)].map((m) => m[1]).join(', ')
  const { network } = machine
  return (
    <div className="lx-scroll">
      <dl className="os-facts">
        <dt>Interface</dt><dd>{network.interface}</dd>
        <dt>Address</dt><dd>{network.address}</dd>
        <dt>Gateway</dt><dd>{network.gateway}</dd>
        {dns && <><dt>Name server</dt><dd>{dns}</dd></>}
      </dl>
      <h3>Listening ports</h3>
      <table className="lx-table">
        <thead><tr><th scope="col">Port</th><th scope="col">Address</th><th scope="col">Program</th></tr></thead>
        <tbody>{network.listening.map((l) => <tr key={`${l.address}:${l.port}`}><td>{l.port}</td><td>{l.address}</td><td>{l.program}</td></tr>)}</tbody>
      </table>
      <h3>Names in /etc/hosts</h3>
      <pre className="lx-text">{hosts.trimEnd() || 'None.'}</pre>
    </div>
  )
}

function Users({ attempt, machine }: { attempt: string; machine: Machine }) {
  const { ask, busy, footer } = useCommands(attempt)
  const [chosen, setChosen] = useState('')
  const one = machine.users.find((u) => u.name === chosen)
  // The learner's own account and root are not locked from here: it would leave no way back in.
  const fixed = !one || one.name === 'root' || one.name === 'student'
  return (
    <>
      <div className="os-rows">
        <table>
          <thead><tr><th scope="col">Account</th><th scope="col">ID</th><th scope="col">Groups</th><th scope="col">Sign in</th></tr></thead>
          <tbody>
            {machine.users.map((u) => (
              <tr key={u.name} aria-selected={u.name === chosen} onClick={() => setChosen(u.name)}>
                <td><button type="button" aria-pressed={u.name === chosen} onClick={() => setChosen(u.name)}>{u.name}</button></td>
                <td>{u.uid}</td>
                <td>{u.groups.join(', ')}</td>
                <td>{u.locked ? 'Locked' : /nologin|false$/.test(u.shell) ? 'No sign-in' : 'Allowed'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="lx-actions">
        <span>{one ? `${one.home} · ${one.shell}` : 'Choose an account.'}</span>
        <button type="button" className="os-btn" disabled={fixed || busy} onClick={() => one && ask({
          title: one.locked ? `Unlock ${one.name}?` : `Lock ${one.name}?`,
          text: one.locked ? 'The password works again.' : 'The password stops working until the account is unlocked.',
          button: one.locked ? 'Unlock' : 'Lock',
          command: `sudo passwd ${one.locked ? '-u' : '-l'} ${one.name}`,
        })}>{one?.locked ? 'Unlock' : 'Lock'}</button>
      </div>
      {footer}
    </>
  )
}

const About = ({ machine }: { machine: Machine }) => (
  <div className="lx-scroll">
    <dl className="os-facts">
      <dt>Name</dt><dd>{machine.name}</dd>
      <dt>System</dt><dd>{machine.system} (simulated)</dd>
      <dt>Kernel</dt><dd>{machine.kernel}</dd>
      <dt>Running for</dt><dd>{upTime(machine.upSeconds)}</dd>
      <dt>Memory</dt><dd>{size(machine.memoryKib)}</dd>
      <dt>Disk</dt><dd>{size(machine.disks[0].kib)}</dd>
    </dl>
  </div>
)
