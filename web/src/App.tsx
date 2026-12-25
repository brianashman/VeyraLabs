import { copy } from './lib/copy'
import { Fragment, lazy, Suspense, useEffect } from 'react'
import { tellDone } from './places/progress'
import { Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router'
import ActivityCenter from './components/ActivityCenter'
import BackToTop from './components/BackToTop'
import CommandPalette from './components/CommandPalette'
import LabLock from './components/LabLock'
import ModelPicker from './components/ModelPicker'
import PageFailure from './components/PageFailure'
import RestartNotice from './components/RestartNotice'
import SlowNotice from './components/SlowNotice'
import GraphicsNotice from './components/GraphicsNotice'
import NeedsCard, { OfficeNeedsCard } from './components/NeedsCard'
import SystemSwitch from './components/SystemSwitch'
import UpdateNotice from './components/UpdateNotice'
import VmSwitch from './components/VmSwitch'
import LabPartner from './components/partner/LabPartner'
import { cn, Loading } from './components/ui'
import DashboardPage from './pages/DashboardPage'
import HistoryPage from './pages/HistoryPage'
import ProblemsPage from './pages/ProblemsPage'
import SkillsPage from './pages/SkillsPage'
import { sections, shownSections, within } from './lib/menus'
import { usePrefs } from './lib/prefs'
import { preloadAll, preloaded } from './lib/preload'
import { myPages } from './mine/pages'
import { jumpToTop, useLinkedSection, useSmoothScrolling } from './lib/scroll'

// The larger pages are fetched after the everyday ones, so those start sooner.
const startPages = { today: '/', learn: '/learn', problems: '/problems', projects: '/projects', soc: '/soc', progress: '/skills', night: '/night' }

const AdvancedSettingsPage = preloaded(() => import('./pages/AdvancedSettingsPage'))
const AllSettingsPage = preloaded(() => import('./pages/AllSettingsPage'))
const AppearancePage = preloaded(() => import('./pages/AppearancePage'))
const AskPage = preloaded(() => import('./pages/AskPage'))
const AttemptPage = preloaded(() => import('./pages/AttemptPage'))
const CreatePage = preloaded(() => import('./pages/CreatePage'))
const LearnPage = preloaded(() => import('./pages/LearnPage'))
const LessonPage = preloaded(() => import('./pages/LessonPage'))
const RoomsPage = preloaded(() => import('./pages/RoomsPage'))
const ProjectsPage = preloaded(() => import('./pages/ProjectsPage'))
const SettingsPage = preloaded(() => import('./pages/SettingsPage'))
const StoragePage = preloaded(() => import('./pages/StoragePage'))
const SandboxPage = preloaded(() => import('./pages/SandboxPage'))
const SocPage = preloaded(() => import('./pages/SocPage'))
// Not fetched ahead: its 3D library is only worth downloading for someone who goes there.
const NightPage = lazy(() => import('./pages/NightPage'))
const BuildingPage = lazy(() => import('./pages/BuildingPage'))
const CasePage = lazy(() => import('./pages/CasePage'))
const PlacesPage = lazy(() => import('./pages/PlacesPage'))
const WarehousePage = lazy(() => import('./pages/WarehousePage'))
const SecOpsPage = lazy(() => import('./pages/SecOpsPage'))
const DataCenterPage = lazy(() => import('./pages/DataCenterPage'))

export default function App() {
  const location = useLocation()
  useSmoothScrolling()
  useEffect(preloadAll, [])
  useEffect(tellDone, [])
  // The chosen start page, when the app is opened at its front. Today stays where its tab leads.
  const navigate = useNavigate()
  const { prefs } = usePrefs()
  const { startPage } = prefs
  useEffect(() => {
    if (window.location.pathname === '/' && !window.location.search && startPage !== 'today' && (startPage !== 'night' || prefs.tabPlaces)) navigate(startPages[startPage] ?? '/', { replace: true })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // Create keeps one page while moving between its sessions, so the list beside them does not blink.
  // A walked place fills the window, so the app's notices wait until it is left.
  const inRoom = /^\/(secops|case|datacenter|basement)\b/.test(location.pathname)
  const page = location.pathname.startsWith('/create') ? '/create' : location.pathname
  useEffect(() => {
    jumpToTop()
    const section = sections.find((s) => s.to !== '/' && within(s, page))?.label
    document.title = [section, copy, 'Veyra Labs'].filter(Boolean).join(' · ')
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
        <nav aria-label="Main" className="tabs order-last flex w-full min-w-0 flex-wrap items-stretch lg:order-none lg:w-auto lg:flex-nowrap lg:overflow-x-auto text-[0.9rem] lg:h-(--masthead) xl:text-base">
          {shownSections(prefs).map((section) => {
            const here = within(section, location.pathname)
            return (
              <Fragment key={section.label}>
                {section.label === 'Settings' && <span aria-hidden className="mr-3 h-5 w-px shrink-0 self-center bg-line sm:mr-5" />}
                <Link to={section.to} aria-current={here ? 'page' : undefined}
                  className={cn('mr-3 flex h-10 shrink-0 items-center font-semibold lg:h-auto whitespace-nowrap sm:mr-5', here ? 'text-ink' : 'text-muted hover:text-ink')}>
                  {section.label}
                </Link>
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
      {!inRoom && <RestartNotice />}
      {!inRoom && <UpdateNotice />}
      <SlowNotice />
      <GraphicsNotice />
      <div className="partner-room min-w-0 flex-1" key={page}>
        <PageFailure>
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
          <Route path="/night" element={<OfficeNeedsCard><NightPage /></OfficeNeedsCard>} />
          <Route path="/building" element={<BuildingPage />} />
          <Route path="/case/:id" element={<NeedsCard><CasePage /></NeedsCard>} />
          <Route path="/case/warehouse" element={<NeedsCard><WarehousePage /></NeedsCard>} />
          <Route path="/places" element={<PlacesPage />} />
          <Route path="/secops" element={<NeedsCard><SecOpsPage /></NeedsCard>} />
          <Route path="/datacenter" element={<NeedsCard><DataCenterPage key="hall" place="hall" /></NeedsCard>} />
          <Route path="/basement" element={<NeedsCard><DataCenterPage key="basement" place="basement" /></NeedsCard>} />
          <Route path="/soc" element={<SocPage />} />
          <Route path="/create/:id" element={<CreatePage />} />
          <Route path="/attempts/:id" element={<AttemptPage />} />
          <Route path="/sandbox/:id" element={<SandboxPage />} />
          <Route path="/skills" element={<SkillsPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/settings/all" element={<AllSettingsPage />} />
          <Route path="/settings/appearance" element={<AppearancePage />} />
          <Route path="/settings/advanced" element={<AdvancedSettingsPage />} />
          <Route path="/settings/storage" element={<StoragePage />} />
          {myPages.map(({ path, Page }) => <Route key={path} path={path} element={<Page />} />)}
          <Route path="*" element={<DashboardPage />} />
        </Routes>
        </Suspense>
        </PageFailure>
      </div>
      <BackToTop />
      <LabPartner />
      <LabLock />
    </div>
  )
}
