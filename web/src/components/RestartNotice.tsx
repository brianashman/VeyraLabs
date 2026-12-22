import { useEffect, useState } from 'react'
import { restartNeeded } from '../lib/api'

// Set by the build. See vite.config.ts.
declare const __BUILT__: number

/** True when the running server started before these pages were built, or is too old to say when it started. */
async function outdated() {
  const response = await fetch('/api/server')
  if (!response.headers.get('content-type')?.includes('json')) return true
  const { startedAt } = await response.json() as { startedAt: number }
  return startedAt < __BUILT__
}

export default function RestartNotice() {
  const [show, setShow] = useState(false)
  useEffect(() => {
    // The development server rebuilds pages all the time, against a server that is meant to keep running.
    if (import.meta.env.DEV) return
    const check = () => { void outdated().then(setShow, () => {}) }
    check()
    window.addEventListener('focus', check)
    return () => window.removeEventListener('focus', check)
  }, [])
  return show ? <p role="alert" className="border-b border-line bg-sunk px-5 py-2 text-sm font-semibold text-warn sm:px-8">{restartNeeded}</p> : null
}
