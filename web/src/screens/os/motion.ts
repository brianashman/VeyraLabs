/**
 * How a desktop moves: only position, size and opacity, and nothing the player has to wait for. Each look gives the
 * window system its times and easings, and says in its style sheet where things come from and go to (`--appear`,
 * `--leave` and `--appear-menu`).
 */
export type Motion = {
  /** Moving, opening, coming forward, snapping and minimising. The easing may be a spring written with linear(). */
  ms: number; ease: string
  /** Closing, and menus, which should not bounce. */
  out: { ms: number; ease: string }
}
export const WINDOWS_MOTION: Motion = { ms: 220, ease: 'cubic-bezier(.16, 1, .3, 1)', out: { ms: 160, ease: 'cubic-bezier(.4, 0, 1, 1)' } }
/** The times and easings as the style sheets read them. */
export const motionVars = ({ ms, ease, out }: Motion) => ({ '--move': `${ms}ms`, '--ease': ease, '--move-out': `${out.ms}ms`, '--ease-out': out.ease })

/** Asked for by the system, or by the app's own setting (lib/prefs.tsx). */
export const still = () => document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches

const styled = (el: Element, name: string, otherwise: string) => getComputedStyle(el).getPropertyValue(name).trim() || otherwise
export const timing = (el: Element, out = '') => ({ duration: parseFloat(styled(el, `--move${out}`, '200')), easing: styled(el, `--ease${out}`, 'ease-out') })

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
  // It goes from where it is drawn now, even if it was still arriving.
  const { opacity, transform, scale, translate } = getComputedStyle(el)
  const to = styled(el, '--leave', 'scale(.95)'), how = timing(el, '-out')
  Object.assign(copy.style, { animation: 'none', transition: 'none', scale, translate })
  el.parentElement.append(copy)
  void copy.animate([{ opacity, transform }, { opacity: 0, transform: to }], { ...how, fill: 'forwards' }).finished.then(() => copy.remove())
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
