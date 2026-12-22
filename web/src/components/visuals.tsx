import { motion, useReducedMotion } from 'motion/react'
import { usePrefs } from '../lib/prefs'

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
