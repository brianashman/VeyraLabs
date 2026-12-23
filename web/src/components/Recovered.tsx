import { useEffect, useState } from 'react'
import type { Check } from '../lib/api'
import { usePrefs } from '../lib/prefs'
import { cn } from './ui'

/**
 * The quiet moment after the machine check passes: the state turns from failing to healthy and a rule fills under it.
 * It plays once, when the result is earned. With motion or celebrations off it is simply shown healthy.
 */
export default function Recovered({ checks, fresh, project }: { checks: Check[]; fresh: boolean; project: boolean }) {
  const { prefs } = usePrefs()
  const plays = fresh && prefs.celebrations && !prefs.reduceMotion && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const [healthy, setHealthy] = useState(!plays)
  useEffect(() => {
    if (healthy) return
    const timer = setTimeout(() => setHealthy(true), 650)
    return () => clearTimeout(timer)
  }, [healthy])
  const passed = checks.filter((c) => c.passed).length
  // A solved problem can still have a failed side check, and then it is not called healthy.
  const all = passed === checks.length
  const word = !healthy ? (project ? 'Not built' : 'Failing') : all ? 'Healthy' : 'Repaired, with a side effect'

  return (
    <div role="status" className="mt-4">
      <div className="flex items-baseline gap-3 pb-2">
        <span aria-hidden className={cn('h-2.5 w-2.5 shrink-0 self-center transition-colors duration-500', !healthy ? 'bg-bad' : all ? 'bg-good' : 'bg-warn')} />
        <span className="text-sm text-muted">{project ? 'What you built' : 'The server'}</span>
        <b key={word} className="fade-in font-mono text-sm">{word}</b>
        <span className="ml-auto text-sm text-muted tabular-nums">{passed} of {checks.length} checks pass</span>
      </div>
      <div aria-hidden className="h-0.5 bg-line">
        <div className={cn('h-full transition-[width] duration-700 ease-out', all ? 'bg-good' : 'bg-warn', healthy ? 'w-full' : 'w-0')} />
      </div>
    </div>
  )
}
