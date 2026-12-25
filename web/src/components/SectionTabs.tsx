import { Link, useLocation } from 'react-router'
import { tabs } from '../lib/menus'
import { cn } from './ui'

/** The pages that share a main tab, shown at the top of each of them. */
export default function SectionTabs({ set }: { set: keyof typeof tabs }) {
  const { pathname, search } = useLocation()
  const view = new URLSearchParams(search).get('view')
  const here = pathname.startsWith('/create') ? '/create' : view ? `${pathname}?view=${view}` : pathname
  return (
    <nav aria-label={set} className="tabs mb-7 flex h-9 gap-3 overflow-x-auto border-b border-line text-sm whitespace-nowrap sm:gap-6 sm:text-base">
      {tabs[set].map(([label, to]) => (
        <Link key={to} to={to} aria-current={to === here ? 'page' : undefined}
          className={cn('flex items-center font-semibold', to === here ? 'text-ink' : 'text-muted hover:text-ink')}>
          {label}
        </Link>
      ))}
    </nav>
  )
}
