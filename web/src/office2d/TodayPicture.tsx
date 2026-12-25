import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import type { Attempt } from '../lib/api'
import { usePrefs } from '../lib/prefs'
import { realMachines, suits } from '../night/rackList'
import { createFlatOffice, lookOf, spots, type Fit, type FlatOffice, type FlatServer } from './draw'

/** A quiet, interactive picture of the office. Open problems light their matching racks. */
export default function TodayPicture({ attempts }: { attempts: Attempt[] }) {
  const { prefs } = usePrefs()
  const reduced = prefs.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches
  const open = attempts.filter((attempt) => attempt.status === 'active' || attempt.status === 'paused')
  const racks = realMachines.map((machine) => {
    const attempt = open.find((candidate) => suits(machine, candidate.exerciseId))
    return { machine, attempt }
  })
  const servers: FlatServer[] = racks.map(({ machine, attempt }) => ({ name: machine.name, state: attempt ? 'trouble' : 'well' }))
  const rackStates = servers.map((server) => server.state).join(',')
  const [fit, setFit] = useState<Fit>()
  const host = useRef<HTMLDivElement>(null)
  const office = useRef<FlatOffice>(undefined)
  const latest = useRef({ servers, still: reduced })
  useEffect(() => { latest.current = { servers, still: reduced } }, [rackStates, reduced])
  const [look] = useState(() => ({ ...lookOf(1907), weather: 'rain' as const }))

  useEffect(() => {
    office.current = createFlatOffice(host.current!, { ...latest.current, look, onFit: setFit })
    return () => office.current?.dispose()
  }, [look])
  useEffect(() => office.current?.update(servers), [rackStates])
  useEffect(() => office.current?.still(reduced), [reduced])

  return (
    <section aria-label="Office picture" className="relative aspect-[16/9] overflow-hidden border border-line bg-[#0a0f19]">
      <Link to="/places" aria-label="Go to places and jobs" aria-describedby="today-office-description" className="absolute inset-0 z-0 focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-accent">
        <span ref={host} aria-hidden="true" className="absolute inset-0" />
      </Link>
      <p id="today-office-description" className="sr-only">A drawn office at night: rain falls over a lit city outside, a clock shows the current time, and a cat rests by the server racks. The five racks show whether their matching problems are open. Select an open rack to resume its problem, or select elsewhere to visit places and jobs.</p>
      <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 z-10 border-l-3 border-accent bg-surface/90 px-4 py-2 font-serif text-lg font-semibold max-sm:px-2 max-sm:py-0.5 max-sm:text-sm">Wren House Operations Room</span>
      {fit && racks.map(({ machine, attempt }) => {
        if (!attempt) return null
        const spot = spots(servers).find((candidate) => candidate.id === machine.name)!
        return (
          <Link key={machine.name} to={`/attempts/${attempt.id}`} aria-label={`Resume ${attempt.title} at ${machine.name}`}
            className="group absolute z-20 cursor-pointer border border-transparent hover:border-accent focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-accent"
            style={{ left: fit.x + spot.x * fit.scale, top: fit.y + spot.y * fit.scale, width: spot.width * fit.scale, height: spot.height * fit.scale }}>
            <span className="sr-only">Open problem: {attempt.title}</span>
          </Link>
        )
      })}
    </section>
  )
}
