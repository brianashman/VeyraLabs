import { motion, useReducedMotion } from 'motion/react'
import { usePrefs } from '../lib/prefs'

export function Ring({ value, size = 132, label, caption }: { value: number; size?: number; label: string; caption: string }) {
  const radius = size / 2 - 8
  const length = 2 * Math.PI * radius
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <defs>
          <linearGradient id="ring" x1="0" x2="1">
            <stop stopColor="var(--accent)" />
            <stop offset="1" stopColor="var(--accent-2)" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--raised)" strokeWidth="10" />
        <motion.circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="url(#ring)" strokeWidth="10" strokeLinecap="round"
          strokeDasharray={length} initial={{ strokeDashoffset: length }}
          animate={{ strokeDashoffset: length * (1 - Math.min(1, value)) }} transition={{ duration: 0.9, ease: 'easeOut' }} />
      </svg>
      <div className="absolute text-center">
        <div className="text-3xl font-extrabold tabular-nums">{label}</div>
        <div className="text-xs text-muted">{caption}</div>
      </div>
    </div>
  )
}

/** A short burst for a resolved problem. Off when celebrations or motion are turned off. */
export function Celebration() {
  const { prefs } = usePrefs()
  const reduced = useReducedMotion()
  if (!prefs.celebrations || prefs.reduceMotion || reduced) return null
  const colors = ['var(--accent)', 'var(--accent-2)', 'var(--good)', 'var(--warn)']
  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden>
      {Array.from({ length: 56 }, (_, i) => {
        const angle = (i / 56) * Math.PI * 2
        const reach = 160 + ((i * 47) % 260)
        return (
          <motion.span key={i} className="absolute top-1/3 left-1/2 h-2.5 w-1.5 rounded-sm" style={{ background: colors[i % colors.length] }}
            initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
            animate={{ x: Math.cos(angle) * reach, y: Math.sin(angle) * reach + 240, opacity: 0, rotate: (i % 2 ? 1 : -1) * 540 }}
            transition={{ duration: 1.6, ease: [0.15, 0.7, 0.4, 1] }} />
        )
      })}
    </div>
  )
}
