import { Fragment, lazy, Suspense, useEffect } from 'react'
import { NavLink, Route, Routes, useLocation } from 'react-router'
import ActivityCenter from './components/ActivityCenter'
import BackToTop from './components/BackToTop'
import LabLock from './components/LabLock'
import ModelPicker from './components/ModelPicker'
import NavMenu from './components/NavMenu'
import RestartNotice from './components/RestartNotice'
import VmSwitch from './components/VmSwitch'
import LabPartner from './components/partner/LabPartner'
import { cn, Loading } from './components/ui'
import DashboardPage from './pages/DashboardPage'
import HistoryPage from './pages/HistoryPage'
import ProblemsPage from './pages/ProblemsPage'
import SkillsPage from './pages/SkillsPage'
import { jumpToTop, useLinkedSection, useSmoothScrolling } from './lib/scroll'

// The larger pages load when first opened, so the everyday ones start sooner.
const AdvancedSettingsPage = lazy(() => import('./pages/AdvancedSettingsPage'))
const AppearancePage = lazy(() => import('./pages/AppearancePage'))
const AttemptPage = lazy(() => import('./pages/AttemptPage'))
const CreatePage = lazy(() => import('./pages/CreatePage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const SandboxPage = lazy(() => import('./pages/SandboxPage'))

// Only sections that work are listed. Questions, Projects and Learning arrive with their milestones.
const sections = [
  { to: '/', label: 'Today' },
  { to: '/problems', label: 'Problems' },
  { to: '/create', label: 'Create' },
  { to: '/skills', label: 'Skills' },
  { to: '/history', label: 'History' },
  { to: '/settings', label: 'Settings' },
] as const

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
  useLinkedSection()
  return (
    <div className="flex min-h-screen flex-col [--masthead:3.5rem]">
      <a href="#main" className="sr-only z-50 bg-accent px-3 py-2 font-semibold text-on-accent focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to content</a>
      <header id="masthead" className="flex min-h-(--masthead) flex-wrap items-stretch gap-x-8 border-b border-line bg-surface px-5 sm:px-8">
        <NavLink to="/" className="flex h-(--masthead) items-center gap-2.5" aria-label="VeyraLabs, today">
          <img src="/favicon.svg" alt="" className="h-6 w-6" />
          <span className="font-serif text-lg font-bold">VeyraLabs</span>
        </NavLink>
        <nav aria-label="Main" className="tabs order-last flex h-11 w-full min-w-0 items-stretch sm:order-none sm:w-auto overflow-x-auto text-[0.9rem] sm:h-(--masthead) sm:text-base">
          {sections.map(({ to, label }) => (
            <Fragment key={to}>
              <NavLink to={to} end={to === '/'}
                className={({ isActive }) => cn('flex items-center font-semibold whitespace-nowrap', isActive ? 'text-ink' : 'text-muted hover:text-ink')}>
                {label}
              </NavLink>
              <NavMenu section={label} />
            </Fragment>
          ))}
        </nav>
        <div className="ml-auto flex items-stretch gap-5">
          <ModelPicker header />
          <VmSwitch />
          <ActivityCenter />
        </div>
      </header>
      <RestartNotice />
      <div className="partner-room min-w-0 flex-1" key={page}>
        <Suspense fallback={<Loading />}>
        <Routes location={location}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/problems" element={<ProblemsPage />} />
          <Route path="/create" element={<CreatePage />} />
          <Route path="/create/:id" element={<CreatePage />} />
          <Route path="/attempts/:id" element={<AttemptPage />} />
          <Route path="/sandbox/:id" element={<SandboxPage />} />
          <Route path="/skills" element={<SkillsPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/settings/appearance" element={<AppearancePage />} />
          <Route path="/settings/advanced" element={<AdvancedSettingsPage />} />
          <Route path="*" element={<DashboardPage />} />
        </Routes>
        </Suspense>
      </div>
      <BackToTop />
      <LabPartner />
      <LabLock />
    </div>
  )
}
