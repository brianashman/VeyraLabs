import { ChevronDown } from 'lucide-react'
import { useId, useRef, type CSSProperties, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { offered, type NavSection } from '../lib/menus'
import { usePrefs } from '../lib/prefs'
import { cn } from './ui'

/** A button that opens a small panel under itself. A native popover, so Escape and a click elsewhere close it. */
export function Menu({ name, label, className, children }:
  { name: string; label?: ReactNode; className: string; children: (close: () => void) => ReactNode }) {
  const id = useId()
  const panel = useRef<HTMLDivElement>(null)
  const anchor = `--menu-${name.replaceAll(' ', '-').toLowerCase()}`
  return (
    <>
      <button type="button" popoverTarget={id} aria-label={label ? undefined : `${name} menu`} style={{ anchorName: anchor } as CSSProperties}
        className={cn('nav-menu-button cursor-pointer', className)}>
        {label}
        <ChevronDown size={14} aria-hidden />
      </button>
      <div ref={panel} id={id} popover="auto" className="nav-menu" style={{ positionAnchor: anchor } as CSSProperties}>
        {children(() => panel.current?.hidePopover())}
      </div>
    </>
  )
}

export const menuRow = 'block w-full border-l-[3px] py-1.5 pr-4 pl-3 text-left'

/** The list of related places beside a tab. */
export default function NavMenu({ section }: { section: NavSection }) {
  const here = useLocation()
  const { system } = usePrefs().prefs
  return (
    <Menu name={section.label} className="mr-1.5 flex w-5 shrink-0 justify-center self-center py-1 text-muted hover:text-ink sm:mr-2.5">
      {(close) => (
        <ul className="py-1" aria-label={section.label}>
          {section.items.filter((item) => offered(item.to, system)).map((item) => {
            const current = here.pathname + here.search + here.hash === item.to
            return (
              <li key={item.to}>
                <Link to={item.to} aria-current={current ? 'page' : undefined} onClick={close}
                  className={cn(menuRow, 'hover:bg-sunk', current ? 'border-accent bg-sunk' : 'border-transparent')}>
                  <span className="block font-semibold text-ink">{item.label}</span>
                  <span className="block text-sm text-muted">{item.note}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </Menu>
  )
}
