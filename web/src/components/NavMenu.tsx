import { ChevronDown } from 'lucide-react'
import { useId, useRef, type CSSProperties } from 'react'
import { Link, useLocation } from 'react-router'
import { menus } from '../lib/menus'
import { cn } from './ui'

/** The list of related places beside a tab. A native popover, so Escape and a click elsewhere close it. */
export default function NavMenu({ section }: { section: keyof typeof menus }) {
  const id = useId()
  const panel = useRef<HTMLDivElement>(null)
  const here = useLocation()
  const anchor = `--menu-${section.toLowerCase()}`
  return (
    <>
      <button type="button" popoverTarget={id} aria-label={`${section} menu`} style={{ anchorName: anchor } as CSSProperties}
        className="nav-menu-button mr-1.5 grid w-5 shrink-0 cursor-pointer place-items-center self-center py-1 text-muted hover:text-ink sm:mr-2.5">
        <ChevronDown size={14} aria-hidden />
      </button>
      <div ref={panel} id={id} popover="auto" className="nav-menu" style={{ positionAnchor: anchor } as CSSProperties}>
        <ul className="py-1" aria-label={section}>
          {menus[section].map((item) => {
            const current = here.pathname + here.search + here.hash === item.to
            return (
              <li key={item.to}>
                <Link to={item.to} aria-current={current ? 'page' : undefined} onClick={() => panel.current?.hidePopover()}
                  className={cn('block border-l-[3px] py-1.5 pr-4 pl-3 hover:bg-sunk', current ? 'border-accent bg-sunk' : 'border-transparent')}>
                  <span className="block font-semibold text-ink">{item.label}</span>
                  <span className="block text-sm text-muted">{item.note}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
    </>
  )
}
