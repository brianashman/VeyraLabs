import { useEffect, useState, type CSSProperties } from 'react'
import { usePrefs } from '../lib/prefs'

/** Brings a result that has just arrived into view. Kept outside components so it runs once, when the result appears. */
export const reveal = (element: HTMLElement | null) => {
  element?.scrollIntoView({ block: 'start', behavior: still() ? 'auto' : 'smooth' })
}

const still = () => document.documentElement.dataset.motion === 'reduced' || window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** A score out of 100 that counts up when it has just been earned, and is simply there when looked at again. */
export function Score({ value, fresh }: { value: number; fresh: boolean }) {
  const { prefs } = usePrefs()
  const counting = fresh && !prefs.reduceMotion && !still()
  const [shown, setShown] = useState(counting ? 0 : value)
  useEffect(() => {
    if (!counting) return
    let frame = 0
    const start = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / 700))
      setShown(Math.round(value * (1 - (1 - t) ** 2)))
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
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
  if (!prefs.celebrations || prefs.reduceMotion || still()) return null
  const colors = ['var(--accent)', 'var(--ink)', 'var(--good)', 'var(--warn)']
  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden>
      {Array.from({ length: 40 }, (_, i) => (
        <span key={i} className="fall absolute -top-4 h-2 w-2" style={{
          left: `${(i * 37) % 100}%`, background: colors[i % colors.length], animationDelay: `${(i % 8) * 50}ms`,
          '--fall': `${276 + ((i * 53) % 280)}px`, '--spin': `${(i % 2 ? 1 : -1) * 270}deg`,
        } as CSSProperties} />
      ))}
    </div>
  )
}
