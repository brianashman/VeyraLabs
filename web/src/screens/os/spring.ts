/**
 * A spring as a CSS easing: it runs a little past where it is going and settles back. Shared by every look and screen
 * that moves this way, so they move alike.
 */
export function spring(ms: number, damping = .75) {
  // Stiff enough that it is still to within a fraction of a percent when the time is up.
  const stiff = 6.2 / damping, ringing = stiff * Math.sqrt(1 - damping * damping)
  const points = Array.from({ length: 41 }, (_, i) => {
    const t = i / 40
    return i === 40 ? 1 : +(1 - Math.exp(-damping * stiff * t) * (Math.cos(ringing * t) + damping * stiff / ringing * Math.sin(ringing * t))).toFixed(4)
  })
  return { ms, ease: `linear(${points.join(', ')})` }
}
