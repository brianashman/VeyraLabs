/**
 * Somebody on the line, in the phone's Call tab: what they say and what to answer. 1 to 9 picks an answer. People
 * standing in front of you are talked to in TalkScreen instead; the two take the same things, so either can be used.
 */
import { useEffect, useRef } from 'react'
import { roomKeys } from './feel'
import { spoke } from './people'
import type { TalkScreen } from './TalkScreen'

export function PhoneCall({ name, note = 'on the phone', text, hint, leave, children }: Parameters<typeof TalkScreen>[0]) {
  const replies = useRef<HTMLDivElement>(null)
  useEffect(() => { spoke(text) }, [text])
  useEffect(() => roomKeys((e: KeyboardEvent) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || !/^[1-9]$/.test(e.key)) return
    // Another tab of the phone is showing, or it is put away: nobody can see what they would pick.
    if (replies.current?.closest('[inert]')) return
    replies.current?.querySelectorAll<HTMLButtonElement>(':scope > button')[Number(e.key) - 1]?.click()
  }, true))
  return (
    <section aria-label={`Talking with ${name}`} className="flex flex-col gap-2">
      <p><b className="text-accent">{name}</b> <span className="hud-small text-muted">{note}</span></p>
      <p role="status" className="leading-relaxed">{text}</p>
      {hint && <p className="hud-small text-muted">{hint}</p>}
      <div ref={replies} className="flex flex-col gap-2 [&>button]:h-auto [&>button]:justify-start [&>button]:py-2 [&>button]:text-left [&>button]:whitespace-normal">{children}</div>
      {leave && <button type="button" onClick={leave} className="link cursor-pointer self-start text-sm">Hang up</button>}
    </section>
  )
}
