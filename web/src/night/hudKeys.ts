import { useEffect, useRef } from 'react'

/** One letter anywhere in the office, also while the mouse is captured, but never while something is being typed. */
export function useKeys(press: (key: string) => void) {
  const latest = useRef(press)
  latest.current = press
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      if (e.target instanceof Element && e.target.closest('input:not([type=range], [type=checkbox]), textarea, select, [contenteditable=true], .xterm')) return
      latest.current(e.key.toLowerCase())
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [])
}
