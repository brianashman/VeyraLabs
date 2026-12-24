import type { Kit } from './kit'
import type { Uses } from './use'

/** A slatted blind over a window. `at` is at the middle of the window, on the floor, facing into the room. */
export function blind(uses: Uses, at: Kit, w: number, sill: number, head: number) {
  at.box(0, head, 0.02, w + 0.06, 0.09, 0.09, 0x2a2e33, { surface: 'metal' })
  // The cord to pull.
  at.box(w / 2 - 0.08, head - 0.9, 0.06, 0.012, 0.9, 0.012, 0xc9c5b8)
  uses.add(at, 'Blind', 'Raise or lower it', [w / 2 - 0.12, head - 0.7, 0.06, 0.2, 1.2, 0.1], {
    motion: { roll: head }, sound: 'whiteboard',
    parts: (slats) => { for (let y = head - 0.07; y > sill; y -= 0.075) slats.box(0, y, 0.01, w - 0.04, 0.062, 0.018, 0x8f938c, { jitter: 0.08, tilt: 0.5 }) },
  })
}
