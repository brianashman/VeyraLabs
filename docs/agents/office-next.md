# Office work in progress (2026-12-24)

0.5.0 is held until the offices are worth walking through.

## Done, checked by type check and build only
Phone put-away, sharper picture (4x smoothing, more shadow samples, less grain, `low` quality no longer remembered),
lamp shades, old server label, laptop screens, coat stand, vending cabinet, thin cables and turned boxes no longer
block, pod desks face the right way, loose box stacks removed from walkways, phone Settings app, key strip while the
mouse is captured, 3D/2D office in the Office menu, choice of where to work on a ticket.

## The clinic (`web/src/cases/`), story in `docs/cases/clinic.md`
`clinic.ts` is the place (furniture and eight clue spots). `problems.ts` holds the two cases; other `win-` problems show
their ticket. Both cases were played through headless with a stand-in pointer lock: every clue can be read, no errors.
Frame times there and in the office: 6.1 ms median, 6.4 ms worst (headless, RTX 4070 Ti SUPER, 1920x1080).
`vl check --all` passed, browser tests 37 of 37.

Each case can be fixed by hand: `machine.ts` is the simulated state and its grading, `pages/CaseMachine.tsx` the windows.
To add a job: a machine kind with its checks, its two windows, and a case in `problems.ts` with an `id` and no exercise.
The new starter job is the first one. Next could be the printer or a restore from backup.

## Not checked
The fix on a real Windows Server VM (needs Brian's OK). Mouse feel on a real screen. Lamp, old server, vending machine,
coat and doorway fixes by eye. Weak computers.

## Next
1. Brian's verdict on the clinic before more places.
2. Swap in the shared props file when the warehouse thread sends its commit (laptop, desk, chairs, bed, cabinets, clock...).
