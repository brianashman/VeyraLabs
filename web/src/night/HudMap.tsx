import { ArrowUp } from 'lucide-react'
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import { cells, FLOOR, rooms, type Room, type Through } from './floor'
import { cn } from '../components/ui'
import { rackX } from './rackList'
import type { Server } from './useServer'

type Point = readonly [number, number, number]
export type MapHandle = { where: (at: Point, facing: Point, walking: boolean) => void }

/** Where the racks stand, from servers.ts, which is not read here as it would bring the 3D library with it. */
const ROW = -1.15
/** The front passage and the corridor of the east wing, from annex.ts. */
const PASSAGE = FLOOR.front - 1.3, CORRIDOR = FLOOR.east - 1.4

/** The main floor's walls, each a line with the doorways left out, as room.ts and annex.ts build them. */
const { x: X, back: B, front: F, wing: W, partition: P, east: E } = FLOOR
const walls: [number, number, number, number][] = [
  [-X, B, E, B], [E, B, E, F], [E, F, -X, F], [-X, F, -X, B],
  // Between the office and the server room, with the sliding door.
  [P, B, P, 0.6], [P, 2.4, P, W],
  // Between the working floor and the front rooms.
  [-X, W, -2.75, W], [-1.25, W, 2.35, W], [3.85, W, X, W],
  [P, W, P, F],
  // The old outer wall, with the door to the east wing.
  [X, B, X, PASSAGE + 0.1], [X, F - 0.15, X, F],
]

/** The glass between the wing's rooms, which the scene lists as lines seen through; it differs from visit to visit. */
const dividers = (doors: Through[]) => doors.filter((d) => d.a.startsWith('wing-') && d.b.startsWith('wing-')).map((d) => d.from[1])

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
export default function HudMap({ ref, servers, target, wing, doors, low, hidden }: {
  ref: Ref<MapHandle>; servers: Server[]; target: string; wing: Room[]; doors: Through[]; low: boolean; hidden: boolean
}) {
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
    <div ref={box} data-walking="true" className={cn('night-hud hud-veil pointer-events-none absolute right-6 w-52 data-[walking=false]:invisible max-md:hidden', low ? 'bottom-5' : 'bottom-24', hidden && 'invisible')}>
      <svg viewBox={`${-X - 0.3} ${B - 0.3} ${X + E + 0.6} ${F - B + 0.6}`} aria-hidden className="block w-full">
        <rect x={-X} y={B} width={X + E} height={F - B} fill="rgb(255 255 255 / 0.07)" />
        <g stroke="var(--muted)" strokeWidth="0.2" strokeLinecap="square">
          {walls.map(([x1, y1, x2, y2]) => <line key={`${x1} ${y1} ${x2} ${y2}`} pathLength={1} x1={x1} y1={y1} x2={x2} y2={y2} />)}
          {dividers(doors).map((z) => (
            <g key={z}>
              <line x1={X} y1={z} x2={E - 2.3} y2={z} />
              <line x1={CORRIDOR} y1={z - 0.25} x2={CORRIDOR} y2={z + 0.25} />
            </g>
          ))}
        </g>
        {servers.map((s) => (
          <rect key={s.name} x={rackX(s.name) - 0.3} y={ROW - 0.6} width="0.6" height="1.2" fill={s.healthy ? 'var(--good)' : 'var(--warn)'} opacity={s.name === target ? 1 : 0.5} />
        ))}
        <circle cx={rackX(target)} cy={ROW} r="1.1" fill="none" stroke="var(--ink)" strokeWidth="0.18" />
        <g ref={you}><path d="M0 -0.9 L0.55 0.6 L0 0.25 L-0.55 0.6 Z" fill="var(--accent)" stroke="#000" strokeWidth="0.08" /></g>
      </svg>
      <p className="mt-1 font-semibold"><span ref={room} /></p>
      <p className="hud-small flex items-center gap-1.5 text-muted"><span ref={arrow} className="inline-block"><ArrowUp size={14} aria-hidden /></span><span ref={far} /></p>
    </div>
  )
}
