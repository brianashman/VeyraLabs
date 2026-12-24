import { useEffect, useRef, useState } from 'react'
import { createFlatOffice, lookOf, spots, type Fit, type FlatOffice, type FlatServer } from './draw'

export type FlatThing = { id: string; name: string; tip: string }

/**
 * The drawn office with a real button over everything that can be clicked, so keyboards and screen readers reach the
 * same things. It takes what it shows as props and fills its parent.
 */
export default function FlatView({ servers, describe, things, still, onRack, onThing }: {
  servers: FlatServer[]
  /** A server in words, such as "web-01 is not answering". */
  describe: (name: string) => string
  things: FlatThing[]
  still: boolean
  onRack: (name: string) => void
  /** Things with no screen of their own are handled here too, and may be ignored. */
  onThing: (id: string) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  // A phone starts at the racks, which are what needs someone; the desk is a swipe away.
  useEffect(() => { scroller.current!.scrollLeft = scroller.current!.scrollWidth }, [])
  const office = useRef<FlatOffice>(undefined)
  const [fit, setFit] = useState<Fit>()
  // A new office each visit; `?seed=` in the address gives the same one again, as for the 3D one.
  const [look] = useState(() => {
    const given = Number(new URLSearchParams(window.location.search).get('seed'))
    return lookOf(Number.isInteger(given) && given > 0 ? given : 1 + Math.floor(Math.random() * 999999))
  })
  const latest = useRef({ servers, still })
  latest.current = { servers, still }

  useEffect(() => {
    office.current = createFlatOffice(host.current!, { ...latest.current, look, onFit: setFit })
    return () => office.current?.dispose()
  }, [look])

  const states = servers.map((s) => `${s.name}:${s.state}`).join()
  useEffect(() => office.current?.update(latest.current.servers), [states])
  useEffect(() => office.current?.still(still), [still])

  return (
    // A phone scrolls across the drawing instead of shrinking it past reading. Wider windows show all of it, racks
    // included, beside an open screen.
    <div ref={scroller} className="absolute inset-0 overflow-x-auto overflow-y-hidden" data-lenis-prevent>
      <div className="relative h-full w-full max-md:min-w-[56rem]">
        <div ref={host} className="absolute inset-0" />
        {fit && spots(servers, look).map((spot) => {
          const server = servers.find((s) => s.name === spot.id)
          const thing = things.find((t) => t.id === spot.id)
          if (!server && !thing) return null
          const label = server ? `${describe(server.name)}. ${server.state === 'quiet' ? '' : 'Open its terminal'}` : `${thing!.name}. ${thing!.tip}`
          return (
            <button key={spot.id} type="button" aria-label={label} disabled={server?.state === 'quiet'}
              onClick={() => { if (server) onRack(spot.id); else { office.current?.poke(spot.id); onThing(spot.id) } }}
              className="group absolute cursor-pointer border border-transparent hover:border-accent focus-visible:border-accent disabled:cursor-default disabled:border-transparent"
              style={{ left: fit.x + spot.x * fit.scale, top: fit.y + spot.y * fit.scale, width: spot.width * fit.scale, height: spot.height * fit.scale }}>
              <span aria-hidden className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 border border-line bg-surface/95 px-2.5 py-1 text-sm whitespace-nowrap group-hover:block group-focus-visible:block group-disabled:!hidden">
                <span className="block font-semibold">{server ? describe(server.name) : thing!.name}</span>
                <span className="block text-muted">{server ? 'Open its terminal' : thing!.tip}</span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
