import { ChevronRight } from 'lucide-react'
import { useId, useRef, useState, type ReactNode } from 'react'
import { cn } from './ui'

/** Whether something was left open, kept in this browser so a page reads the same on the next visit. */
export function useRemembered(id: string, initially: boolean) {
  const key = `veyralabs.open.${id}`
  const [open, setOpen] = useState(() => {
    const saved = localStorage.getItem(key)
    return saved === null ? initially : saved === '1'
  })
  const change = (next: boolean) => {
    if (next === open) return
    localStorage.setItem(key, next ? '1' : '0')
    setOpen(next)
  }
  return [open, change] as const
}

export const Chevron = () => <ChevronRight size={16} aria-hidden className="shrink-0 chevron self-center text-muted transition-transform" />

/** A heading that opens what is under it. `note` says what is inside, so it can be judged without opening. */
export function Fold({ id, title, note, defaultOpen = false, className, titleClassName, children }:
  { id: string; title: ReactNode; note?: ReactNode; defaultOpen?: boolean; className?: string; titleClassName?: string; children: ReactNode }) {
  const [open, setOpen] = useRemembered(id, defaultOpen)
  return (
    <details className={cn('group/fold', className)} open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="flex cursor-pointer list-none items-baseline gap-2 py-1 hover:text-accent [&::-webkit-details-marker]:hidden">
        <Chevron />
        <span className={cn('font-semibold', titleClassName)}>{title}</span>
        {note && <span className="min-w-0 flex-1 truncate text-right text-sm font-normal text-muted">{note}</span>}
      </summary>
      <div className="pt-2">{children}</div>
    </details>
  )
}

/** A small "?" beside a term. It explains on hover, focus or click, and never holds anything needed to carry on. */
export function Hint({ about, children }: { about: string; children: ReactNode }) {
  const id = useId()
  const tip = useRef<HTMLSpanElement>(null)
  const show = (source: HTMLElement) => {
    if (!tip.current?.matches(':popover-open')) (tip.current?.showPopover as ((o: { source: HTMLElement }) => void) | undefined)?.call(tip.current, { source })
  }
  const hide = () => {
    if (tip.current?.matches(':popover-open')) tip.current.hidePopover()
  }
  return (
    <span className="inline-block align-middle normal-case" onMouseLeave={hide}>
      <button type="button" aria-label={`What is ${about}?`} aria-describedby={id}
        onMouseEnter={(e) => show(e.currentTarget)} onFocus={(e) => show(e.currentTarget)} onBlur={hide} onClick={(e) => show(e.currentTarget)}
        className="relative ml-1 inline-grid h-4 w-4 after:absolute after:-inset-1 cursor-pointer place-items-center border border-rule font-sans text-[0.6875rem] leading-none font-bold text-muted hover:border-ink hover:text-ink">
        ?
      </button>
      <span id={id} ref={tip} popover="auto" role="tooltip" className="hint-tip">{children}</span>
    </span>
  )
}
