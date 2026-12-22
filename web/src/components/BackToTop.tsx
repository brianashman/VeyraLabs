import { ArrowUp } from 'lucide-react'
import { useEffect, useState } from 'react'
import { usePrefs } from '../lib/prefs'
import { glideToTop } from '../lib/scroll'

/** Appears once a long page has been scrolled well down. */
export default function BackToTop() {
  const { prefs } = usePrefs()
  const [far, setFar] = useState(false)
  useEffect(() => {
    const check = () => setFar(window.scrollY > 600)
    window.addEventListener('scroll', check, { passive: true })
    return () => window.removeEventListener('scroll', check)
  }, [])

  if (!prefs.backToTop || !far) return null
  return (
    <button type="button" onClick={glideToTop} aria-label="Back to top" title="Back to top"
      className="appear fixed right-[calc(var(--partner-space,0px)+1rem)] bottom-[calc(var(--partner-lift,0px)+1rem)] z-30 grid h-10 w-10 cursor-pointer place-items-center border border-rule bg-surface text-muted hover:border-ink hover:text-ink">
      <ArrowUp size={18} aria-hidden />
    </button>
  )
}
