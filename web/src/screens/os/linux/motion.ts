import { spring } from '../spring'

/** How the Linux desktop moves. A spring for what travels or appears; leaving is quicker and does not bounce. */
export const LINUX_MOTION = { ...spring(480, .72), out: { ms: 200, ease: 'cubic-bezier(.4, 0, 1, 1)' } }
