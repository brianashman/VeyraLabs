import { Check, TriangleAlert } from 'lucide-react'
import type { Server } from './useServer'

const capital = (text: string) => text[0].toUpperCase() + text.slice(1)

/** The current ticket in one line at the top left. The rest of it is on the phone. */
export default function HudTicket({ servers, current, onOpen, covered, allWell }: {
  servers: Server[]; current: Server; onOpen: () => void; covered: boolean; allWell: string
}) {
  if (covered) return null
  const { name, attempt, healthy, real } = current
  const well = servers.every((s) => s.healthy)
  return (
    // A click here leaves the keys with the view, so walking carries on.
    <section aria-label="Current ticket" onMouseDown={(e) => e.preventDefault()} className="night-hud absolute top-5 left-6 flex max-w-[min(40rem,calc(100%-3rem))]">
      <button type="button" onClick={onOpen} className="hud-veil flex max-w-full cursor-pointer items-center gap-2 text-left whitespace-nowrap">
        {well ? <><Check size={15} strokeWidth={3} aria-hidden className="text-good" /> <span className="truncate">{allWell}</span></> : (
          <>
            {healthy
              ? <Check size={15} strokeWidth={3} aria-hidden className="shrink-0 text-good" />
              : <TriangleAlert size={15} aria-hidden className="shrink-0 text-warn" />}
            <span className="font-mono font-semibold">{name}</span>
            <span className="truncate font-semibold">{healthy ? 'Fixed: write it up' : attempt?.title ?? capital(real.trouble)}</span>
          </>
        )}
      </button>
    </section>
  )
}
