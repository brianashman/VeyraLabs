import { Link, useLocation } from 'react-router'
import { cn } from './ui'

const sets = {
  Problems: [['Tickets', '/problems'], ['Questions', '/problems?view=questions'], ['Create', '/create']],
  Progress: [['Skills', '/skills'], ['History', '/history']],
}

/** The pages that share a main tab, shown at the top of each of them. */
export default function SectionTabs({ set }: { set: keyof typeof sets }) {
  const { pathname, search } = useLocation()
  const asking = new URLSearchParams(search).get('view') === 'questions'
  const here = pathname.startsWith('/create') ? '/create' : pathname === '/problems' && asking ? '/problems?view=questions' : pathname
  return (
    <nav aria-label={set} className="tabs mb-7 flex h-9 gap-6 border-b border-line">
      {sets[set].map(([label, to]) => (
        <Link key={to} to={to} aria-current={to === here ? 'page' : undefined}
          className={cn('flex items-center font-semibold', to === here ? 'text-ink' : 'text-muted hover:text-ink')}>
          {label}
        </Link>
      ))}
    </nav>
  )
}
