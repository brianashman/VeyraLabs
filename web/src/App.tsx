import { Fragment, lazy, Suspense, useEffect } from 'react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router'
import ActivityCenter from './components/ActivityCenter'
import BackToTop from './components/BackToTop'
import CommandPalette from './components/CommandPalette'
import LabLock from './components/LabLock'
import ModelPicker from './components/ModelPicker'
import NavMenu from './components/NavMenu'
import RestartNotice from './components/RestartNotice'
import SystemSwitch from './components/SystemSwitch'
import UpdateNotice from './components/UpdateNotice'
import VmSwitch from './components/VmSwitch'
import LabPartner from './components/partner/LabPartner'
import { cn, Loading } from './components/ui'
import DashboardPage from './pages/DashboardPage'
import HistoryPage from './pages/HistoryPage'
import ProblemsPage from './pages/ProblemsPage'
import SkillsPage from './pages/SkillsPage'
import { sections, within } from './lib/menus'
import { myPages } from './mine/pages'
import { jumpToTop, useLinkedSection, useSmoothScrolling } from './lib/scroll'

// The larger pages load when first opened, so the everyday ones start sooner.
const AdvancedSettingsPage = lazy(() => import('./pages/AdvancedSettingsPage'))
const AppearancePage = lazy(() => import('./pages/AppearancePage'))
const AskPage = lazy(() => import('./pages/AskPage'))
const AttemptPage = lazy(() => import('./pages/AttemptPage'))
const CreatePage = lazy(() => import('./pages/CreatePage'))
const LearnPage = lazy(() => import('./pages/LearnPage'))
const LessonPage = lazy(() => import('./pages/LessonPage'))
const RoomsPage = lazy(() => import('./pages/RoomsPage'))
const ProjectsPage = lazy(() => import('./pages/ProjectsPage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const StoragePage = lazy(() => import('./pages/StoragePage'))
const SandboxPage = lazy(() => import('./pages/SandboxPage'))
const SocPage = lazy(() => import('./pages/SocPage'))

export default function App() {
  const location = useLocation()
  useSmoothScrolling()
  // Create keeps one page while moving between its sessions, so the list beside them does not blink.
  const page = location.pathname.startsWith('/create') ? '/create' : location.pathname
  useEffect(() => {
    jumpToTop()
    const section = sections.find((s) => s.to !== '/' && within(s, page))?.label
    document.title = section ? `${section} · Veyra Labs` : 'Veyra Labs'
  }, [page])
  useLinkedSection()
  return (
    <div className="flex min-h-screen flex-col [--masthead:3.5rem]">
      <a href="#main" className="sr-only z-50 bg-accent px-3 py-2 font-semibold text-on-accent focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to content</a>
      <header id="masthead" className="flex min-h-(--masthead) flex-wrap items-stretch gap-x-3 xl:gap-x-6 border-b border-line bg-surface px-5 sm:px-8">
        <NavLink to="/" className="flex h-(--masthead) items-center gap-2.5" aria-label="Veyra Labs, today">
          <img src="/mark.svg" alt="" className="mark-light h-6 w-6" />
          <img src="/mark-dark.svg" alt="" className="mark-dark h-6 w-6" />
          <span className="hidden font-serif text-lg font-bold sm:inline">Veyra Labs</span>
        </NavLink>
        <SystemSwitch />
        <nav aria-label="Main" className="tabs order-last flex h-11 w-full min-w-0 items-stretch lg:order-none lg:w-auto overflow-x-auto text-[0.9rem] lg:h-(--masthead) xl:text-base">
          {sections.map((section) => {
            const here = within(section, location.pathname)
            return (
              <Fragment key={section.label}>
                {section.label === 'Settings' && <span aria-hidden className="mr-3 h-5 w-px shrink-0 self-center bg-line sm:mr-5" />}
                <Link to={section.to} aria-current={here ? 'page' : undefined}
                  className={cn('flex items-center font-semibold whitespace-nowrap', here ? 'text-ink' : 'text-muted hover:text-ink')}>
                  {section.label}
                </Link>
                <NavMenu section={section} />
              </Fragment>
            )
          })}
        </nav>
        <div className="ml-auto flex items-stretch gap-5">
          <CommandPalette />
          <ModelPicker header />
          <VmSwitch />
          <ActivityCenter />
        </div>
      </header>
      <RestartNotice />
      <UpdateNotice />
      <div className="partner-room min-w-0 flex-1" key={page}>
        <Suspense fallback={<Loading />}>
        <Routes location={location}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/learn" element={<LearnPage />} />
          <Route path="/learn/:id" element={<LessonPage />} />
          <Route path="/rooms/:id?" element={<RoomsPage />} />
          <Route path="/problems" element={<ProblemsPage />} />
          <Route path="/ask" element={<AskPage />} />
          <Route path="/projects" element={<ProjectsPage />} />
          <Route path="/create" element={<CreatePage />} />
          <Route path="/soc" element={<SocPage />} />
          <Route path="/create/:id" element={<CreatePage />} />
          <Route path="/attempts/:id" element={<AttemptPage />} />
          <Route path="/sandbox/:id" element={<SandboxPage />} />
          <Route path="/skills" element={<SkillsPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/settings/appearance" element={<AppearancePage />} />
          <Route path="/settings/advanced" element={<AdvancedSettingsPage />} />
          <Route path="/settings/storage" element={<StoragePage />} />
          {myPages.map(({ path, Page }) => <Route key={path} path={path} element={<Page />} />)}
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
