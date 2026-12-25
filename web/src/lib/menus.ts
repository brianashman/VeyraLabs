import { myPages } from '../mine/pages'
import type { Prefs } from './prefs'

/** The tabs inside a page, as [text, link]. A page shows them with <SectionTabs set="..." />. */
export const tabs = {
  Problems: [['Tickets', '/problems'], ['Ask for a lab', '/ask'], ['Questions', '/problems?view=questions'], ['Networking', '/problems?view=networking'], ['Create', '/create']],
  Progress: [['Skills', '/skills'], ['History', '/history']],
  Learn: [['Lessons', '/learn'], ['Rooms', '/rooms']],
  SOC: [['Alert queue', '/soc'], ['Investigations', '/soc?view=investigations'], ['Rule tuning', '/soc?view=tuning'], ['Shift settings', '/soc?view=settings']],
}

/** Whether a link has content for this system. The networking drills are about Linux tools. */
export const offered = (to: string, system: string) => system === 'linux' || to !== '/problems?view=networking'

/** The handmade place that suits a system, where one has been built. */
export const placeOf = (system: string) => ({ linux: '/datacenter', rocky: '/basement', windows: '/case/win-share-cannot-save' } as Record<string, string | undefined>)[system]

/**
 * The main tabs and what belongs with each, so related things are reached from one place. `paths` are the pages a tab
 * stays lit on; a `#` part of a link names a section on the page. Settings belongs to the app, the rest to the system.
 */
export const sections = [
  {
    tab: 'today', label: 'Today', to: '/', paths: ['/'],
    items: [
      { to: '/', label: 'Today', note: 'What to work on next' },
      { to: '/history', label: 'Recent attempts', note: 'Pick up or review past work' },
      { to: '/skills', label: 'Your skills', note: 'Where you stand' },
    ],
  },
  {
    tab: 'places', label: 'Places', to: '/places', paths: ['/night', '/building', '/places', '/case', '/secops', '/datacenter', '/basement'],
    items: [{ to: '/places', label: 'Places and jobs', note: 'Choose a place, then a job' }, { to: '/places#office', label: 'Wren House Operations Room', note: 'The night shift on Ubuntu servers' }, { to: '/places#clinic', label: 'The clinic', note: 'Windows Server' }, { to: '/places#warehouse', label: 'The warehouse', note: 'Networking' }, { to: '/places#security', label: 'The security room', note: 'Logs, firewall and accounts' }, { to: '/places#hall', label: 'Tidewater Colocation', note: 'Ubuntu servers' }, { to: '/places#basement', label: 'Wren House Lower Ground', note: 'Rocky Linux' }, { to: '/building', label: 'The building', note: 'Everything at once, floor by floor' }],
  },
  {
    tab: 'learn', label: 'Learn', to: '/learn', paths: ['/learn', '/rooms'],
    items: [
      { to: '/learn', label: 'Lessons', note: 'Read, try, check, then fix one' },
      { to: '/rooms', label: 'Rooms', note: 'One topic, worked through' },
    ],
  },
  {
    tab: 'problems', label: 'Problems', to: '/problems', paths: ['/problems', '/ask', '/create'],
    items: [
      { to: '/problems', label: 'Tickets', note: 'Fix a broken server' },
      { to: '/ask', label: 'Ask for a lab', note: 'Say what you want to practice' },
      { to: '/problems?view=questions', label: 'Questions', note: 'Short checks on what you practiced' },
      { to: '/problems?view=networking', label: 'Networking', note: 'Drills on Linux tools and IPv4' },
      { to: '/create', label: 'Create a problem', note: 'Draft one with your AI model' },
    ],
  },
  {
    tab: 'projects', label: 'Projects', to: '/projects', paths: ['/projects'],
    items: [{ to: '/projects', label: 'Projects', note: 'Build something and have it checked' }],
  },
  {
    tab: 'soc', label: 'SOC', to: '/soc', paths: ['/soc'],
    items: [
      { to: '/soc', label: 'Alert queue', note: 'Real threat or false alarm' },
      { to: '/soc?view=investigations', label: 'Investigations', note: 'One case, worked from its logs' },
      { to: '/soc?view=tuning', label: 'Rule tuning', note: 'Catch attacks without drowning in alarms' },
      { to: '/soc?view=settings', label: 'Shift settings', note: 'Length, difficulty, cases and AI help' },
    ],
  },
  {
    tab: 'skills', label: 'Progress', to: '/skills', paths: ['/skills', '/history'],
    items: [
      { to: '/skills', label: 'Skills', note: 'Estimates from what you fixed' },
      { to: '/skills#questions', label: 'Questions by topic', note: 'What you have answered' },
      { to: '/skills#summary', label: 'Strong points', note: 'A short summary by your AI model' },
      { to: '/history', label: 'History', note: 'Every problem you took' },
      { to: '/history#answered', label: 'Answered questions', note: 'Right and wrong answers' },
      { to: '/skills#scoring', label: 'How it is scored', note: 'What moves a skill' },
    ],
  },
  ...myPages.map((p) => ({ label: p.label, to: p.path, paths: [p.path], items: [{ to: p.path, label: p.label, note: '' }] })),
  {
    label: 'Settings', to: '/settings', paths: ['/settings'],
    items: [
      { to: '/settings', label: 'General', note: 'AI model and lab machines' },
      { to: '/settings/all', label: 'All settings', note: 'Search, reset, export, or ask the AI' },
      { to: '/settings#labs', label: 'Lab VMs', note: 'Register and check real machines' },
      { to: '/settings/appearance', label: 'Appearance', note: 'Themes, reading, terminal, scrolling' },
      { to: '/settings/advanced', label: 'Advanced', note: 'Limits, history and reset' },
      { to: '/settings/storage', label: 'Storage', note: 'Folders, sizes and what is safe to remove' },
      { to: '/settings/advanced#data', label: 'Your data', note: 'Where it is kept, and clearing it' },
    ],
  },
]

export type NavSection = (typeof sections)[number]

export type TabId = 'today' | 'places' | 'learn' | 'problems' | 'projects' | 'soc' | 'skills'
/** The setting that shows or hides a tab. */
export const tabSetting = (id: TabId) => `tab${id[0].toUpperCase()}${id.slice(1)}` as `tab${Capitalize<TabId>}`

const choosable = sections.flatMap((s) => ('tab' in s ? [s.tab as TabId] : []))

/** Every tab a person may move, in their order. One the saved order does not name keeps its usual place after the rest. */
export function tabOrder(saved: string): TabId[] {
  const named = [...new Set(saved.split(' '))].filter((id): id is TabId => (choosable as string[]).includes(id))
  return [...named, ...choosable.filter((id) => !named.includes(id))]
}

/** The tabs to show: the chosen ones in the chosen order, then any of your own pages and Settings. */
export const shownSections = (prefs: Prefs): NavSection[] => [
  ...tabOrder(prefs.tabOrder).filter((id) => prefs[tabSetting(id)]).map((id) => sections.find((s) => 'tab' in s && s.tab === id)!),
  ...sections.filter((s) => !('tab' in s)),
]

/** Whether a page belongs under this tab. */
export const within = (section: NavSection, path: string) =>
  section.paths.some((p) => path === p || (p !== '/' && path.startsWith(`${p}/`)))
