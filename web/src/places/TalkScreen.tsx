/** Talking to somebody, the same in every place. 1 to 9 picks an answer and Escape leaves. */
import { useEffect, useRef, type ReactNode } from 'react'
import { roomKeys } from './feel'
import { spoke } from './people'
import './talk.css'

export function TalkScreen({ name, note, text, hint, leave, children }: {
  name: string; note?: string; text: string; hint?: string; leave?: () => void; children: ReactNode
}) {
  const replies = useRef<HTMLDivElement>(null)
  // Whoever is being looked at mouths the line.
  useEffect(() => { spoke(text) }, [text])
  useEffect(() => roomKeys((e: KeyboardEvent) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
    if (/^[1-9]$/.test(e.key)) replies.current?.querySelectorAll<HTMLButtonElement>(':scope > button')[Number(e.key) - 1]?.click()
    else if (e.key === 'Escape' && leave) { e.stopImmediatePropagation(); leave() }
  }, true))
  return (
    <section aria-label={`Talking with ${name}`} className="talk night-hud appear" data-lenis-prevent>
      <div className="flex flex-col gap-1 self-center">
        <p className="text-sm"><b className="font-serif text-lg text-accent">{name}</b> {note && <span className="text-muted">{note}</span>}</p>
        <p role="status" className="font-serif text-2xl leading-snug">{text}</p>
        {hint && <p className="text-sm text-muted">{hint}</p>}
      </div>
      <div className="flex flex-col justify-center gap-2">
        <div ref={replies} className="talk-replies">{children}</div>
        {leave && <button type="button" onClick={leave} className="cursor-pointer self-start text-sm text-muted hover:text-accent"><kbd>Esc</kbd> Leave it there</button>}
      </div>
    </section>
  )
}
