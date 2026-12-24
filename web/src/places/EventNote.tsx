/** Something that happened in the room, said once and briefly. Only the newest is shown, and it goes by itself. */
import { useEffect, useState } from 'react'

export type Happening = { key: string; where: string; title: string; text: string }

export function EventNote({ event }: { event: Happening }) {
  const [gone, setGone] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setGone(true), 10000)
    return () => clearTimeout(timer)
  }, [])
  return gone ? null : (
    <div role="status" className="night-hud appear pointer-events-none absolute top-16 right-4 max-w-80 border-l-3 border-warn bg-surface/95 px-4 py-3">
      <p className="text-xs text-muted">{event.where}</p>
      <p className="font-serif text-lg font-semibold">{event.title}</p>
      <p className="text-sm">{event.text}</p>
    </div>
  )
}
