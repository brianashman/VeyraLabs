# Office work in progress (2026-12-24)

0.5.0 is held until the offices are worth walking through.

## Done, checked by type check and build only
Phone put-away, sharper picture (4x smoothing, more shadow samples, less grain, `low` quality no longer remembered),
lamp shades, old server label, laptop screens, coat stand, vending cabinet, thin cables and turned boxes no longer
block, pod desks face the right way, loose box stacks removed from walkways, phone Settings app, key strip while the
mouse is captured, 3D/2D office in the Office menu, choice of where to work on a ticket.

## The clinic (`web/src/cases/`)
`clinic.ts` is the place (layout and seven fixed clue spots). `problems.ts` holds one short entry per problem
(share permissions, blocked account). Other `win-` problems show their ticket. Looked at in two screenshots only.

## Not checked
Everything above on a real screen; frame rate with the new picture settings; whether every clue spot in the clinic can
be reached and read; walk and night end-to-end tests; "Fix it on a server" with a Windows VM.

## Next
1. Brian tries the clinic and says if it is fun before more places are built.
2. More clue entries in `problems.ts`; problems without one only get their ticket.
3. Look at other doorways and desks in several `?seed=` values.
4. Warehouse (networking) and security operations room.
