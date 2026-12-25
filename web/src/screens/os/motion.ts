/**
 * How a desktop moves: only position, size and opacity, and nothing the player has to wait for. Each look says how in
 * its style sheet, as `--move` (a time in ms), `--ease` (any easing, a spring written with linear() too), `--appear`
 * and `--leave` (where a window comes from and goes to) and `--appear-menu`.
 */
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

const styled = (el: Element, name: string, otherwise: string) => getComputedStyle(el).getPropertyValue(name).trim() || otherwise
export const timing = (el: Element) => ({ duration: parseFloat(styled(el, '--move', '220')), easing: styled(el, '--ease', 'ease-out') })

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
  const to = styled(el, '--leave', 'scale(.95)'), how = timing(el)
  el.parentElement.append(copy)
  void copy.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: to }], { ...how, fill: 'forwards' }).finished.then(() => copy.remove())
}

/** Moves what has just been laid out somewhere new, from where it was. A movement already under way is taken over. */
export function glide(el: HTMLElement, from: DOMRect) {
  for (const running of el.getAnimations()) running.cancel()
  const to = el.getBoundingClientRect()
  if (still() || !to.width || !to.height) return
  el.animate([
    { transformOrigin: '0 0', transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.width / to.width}, ${from.height / to.height})` },
    { transformOrigin: '0 0', transform: 'none' },
  ], timing(el))
}
