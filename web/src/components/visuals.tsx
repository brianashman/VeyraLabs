import { animate, motion, useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'
import { usePrefs } from '../lib/prefs'

/** Brings a result that has just arrived into view. Kept outside components so it runs once, when the result appears. */
export const reveal = (element: HTMLElement | null) => {
  const still = document.documentElement.dataset.motion === 'reduced' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
  element?.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' })
}

/** A score out of 100 that counts up when it has just been earned, and is simply there when looked at again. */
export function Score({ value, fresh }: { value: number; fresh: boolean }) {
  const reduced = useReducedMotion()
  const { prefs } = usePrefs()
  const counting = fresh && !reduced && !prefs.reduceMotion
  const [shown, setShown] = useState(counting ? 0 : value)
  useEffect(() => {
    if (!counting) return
    const controls = animate(0, value, { duration: 0.7, ease: 'easeOut', onUpdate: (n) => setShown(Math.round(n)) })
    return () => controls.stop()
  }, [value, counting])

  return (
    <p className="shrink-0 font-serif leading-none">
      <span aria-hidden><span className="text-5xl font-semibold tabular-nums">{counting ? shown : value}</span><span className="text-muted"> / 100</span></span>
      <span className="sr-only">Score {value} out of 100</span>
    </p>
  )
}

/** A short fall of paper squares for a resolved problem. Off when celebrations or motion are turned off. */
export function Celebration() {
  const { prefs } = usePrefs()
  const reduced = useReducedMotion()
  if (!prefs.celebrations || prefs.reduceMotion || reduced) return null
  const colors = ['var(--accent)', 'var(--ink)', 'var(--good)', 'var(--warn)']
  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden>
      {Array.from({ length: 40 }, (_, i) => (
        <motion.span key={i} className="absolute top-0 h-2 w-2" style={{ left: `${(i * 37) % 100}%`, background: colors[i % colors.length] }}
          initial={{ y: -16, opacity: 1, rotate: 0 }}
          animate={{ y: 260 + ((i * 53) % 280), opacity: 0, rotate: (i % 2 ? 1 : -1) * 270 }}
          transition={{ duration: 1.5, delay: (i % 8) * 0.05, ease: 'easeIn' }} />
      ))}
    </div>
  )
}
