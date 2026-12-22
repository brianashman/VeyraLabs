import { MotionConfig } from 'motion/react'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { applyCursor } from './cursor'

export type Prefs = {
  theme: 'dark' | 'light' | 'sepia' | 'system'
  /** The first three are stored under their original names: aurora is Pine, ocean is Ink blue, ember is Rust. */
  accent: 'aurora' | 'ocean' | 'ember' | 'ochre' | 'slate'
  highContrast: boolean
  textSize: 'small' | 'standard' | 'large' | 'larger'
  readingFace: 'serif' | 'sans'
  lineSpacing: 'compact' | 'standard' | 'relaxed'
  worksheetSide: 'left' | 'right'
  worksheetWidth: 'narrow' | 'standard' | 'wide'
  showTimer: boolean
  terminalColours: 'dark' | 'light' | 'contrast'
  terminalFontSize: number
  terminalCursor: 'block' | 'bar' | 'underline'
  terminalBlink: boolean
  terminalScrollback: number
  reduceMotion: boolean
  celebrations: boolean
  pointer: 'lab' | 'system'
  scrolling: 'smooth' | 'native'
  scrollFeel: 'light' | 'medium' | 'heavy'
  backToTop: boolean
}

export const defaults: Prefs = {
  theme: 'dark', accent: 'aurora', highContrast: false, textSize: 'standard', readingFace: 'serif', lineSpacing: 'standard',
  worksheetSide: 'left', worksheetWidth: 'standard', showTimer: true,
  terminalColours: 'dark', terminalFontSize: 13.5, terminalCursor: 'block', terminalBlink: true, terminalScrollback: 5000,
  reduceMotion: false, celebrations: true, pointer: 'lab', scrolling: 'smooth', scrollFeel: 'medium', backToTop: true,
}
const Context = createContext<{ prefs: Prefs; set: (patch: Partial<Prefs>) => void }>({ prefs: defaults, set: () => {} })

function load(): Prefs {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem('veyralabs.prefs') ?? '{}') }
  } catch {
    return defaults
  }
}

const rootSize = { small: '93.75%', standard: '', large: '112.5%', larger: '125%' }

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState(load)

  useEffect(() => {
    localStorage.setItem('veyralabs.prefs', JSON.stringify(prefs))
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const root = document.documentElement
      root.dataset.theme = prefs.theme === 'system' ? (media.matches ? 'dark' : 'light') : prefs.theme
      root.dataset.accent = prefs.accent
      root.dataset.contrast = prefs.highContrast ? 'high' : 'standard'
      root.dataset.reading = prefs.readingFace
      root.dataset.spacing = prefs.lineSpacing
      root.dataset.motion = prefs.reduceMotion ? 'reduced' : 'full'
      // Everything is sized in rem, so one number scales the whole interface.
      root.style.fontSize = rootSize[prefs.textSize] ?? ''
      // After the theme attributes, because the pointer is drawn in their colours.
      applyCursor(root, prefs.pointer === 'lab')
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [prefs])

  return (
    <Context.Provider value={{ prefs, set: (patch) => setPrefs((p) => ({ ...p, ...patch })) }}>
      <MotionConfig reducedMotion={prefs.reduceMotion ? 'always' : 'user'}>{children}</MotionConfig>
    </Context.Provider>
  )
}

export const usePrefs = () => useContext(Context)
