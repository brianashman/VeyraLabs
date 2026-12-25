/** How the desktop moves: short, soft, and only position, size and opacity. Every timing is here. */
export const MOTION = { ms: 170, ease: 'cubic-bezier(.2, .8, .2, 1)' }

export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Something that is going away fades as it goes. A copy of it is shown, so whatever closed it happens at once and
 * nothing waits. The copy cannot be pointed at, read out or found.
 */
export function fade(el: Element | null | undefined) {
  if (!el?.parentElement || still()) return
  const copy = el.cloneNode(true) as HTMLElement
  for (const name of ['data-window', 'role', 'aria-label']) copy.removeAttribute(name)
  copy.inert = true
  copy.setAttribute('aria-hidden', 'true')
  copy.classList.add('os-gone')
  el.parentElement.append(copy)
  void copy.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: .95 }], { duration: MOTION.ms, easing: 'ease-in', fill: 'forwards' }).finished.then(() => copy.remove())
}

/** Moves what has just been laid out somewhere new, from where it was. */
export function glide(el: HTMLElement, from: DOMRect) {
  const to = el.getBoundingClientRect()
  if (still() || !to.width || !to.height) return
  el.animate([
    { transformOrigin: '0 0', transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.width / to.width}, ${from.height / to.height})` },
    { transformOrigin: '0 0', transform: 'none' },
  ], { duration: MOTION.ms, easing: MOTION.ease })
}
