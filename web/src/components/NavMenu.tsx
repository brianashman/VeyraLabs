import { ChevronDown } from 'lucide-react'
import { useId, useRef, type CSSProperties, type ReactNode } from 'react'
import { cn } from './ui'

/** A button that opens a small panel under itself. A native popover, so Escape and a click elsewhere close it. */
export function Menu({ name, label, className, children, arrow = true }:
  { name: string; label?: ReactNode; className: string; arrow?: boolean; children: (close: () => void) => ReactNode }) {
  const id = useId()
  const panel = useRef<HTMLDivElement>(null)
  const anchor = `--menu-${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`
  return (
    <>
      <button type="button" popoverTarget={id} aria-label={label && arrow ? undefined : `${name} menu`} style={{ anchorName: anchor } as CSSProperties}
        className={cn('nav-menu-button cursor-pointer', className)}>
        {label}
        {arrow && <ChevronDown size={14} aria-hidden />}
      </button>
      <div ref={panel} id={id} popover="auto" className="nav-menu" style={{ positionAnchor: anchor } as CSSProperties}>
        {children(() => panel.current?.hidePopover())}
      </div>
    </>
  )
}

export const menuRow = 'block w-full border-l-[3px] py-1.5 pr-4 pl-3 text-left'
