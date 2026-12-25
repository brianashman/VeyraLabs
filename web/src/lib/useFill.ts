import { useLayoutEffect, useRef } from 'react'

/** It fills what is left of the window under the header, and under a notice if one is showing. */
export function useFill() {
  const main = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    // A room that fills the window has nothing under it, the strip kept for the lab partner included: with it the page
    // would scroll, and the scrollbar would change the room's width.
    main.current?.setAttribute('data-fill', '')
    const fit = () => {
      // Held over the whole window it is sized by that, and its height in the page stays as it was for the way back.
      if (!main.current || getComputedStyle(main.current).position === 'fixed') return
      main.current.style.height = `${Math.max(520, window.innerHeight - main.current.getBoundingClientRect().top - window.scrollY)}px`
    }
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(document.body)
    window.addEventListener('resize', fit)
    return () => { watch.disconnect(); window.removeEventListener('resize', fit) }
  }, [])
  return main
}
