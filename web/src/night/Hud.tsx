import { useEffect, useState, type Ref } from 'react'
import { cn } from '../components/ui'
import type { Room, Through } from './floor'
import HudMap, { type MapHandle } from './HudMap'
import HudTicket from './HudTicket'
import type { Server } from './useServer'
import './hud.css'

export type HudHandle = MapHandle

/**
 * What lies over the 3D office: the current ticket, the map, and what the middle of the view would do. `focus` is a
 * server just looked at or opened, which becomes the current ticket.
 */
export default function Hud({ ref, servers, focus, wing, doors, walking, locked, covered, map, open, setOpen, aim, allWell, onTicket }: {
  ref: Ref<HudHandle>; servers: Server[]; focus: string | undefined; wing: Room[]; doors: Through[]; walking: boolean; locked: boolean
  covered: boolean; map: boolean; open: boolean; setOpen: (open: boolean) => void; aim: { name: string; tip: string } | undefined; allWell: string; onTicket: (server: string) => void
}) {
  const [picked, setPicked] = useState('')
  useEffect(() => { if (focus) setPicked(focus) }, [focus])
  const current = servers.find((s) => s.name === picked) ?? servers.find((s) => !s.healthy) ?? servers[0]
  useEffect(() => onTicket(current.name), [current.name, onTicket])
  return (
    <>
      <HudTicket servers={servers} current={current} onPick={setPicked} open={open} setOpen={setOpen} covered={covered} allWell={allWell} />
      <HudMap ref={ref} servers={servers} target={current.name} wing={wing} doors={doors} low={locked} hidden={!map || covered || !walking} />
      {walking && !covered && (
        <>
          <span aria-hidden className={cn('pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-black/60 bg-white/85', aim ? 'h-2.5 w-2.5' : 'h-1.5 w-1.5')} />
          {aim && !open && (
            <p className="night-hud hud-veil pointer-events-none absolute top-[calc(50%+5.5rem)] left-1/2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap">
              <kbd>E</kbd> <span className="font-semibold">{aim.tip}</span> <span className="text-muted">{aim.name}</span>
            </p>
          )}
        </>
      )}
    </>
  )
}
