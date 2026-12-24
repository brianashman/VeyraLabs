import { useLayoutEffect, useRef } from 'react'

/** It fills what is left of the window under the header, and under a notice if one is showing. */
export function useFill() {
  const main = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const fit = () => { if (main.current) main.current.style.height = `${Math.max(520, window.innerHeight - main.current.getBoundingClientRect().top - window.scrollY)}px` }
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(document.body)
    window.addEventListener('resize', fit)
    return () => { watch.disconnect(); window.removeEventListener('resize', fit) }
  }, [])
  return main
}
