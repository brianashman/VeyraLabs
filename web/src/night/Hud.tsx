import { useEffect, useImperativeHandle, useRef, useState, type Ref, type ReactNode } from 'react'
import { useAimed, type Aim } from '../places/aim'
import { cn } from '../components/ui'
import type { Room, Through } from './floor'
import HudMap, { type MapHandle } from './HudMap'
import HudPhone, { type Sounds } from './HudPhone'
import HudTicket from './HudTicket'
import { POWER } from './power'
import type { Server } from './useServer'
import './hud.css'

export type HudHandle = MapHandle

/**
 * What lies over the 3D office: the current ticket, the map, and what the middle of the view would do. `focus` is a
 * server just looked at or opened, which becomes the current ticket.
 */
/** What the middle of the view, or the mouse, is on. */
export type Over = { id: string; x: number; y: number; label?: { name: string; tip: string } }

export default function Hud({ ref, servers, focus, wing, doors, walking, locked, covered, map, settings, phone, setPhone, still, sounds, aimAt, allWell, onTicket }: {
  ref: Ref<HudHandle>; servers: Server[]; focus: string | undefined; wing: Room[]; doors: Through[]; walking: boolean; locked: boolean
  covered: boolean; map: boolean; settings: ReactNode; phone: boolean; setPhone: (up: boolean) => void; still: boolean; sounds: Sounds; aimAt: Aim<Over>; allWell: string; onTicket: (server: string) => void
}) {
  const over = useAimed(aimAt)
  const server = servers.find((s) => s.name === over?.id)
  const aim = server ? { name: server.name, tip: 'Open its terminal' } : over?.label
  const looked = server?.name ?? focus
  const [picked, setPicked] = useState('')
  useEffect(() => { if (looked) setPicked(looked) }, [looked])
  const current = servers.find((s) => s.name === picked) ?? servers.find((s) => !s.healthy) ?? servers[0]
  useEffect(() => onTicket(current.name), [current.name, onTicket])
  // The corner map and the phone's are both told where you are.
  const corner = useRef<MapHandle>(null), held = useRef<MapHandle>(null)
  useImperativeHandle(ref, () => ({ where: (...at) => { corner.current?.where(...at); held.current?.where(...at) } }), [])

  // One press turns a server back on. Turning a working one off takes a second press, with no hurry about it.
  const [pressed, setPressed] = useState({ name: '', note: '' })
  const latest = useRef({ servers, pressed })
  latest.current = { servers, pressed }
  useEffect(() => {
    const press = (e: Event) => {
      const { servers, pressed } = latest.current
      const server = servers.find((s) => s.name === (e as CustomEvent<string>).detail)
      if (!server) return
      const say = (note: string, name = '') => setPressed({ name, note })
      if (server.off) void server.power(true).then((failed) => say(failed || `${server.name} is starting again.`))
      else if (!server.healthy) say(`${server.name} is already in trouble. Leave it running.`)
      else if (pressed.name !== server.name) say(`${server.name} is working. Press again to switch it off.`, server.name)
      else void server.power(false).then((failed) => say(failed))
    }
    window.addEventListener(POWER, press)
    return () => window.removeEventListener(POWER, press)
  }, [])
  // Looking at something else puts the question away.
  const facing = aim?.name
  useEffect(() => { if (facing && facing !== `${latest.current.pressed.name} power button`) setPressed({ name: '', note: '' }) }, [facing])
  return (
    <>
      <HudTicket servers={servers} current={current} onOpen={() => setPhone(true)} covered={covered} allWell={allWell} />
      {walking && !covered && (
        <HudPhone up={phone} setUp={setPhone} still={still} servers={servers} current={current} onPick={setPicked} sounds={sounds} settings={settings}
          map={<HudMap ref={held} servers={servers} target={current.name} wing={wing} doors={doors} low={false} hidden={false} />} />
      )}
      <p role="status" className={pressed.note && !covered ? 'night-hud hud-veil pointer-events-none absolute top-[calc(50%+8rem)] left-1/2 -translate-x-1/2 whitespace-nowrap' : 'sr-only'}>{pressed.note}</p>
      <HudMap ref={corner} servers={servers} target={current.name} wing={wing} doors={doors} low={locked} hidden={!map || covered || !walking || phone} />
      {walking && !covered && (
        <>
          <span aria-hidden className={cn('pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-black/60 bg-white/85', aim ? 'h-2.5 w-2.5' : 'h-1.5 w-1.5')} />
          {aim && !phone && (
            <p className="night-hud hud-veil pointer-events-none absolute top-[calc(50%+5.5rem)] left-1/2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap">
              <kbd>E</kbd> <span className="font-semibold">{aim.tip}</span> <span className="text-muted">{aim.name}</span>
            </p>
          )}
        </>
      )}
    </>
  )
}
