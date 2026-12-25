/** The system monitor: what is running, and how much of the processor, memory and disks is taken. */
import { useState } from 'react'
import { size, type Machine, type Process } from './machine'
import { Meter, OnMachine, Tabs, useCommands } from './parts'

const columns = [
  ['Name', (p: Process) => p.name],
  ['PID', (p: Process) => p.pid],
  ['User', (p: Process) => p.user],
  ['CPU %', (p: Process) => p.cpu],
  ['Memory', (p: Process) => p.kib],
] as const

export function Monitor({ attempt }: { attempt: string }) {
  const { ask, busy, footer } = useCommands(attempt)
  const [tab, setTab] = useState<'Processes' | 'Resources'>('Processes')
  const [sort, setSort] = useState(3)
  const [chosen, setChosen] = useState(0)

  const processes = (machine: Machine) => {
    const by = columns[sort][1]
    // Numbers from the largest, names from A.
    const list = [...machine.processes].sort((a, b) => { const x = by(a), y = by(b); return typeof x === 'number' ? (sort === 1 ? x - (y as number) : (y as number) - x) : x.localeCompare(y as string) })
    const one = list.find((p) => p.pid === chosen)
    const end = (force: boolean) => one && ask({
      title: force ? `Force ${one.name} to quit?` : `End ${one.name}?`,
      text: force ? 'It stops at once and cannot save anything.' : 'It is asked to close. A service may start it again.',
      button: force ? 'Force quit' : 'End process',
      command: `sudo kill ${force ? '-9 ' : ''}${one.pid}`,
    })
    return (
      <>
        <div className="os-rows">
          <table>
            <thead>
              <tr>{columns.map(([title], i) => <th key={title} scope="col" aria-sort={i === sort ? (typeof by(list[0]) === 'number' && i !== 1 ? 'descending' : 'ascending') : undefined}><button type="button" onClick={() => setSort(i)}>{title}</button></th>)}</tr>
            </thead>
            <tbody>
              {list.map((p) => (
                <tr key={p.pid} aria-selected={p.pid === chosen} onClick={() => setChosen(p.pid)}>
                  <td><button type="button" aria-pressed={p.pid === chosen} onClick={() => setChosen(p.pid)} title={p.command}>{p.name}</button></td>
                  <td>{p.pid}</td><td>{p.user}</td><td>{p.cpu.toFixed(1)}</td><td>{size(p.kib)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="lx-actions">
          <span>{one ? <>{one.command}{one.unit ? ` · ${one.unit}` : ''}</> : 'Choose a process.'}</span>
          <button type="button" className="os-btn" disabled={!one || busy} onClick={() => end(false)}>End process</button>
          <button type="button" className="os-btn" disabled={!one || busy} onClick={() => end(true)}>Force quit</button>
        </div>
      </>
    )
  }

  const resources = (m: Machine) => (
    <div className="lx-scroll">
      <Meter label="Processor" part={m.cpuPercent / 100} text={`${m.cpuPercent.toFixed(1)} % · load ${m.load}`} />
      <Meter label="Memory" part={m.usedKib / m.memoryKib} text={`${size(m.usedKib)} of ${size(m.memoryKib)} used · ${size(m.availableKib)} available`} />
      <Meter label="Swap" part={0} text={`0 of ${size(m.swapKib)} used`} />
      <h3>Disks</h3>
      {m.disks.map((d) => <Meter key={d.folder} label={d.folder} part={d.usedKib / d.kib} text={`${size(d.usedKib)} of ${size(d.kib)} · ${d.device}`} />)}
    </div>
  )

  return (
    <OnMachine attempt={attempt}>
      {(machine) => (
        <>
          <Tabs tabs={['Processes', 'Resources'] as const} at={tab} go={setTab} />
          {tab === 'Processes' ? processes(machine) : resources(machine)}
          {footer}
        </>
      )}
    </OnMachine>
  )
}
