/**
 * Whether something is really on screen. A game uses this to stop its clock and its movement while its window is
 * minimized or hidden, or the whole tab is. It only listens, so a hidden game does nothing at all.
 */
import { useEffect, useRef, useState, type RefObject } from 'react'

export function useShown(ref: RefObject<HTMLElement | null>, onHide?: () => void) {
  const [shown, setShown] = useState(true)
  const hide = useRef(onHide)
  useEffect(() => { hide.current = onHide })
  useEffect(() => {
    const element = ref.current!
    const look = () => {
      const now = !document.hidden && !element.closest('[inert], [hidden]') && element.checkVisibility({ visibilityProperty: true })
      setShown(now)
      if (!now) hide.current?.()
    }
    // A window is hidden by something around the game, so every element above it is watched.
    const changes = new MutationObserver(look)
    for (let above: HTMLElement | null = element; above; above = above.parentElement) {
      changes.observe(above, { attributes: true, attributeFilter: ['inert', 'hidden', 'class', 'style'] })
    }
    const size = new ResizeObserver(look)
    size.observe(element)
    document.addEventListener('visibilitychange', look)
    look()
    return () => { changes.disconnect(); size.disconnect(); document.removeEventListener('visibilitychange', look) }
  }, [ref])
  return shown
}
