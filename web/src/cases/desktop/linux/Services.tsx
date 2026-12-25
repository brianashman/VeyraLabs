/** Services and timers: the state of each, the buttons systemctl has for it, and what `systemctl status` says. */
import { useEffect, useState } from 'react'
import { look, type Machine, type Unit } from './machine'
import { OnMachine, useCommands } from './parts'

/** A unit's state in one word, so it is never told by colour alone. */
const stateOf = (u: Unit) => u.active === 'active' ? (u.sub === 'waiting' ? 'Waiting' : 'Running') : u.active === 'failed' ? 'Failed' : 'Stopped'

/** Read again after a button here, and whenever the journal or a file changes: the same state can have new reasons. */
function Status({ attempt, unit, machine, after }: { attempt: string; unit: Unit; machine: Machine; after: unknown }) {
  const [text, setText] = useState('')
  useEffect(() => {
    let gone = false
    void look(attempt, `systemctl status ${unit.name}`).then((ran) => { if (!gone) setText((ran.output + ran.error).trimEnd()) })
    return () => { gone = true }
  }, [attempt, unit.name, unit.active, unit.sub, unit.enabled, machine.journal.length, machine.journal.at(-1), machine.fileStamp, after])
  return <pre className="lx-text" tabIndex={0} aria-label={`Status of ${unit.name}`}>{text}</pre>
}

export function Services({ attempt }: { attempt: string }) {
  const { act, busy, footer, last } = useCommands(attempt)
  const [chosen, setChosen] = useState('')

  const list = (machine: Machine) => {
    const one = machine.units.find((u) => u.name === chosen)
    const button = (label: string, verb: string, off?: boolean) =>
      <button type="button" className="os-btn" disabled={!one || busy || off} onClick={() => one && void act(`sudo systemctl ${verb} ${one.name}`)}>{label}</button>
    return (
      <>
        <div className="os-rows">
          <table>
            <thead><tr><th scope="col">Service</th><th scope="col">State</th><th scope="col">At startup</th><th scope="col">Description</th></tr></thead>
            <tbody>
              {machine.units.map((u) => (
                <tr key={u.name} aria-selected={u.name === chosen} onClick={() => setChosen(u.name)}>
                  <td><button type="button" aria-pressed={u.name === chosen} onClick={() => setChosen(u.name)}>{u.name}</button></td>
                  <td><span className={`lx-state lx-${stateOf(u).toLowerCase()}`}>{stateOf(u)}</span></td>
                  <td>{u.enabled === 'enabled' ? 'Starts' : u.enabled === 'static' ? 'When needed' : 'Off'}</td>
                  <td>{u.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="lx-actions">
          <span>{one ? one.name : 'Choose a service.'}</span>
          {button('Start', 'start', one?.active === 'active')}
          {button('Stop', 'stop', one?.active === 'inactive')}
          {button('Restart', 'restart')}
          {one?.enabled === 'enabled' ? button('Don’t start at startup', 'disable') : button('Start at startup', 'enable', one?.enabled === 'static')}
          <button type="button" className="os-btn" disabled={busy} title="Read changed unit files again" onClick={() => void act('sudo systemctl daemon-reload')}>Reload files</button>
        </div>
        {one && <Status attempt={attempt} unit={one} machine={machine} after={last} />}
      </>
    )
  }

  return <OnMachine attempt={attempt}>{(machine) => <>{list(machine)}{footer}</>}</OnMachine>
}
