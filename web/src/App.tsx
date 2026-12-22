import { BarChart3, History, LayoutDashboard, Settings, Wrench } from 'lucide-react'
import { motion } from 'motion/react'
import { NavLink, Route, Routes, useLocation } from 'react-router'
import { cn } from './components/ui'
import AttemptPage from './pages/AttemptPage'
import DashboardPage from './pages/DashboardPage'
import HistoryPage from './pages/HistoryPage'
import ProblemsPage from './pages/ProblemsPage'
import SettingsPage from './pages/SettingsPage'
import SkillsPage from './pages/SkillsPage'

// Only sections that work are listed. Questions, Projects and Learning arrive with their milestones.
const sections = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/problems', label: 'Problems', icon: Wrench },
  { to: '/skills', label: 'Skills', icon: BarChart3 },
  { to: '/history', label: 'History', icon: History },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export default function App() {
  const location = useLocation()
  // The workspace needs the width for the terminal, so the menu shrinks to icons there.
  const compact = location.pathname.startsWith('/attempts/')
  return (
    <div className="flex min-h-screen">
      <nav aria-label="Main" className={cn('sticky top-0 flex h-screen w-16 shrink-0 flex-col gap-1 border-r border-line bg-surface/70 p-2 backdrop-blur', !compact && 'md:w-56 md:p-4')}>
        <div className="mb-6 flex items-center gap-3 px-1 pt-1">
          <img src="/favicon.svg" alt="" className="h-9 w-9" />
          <span className={cn('hidden text-lg font-extrabold tracking-tight', !compact && 'md:block')}>VeyraLabs</span>
        </div>
        {sections.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} title={label}
            className={({ isActive }) => cn('relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors', isActive ? 'text-ink' : 'text-muted hover:text-ink')}>
            {({ isActive }) => (
              <>
                {isActive && <motion.span layoutId="nav" className="absolute inset-0 rounded-xl bg-accent/15" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                <Icon size={18} className={cn('relative shrink-0', isActive && 'text-accent')} />
                <span className="relative"><span className={cn('sr-only', !compact && 'md:not-sr-only')}>{label}</span></span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="min-w-0 flex-1" key={location.pathname}>
        <Routes location={location}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/problems" element={<ProblemsPage />} />
          <Route path="/attempts/:id" element={<AttemptPage />} />
          <Route path="/skills" element={<SkillsPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<DashboardPage />} />
        </Routes>
      </div>
    </div>
  )
}
