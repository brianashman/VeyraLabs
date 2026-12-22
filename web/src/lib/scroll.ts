import { useLocation } from 'react-router'
import type Lenis from 'lenis'
import { useEffect } from 'react'
import { usePrefs } from './prefs'

// How quickly the page catches up with the wheel: higher is snappier.
const lerp = { light: 0.18, medium: 0.11, heavy: 0.065 }
let smooth: Lenis | undefined

/** Jumps to the top at once, dropping any glide still under way. */
export function jumpToTop() {
  if (smooth) smooth.scrollTo(0, { immediate: true, force: true })
  else window.scrollTo(0, 0)
}

export function glideToTop() {
  if (smooth) smooth.scrollTo(0)
  else window.scrollTo(0, 0)
}

/**
 * Smooth wheel scrolling for the page itself. The library is only downloaded when it is switched on, and it only
 * runs frames while the page is moving. The terminal, logs and other inner lists keep their native scrolling.
 */
/** Goes to the section a link names after `#`, once the page has loaded what is in it. */
export function useLinkedSection() {
  const { hash, key } = useLocation()
  useEffect(() => {
    if (!hash || hash === '#main') return
    let tries = 0
    const timer = window.setInterval(() => {
      const section = document.getElementById(hash.slice(1))
      // Sections above may still be loading, so it is brought into view again for a moment.
      section?.scrollIntoView()
      if (++tries >= 8) window.clearInterval(timer)
    }, 120)
    return () => window.clearInterval(timer)
  }, [hash, key])
}

export function useSmoothScrolling() {
  const { prefs } = usePrefs()
  const on = prefs.scrolling === 'smooth' && !prefs.reduceMotion

  useEffect(() => {
    if (!on) return
    let dropped = false
    let instance: Lenis | undefined
    void import('lenis').then(({ default: Smooth }) => {
      if (dropped) return
      instance = smooth = new Smooth({
        lerp: lerp[prefs.scrollFeel] ?? lerp.medium,
        autoRaf: true,
        allowNestedScroll: true,
        stopInertiaOnNavigate: true,
        // An open dialog locks the page behind it, which has to stay still.
        virtualScroll: () => !document.body.hasAttribute('data-scroll-locked'),
      })
    })
    return () => {
      dropped = true
      instance?.destroy()
      smooth = undefined
    }
  }, [on, prefs.scrollFeel])
}
