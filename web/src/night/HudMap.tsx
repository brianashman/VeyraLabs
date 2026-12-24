import { ArrowUp } from 'lucide-react'
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import { cells, FLOOR, rooms, type Room } from './floor'
import { rackX } from './rackList'
import type { Server } from './useServer'

type Point = readonly [number, number, number]
export type MapHandle = { where: (at: Point, facing: Point, walking: boolean) => void }

/** Where the racks stand, from servers.ts, which is not read here as it would bring the 3D library with it. */
const ROW = -1.15
/** The front passage and the corridor of the east wing, from annex.ts. */
const PASSAGE = FLOOR.front - 1.3, CORRIDOR = FLOOR.east - 1.4

function roomAt(x: number, z: number, wing: Room[]) {
  if (x <= FLOOR.x) {
    const cell = cells.find((c) => x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ)
    return rooms.find((r) => r.id === cell?.id)?.name ?? ''
  }
  if (z > PASSAGE) return 'Passage'
  if (x > CORRIDOR) return 'Corridor'
  let near: Room | undefined
  for (const room of wing) if (!near || Math.abs(room.view.target[2] - z) < Math.abs(near.view.target[2] - z)) near = room
  return near?.name ?? 'East wing'
}

/**
 * The floor from above with where you stand, and the way to the server of the current ticket. It is moved every frame,
 * so it writes to the page itself and React does not draw it again.
 */
export default function HudMap({ ref, servers, target, wing, hidden }: { ref: Ref<MapHandle>; servers: Server[]; target: string; wing: Room[]; hidden: boolean }) {
  const box = useRef<HTMLDivElement>(null), you = useRef<SVGGElement>(null), room = useRef<HTMLSpanElement>(null)
  const arrow = useRef<HTMLSpanElement>(null), far = useRef<HTMLSpanElement>(null)
  const last = useRef<[number, number, number, boolean]>(undefined)
  const latest = useRef({ target, wing })
  latest.current = { target, wing }

  const draw = (x: number, z: number, heading: number, walking: boolean) => {
    if (!box.current) return
    box.current.dataset.walking = String(walking)
    you.current!.setAttribute('transform', `translate(${x} ${z}) rotate(${heading})`)
    room.current!.textContent = roomAt(x, z, latest.current.wing)
    const dx = rackX(latest.current.target) - x, dz = ROW + 1 - z, metres = Math.hypot(dx, dz)
    const here = metres < 1.8
    far.current!.textContent = here ? `${latest.current.target} is here` : `${latest.current.target} · ${Math.round(metres)} m`
    arrow.current!.style.display = here ? 'none' : ''
    arrow.current!.style.transform = `rotate(${(Math.atan2(dx, -dz) * 180) / Math.PI - heading}deg)`
  }

  useImperativeHandle(ref, () => ({
    where(at, facing, walking) {
      const heading = (Math.atan2(facing[0], -facing[2]) * 180) / Math.PI
      const was = last.current
      if (was && Math.abs(was[0] - at[0]) < 0.08 && Math.abs(was[1] - at[2]) < 0.08 && Math.abs(was[2] - heading) < 2 && was[3] === walking) return
      last.current = [at[0], at[2], heading, walking]
      draw(...last.current)
    },
  }), [])
  // Another ticket, with nobody moving.
  useEffect(() => { if (last.current) draw(...last.current) }, [target, wing])

  return (
    <div ref={box} data-walking="true" className={`night-hud pointer-events-none absolute right-4 bottom-20 w-48 border border-line bg-surface/90 p-2 text-sm data-[walking=false]:invisible max-md:hidden ${hidden ? 'invisible' : ''}`}>
      <svg viewBox={`${-FLOOR.x - 0.3} ${FLOOR.back - 0.3} ${FLOOR.x + FLOOR.east + 0.6} ${FLOOR.front - FLOOR.back + 0.6}`} aria-hidden className="block w-full">
        <g fill="none" stroke="var(--line)" strokeWidth="0.18">
          {cells.map((c) => <rect key={c.id} x={c.minX} y={c.minZ} width={c.maxX - c.minX} height={c.maxZ - c.minZ} />)}
          <rect x={FLOOR.x} y={FLOOR.back} width={FLOOR.east - FLOOR.x} height={FLOOR.front - FLOOR.back} />
        </g>
        {servers.map((s) => (
          <rect key={s.name} x={rackX(s.name) - 0.3} y={ROW - 0.6} width="0.6" height="1.2" fill={s.healthy ? 'var(--good)' : 'var(--warn)'} opacity={s.name === target ? 1 : 0.5} />
        ))}
        <circle cx={rackX(target)} cy={ROW} r="1.1" fill="none" stroke="var(--ink)" strokeWidth="0.18" />
        <g ref={you}><path d="M0 -0.9 L0.55 0.6 L0 0.25 L-0.55 0.6 Z" fill="var(--ink)" /></g>
      </svg>
      <p className="mt-1 font-semibold"><span ref={room} /></p>
      <p className="flex items-center gap-1.5 text-muted"><span ref={arrow} className="inline-block"><ArrowUp size={14} aria-hidden /></span><span ref={far} /></p>
    </div>
  )
}
