import { useEffect, useState } from 'react'

const still = () => document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Keeps something on screen for as long as it takes to leave. `value` is what should be shown, or undefined. The second
 * of the pair is true while it is only there to be watched going: whatever it stood in the way of goes on at once.
 */
export function useLeaving<T>(value: T | undefined, ms = 140): [T | undefined, boolean] {
  const [kept, setKept] = useState(value)
  if (value !== undefined && value !== kept) setKept(value)
  useEffect(() => {
    if (value !== undefined) return
    const gone = setTimeout(() => setKept(undefined), still() ? 0 : ms)
    return () => clearTimeout(gone)
  }, [value, ms])
  return [value ?? kept, value === undefined && kept !== undefined]
}
