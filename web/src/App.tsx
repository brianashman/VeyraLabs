import { motion } from 'motion/react'
import { useEffect } from 'react'
import { NavLink, Route, Routes, useLocation } from 'react-router'
import ActivityCenter from './components/ActivityCenter'
import BackToTop from './components/BackToTop'
import LabLock from './components/LabLock'
import { cn } from './components/ui'
import AdvancedSettingsPage from './pages/AdvancedSettingsPage'
import AppearancePage from './pages/AppearancePage'
import AttemptPage from './pages/AttemptPage'
import CreatePage from './pages/CreatePage'
import DashboardPage from './pages/DashboardPage'
import HistoryPage from './pages/HistoryPage'
import ProblemsPage from './pages/ProblemsPage'
import SettingsPage from './pages/SettingsPage'
import SkillsPage from './pages/SkillsPage'
import { jumpToTop, useSmoothScrolling } from './lib/scroll'

// Only sections that work are listed. Questions, Projects and Learning arrive with their milestones.
const sections = [
  { to: '/', label: 'Today' },
  { to: '/problems', label: 'Problems' },
  { to: '/create', label: 'Create' },
  { to: '/skills', label: 'Skills' },
  { to: '/history', label: 'History' },
  { to: '/settings', label: 'Settings' },
]

export default function App() {
  const location = useLocation()
  useSmoothScrolling()
  // Create keeps one page while moving between its sessions, so the list beside them does not blink.
  const page = location.pathname.startsWith('/create') ? '/create' : location.pathname
  useEffect(() => {
    jumpToTop()
    const section = sections.find((s) => s.to !== '/' && page.startsWith(s.to))?.label
    document.title = section ? `${section} · VeyraLabs` : 'VeyraLabs'
  }, [page])
  return (
    <div className="flex min-h-screen flex-col [--masthead:3.5rem]">
      <a href="#main" className="sr-only z-50 bg-accent px-3 py-2 font-semibold text-on-accent focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to content</a>
      <header className="flex min-h-(--masthead) flex-wrap items-stretch gap-x-8 border-b border-line bg-surface px-5 sm:px-8">
        <NavLink to="/" className="flex h-(--masthead) items-center gap-2.5" aria-label="VeyraLabs, today">
          <img src="/favicon.svg" alt="" className="h-6 w-6" />
          <span className="font-serif text-lg font-bold">VeyraLabs</span>
        </NavLink>
        <nav aria-label="Main" className="order-last flex h-11 w-full min-w-0 items-stretch sm:order-none sm:w-auto gap-3.5 overflow-x-auto text-[0.9rem] sm:h-(--masthead) sm:gap-6 sm:text-base">
          {sections.map(({ to, label }) => (
            <NavLink key={to} to={to} end={to === '/'}
              className={({ isActive }) => cn('relative flex items-center font-semibold whitespace-nowrap', isActive ? 'text-ink' : 'text-muted hover:text-ink')}>
              {({ isActive }) => (
                <>
                  {label}
                  {isActive && <motion.span layoutId="nav" className="absolute inset-x-0 bottom-0 h-[3px] bg-accent" transition={{ duration: 0.2 }} />}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <ActivityCenter />
      </header>
      <div className="min-w-0 flex-1" key={page}>
        <Routes location={location}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/problems" element={<ProblemsPage />} />
          <Route path="/create" element={<CreatePage />} />
          <Route path="/create/:id" element={<CreatePage />} />
          <Route path="/attempts/:id" element={<AttemptPage />} />
          <Route path="/skills" element={<SkillsPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/settings/appearance" element={<AppearancePage />} />
          <Route path="/settings/advanced" element={<AdvancedSettingsPage />} />
          <Route path="*" element={<DashboardPage />} />
        </Routes>
      </div>
      <BackToTop />
      <LabLock />
    </div>
  )
}
