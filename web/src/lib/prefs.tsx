import { MotionConfig } from 'motion/react'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export type Prefs = {
  theme: 'dark' | 'light' | 'system'
  accent: 'aurora' | 'ocean' | 'ember'
  reduceMotion: boolean
  celebrations: boolean
}

const defaults: Prefs = { theme: 'dark', accent: 'aurora', reduceMotion: false, celebrations: true }
const Context = createContext<{ prefs: Prefs; set: (patch: Partial<Prefs>) => void }>({ prefs: defaults, set: () => {} })

function load(): Prefs {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem('veyralabs.prefs') ?? '{}') }
  } catch {
    return defaults
  }
}

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState(load)

  useEffect(() => {
    localStorage.setItem('veyralabs.prefs', JSON.stringify(prefs))
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const root = document.documentElement
      root.dataset.theme = prefs.theme === 'system' ? (media.matches ? 'dark' : 'light') : prefs.theme
      root.dataset.accent = prefs.accent
      root.dataset.motion = prefs.reduceMotion ? 'reduced' : 'full'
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
