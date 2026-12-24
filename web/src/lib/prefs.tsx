import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { request } from './api'
import { applyCursor } from './cursor'
import { themes, type ThemeId } from './themes'

export type Prefs = {
  /** Saved choices from before the newer themes keep their meaning: 'dark' is Night and 'light' is Paper. */
  theme: ThemeId | 'system'
  /** Which themes "match my system" switches between. */
  lightTheme: ThemeId
  darkTheme: ThemeId
  /** The first three are stored under their original names: aurora is Pine, ocean is Ink blue, ember is Rust. */
  accent: 'aurora' | 'ocean' | 'ember' | 'ochre' | 'slate'
  highContrast: boolean
  textSize: 'small' | 'standard' | 'large' | 'larger'
  readingFace: 'serif' | 'sans'
  lineSpacing: 'compact' | 'standard' | 'relaxed'
  worksheetSide: 'left' | 'right'
  worksheetWidth: 'narrow' | 'standard' | 'wide'
  showTimer: boolean
  terminalColours: 'theme' | 'dark' | 'light' | 'contrast'
  terminalFontSize: number
  terminalCursor: 'block' | 'bar' | 'underline'
  terminalBlink: boolean
  /** The faint preview of what Tab would fill in, on the simulated server. */
  terminalSuggestions: boolean
  terminalScrollback: number
  reduceMotion: boolean
  celebrations: boolean
  pointer: 'lab' | 'system'
  scrolling: 'smooth' | 'native'
  scrollFeel: 'light' | 'medium' | 'heavy'
  backToTop: boolean
  /** How the next SOC shift is made. */
  socCompanies: number
  socMix: 'fewer' | 'some' | 'more'
  socHardest: 1 | 2 | 3
  /** The longest queue, or 0 for every alert. */
  socAlerts: number
  socHints: boolean
  socGuidance: boolean
  /** Cases left out, as their ids separated by spaces. */
  socSkip: string
  /** Whether SOC pages offer help from the loaded model. */
  socAi: boolean
  /** Which operating system the app is about. The server lists only its content. */
  system: string
  /** Whether a problem started now asks for a hypothesis and an explanation. */
  writing: 'required' | 'optional'
  /** The night office as a 3D scene, or the same servers as a list. */
  /** The night office as a 3D scene, or the same servers as a list. `flat` is kept to send old choices to Places. */
  nightView: 'scene' | 'flat' | 'plain'
  /** How much the 3D office draws; auto steps down while frames are slow. */
  nightQuality: 'auto' | 'high' | 'medium' | 'low'
  /** Whether it shows frames a second. */
  nightFps: boolean
  /** Whether the night office answers back: a second ticket for a server taken down, and fixes that do not last. */
  consequences: 'on' | 'off'
  version: number
}

export const defaults: Prefs = {
  theme: 'dark', lightTheme: 'light', darkTheme: 'dark', accent: 'aurora', highContrast: false, textSize: 'standard', readingFace: 'serif', lineSpacing: 'standard',
  worksheetSide: 'left', worksheetWidth: 'standard', showTimer: true,
  terminalColours: 'theme', terminalFontSize: 13.5, terminalCursor: 'block', terminalBlink: true, terminalSuggestions: true, terminalScrollback: 5000,
  reduceMotion: false, celebrations: true, pointer: 'lab', scrolling: 'smooth', scrollFeel: 'medium', backToTop: true,
  socCompanies: 4, socMix: 'some', socHardest: 3, socAlerts: 0, socHints: true, socGuidance: true, socSkip: '', socAi: true, system: 'linux', writing: 'required', nightView: 'scene', nightQuality: 'auto', nightFps: false, consequences: 'on', version: 2,
}
const Context = createContext<{ prefs: Prefs; theme: ThemeId; set: (patch: Partial<Prefs>) => void }>({ prefs: defaults, theme: 'dark', set: () => {} })

// The app's own data is what counts, so choices survive restarts and other browsers. The browser keeps a copy to draw
// the first screen with, and remembers if a change has not reached the app yet.
const KEY = 'veyralabs.prefs'
const UNSAVED = 'veyralabs.prefs.unsaved'

function complete(saved: Partial<Prefs>): Prefs {
  // The terminal was dark unless changed; it now follows the theme unless changed.
  if (!saved.version && saved.terminalColours === 'dark') saved.terminalColours = 'theme'
  return { ...defaults, ...saved, version: defaults.version }
}

function load(): Prefs {
  try {
    return complete(JSON.parse(localStorage.getItem(KEY) ?? '{}'))
  } catch {
    return defaults
  }
}

let saving: Promise<unknown> = Promise.resolve()
/** Saves in the order the changes were made. */
const save = (prefs: Prefs) => {
  localStorage.setItem(UNSAVED, '1')
  saving = saving.then(() => request('/api/preferences', 'PUT', prefs).then(() => localStorage.removeItem(UNSAVED), () => {}))
}

const rootSize = { small: '93.75%', standard: '', large: '112.5%', larger: '125%' }

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState(load)
  const [systemDark, setSystemDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches)
  const theme: ThemeId = prefs.theme === 'system' ? (systemDark ? prefs.darkTheme : prefs.lightTheme) : prefs.theme in themes ? prefs.theme : 'dark'
  const current = useRef(prefs)
  const changed = useRef(false)

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const follow = () => setSystemDark(media.matches)
    media.addEventListener('change', follow)
    return () => media.removeEventListener('change', follow)
  }, [])

  // Read what the app has saved, at start and when returning to this window after changing it in another.
  useEffect(() => {
    const sync = () => {
      if (localStorage.getItem(UNSAVED)) return save(current.current)
      request<Partial<Prefs>>('/api/preferences').then((saved) => {
        if (localStorage.getItem(UNSAVED)) return
        if (!Object.keys(saved).length) return save(current.current)
        const next = complete(saved)
        // Unchanged choices keep the same object, so an open terminal is left alone.
        setPrefs((p) => (Object.entries(next).every(([k, v]) => p[k as keyof Prefs] === v) ? p : next))
      }, () => {})
    }
    sync()
    window.addEventListener('focus', sync)
    return () => window.removeEventListener('focus', sync)
  }, [])

  useEffect(() => {
    current.current = prefs
    localStorage.setItem(KEY, JSON.stringify(prefs))
    if (changed.current) save(prefs)
    changed.current = false
  }, [prefs])

  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = theme
    root.dataset.scheme = themes[theme].scheme
      root.dataset.accent = prefs.accent
      root.dataset.contrast = prefs.highContrast ? 'high' : 'standard'
      root.dataset.reading = prefs.readingFace
      root.dataset.spacing = prefs.lineSpacing
      root.dataset.motion = prefs.reduceMotion ? 'reduced' : 'full'
      // Everything is sized in rem, so one number scales the whole interface.
      root.style.fontSize = rootSize[prefs.textSize] ?? ''
      // After the theme attributes, because the pointer is drawn in their colours.
      applyCursor(root, prefs.pointer === 'lab')
  }, [prefs, theme])

  return (
    <Context.Provider value={{ prefs, theme, set: (patch) => { changed.current = true; setPrefs((p) => ({ ...p, ...patch })) } }}>
      {children}
    </Context.Provider>
  )
}

export const usePrefs = () => useContext(Context)
