import type { KeyboardEvent } from 'react'

/** For the onKeyDown of an open dialog: Tab goes round inside it and never to what lies behind. */
export function keepTab(e: KeyboardEvent<HTMLElement>) {
  if (e.key !== 'Tab') return
  const box = e.currentTarget
  const all = [...box.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex]')]
    .filter((el) => !el.matches(':disabled, [tabindex="-1"]') && el.checkVisibility())
  const first = all[0], last = all.at(-1)
  if (!first || !last) return
  const at = document.activeElement
  if (at !== box && at !== (e.shiftKey ? first : last)) return
  e.preventDefault()
  ;(e.shiftKey ? last : first).focus()
}
