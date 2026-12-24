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

Each case can be fixed by hand. `cases/clinicSite.ts` is the clinic on the shared site model (`web/src/site/`, see
`docs/site-model.md`) with one job per starting state; `pages/CaseMachine.tsx` draws the windows. To add a job: tasks in
`clinicSite.ts`, its two windows, and a case in `problems.ts` with an `id` and no exercise. Next could be the printer or
a restore from backup. A records-room door with a badge reader and a camera spot waits for the shared door system.

## Shared screens
`web/src/screens/Desktop.tsx`: give it a name, a note, the windows (`programs`) and `close`. It grows out of the middle
of the view and shrinks back, has draggable windows, a taskbar and text size. Esc is handled by the page that opens it.

## Shared light
`web/src/places/look.ts`: a place gives a `Look`; `dress`, `lamp`, `daylight`, then `contactShadows` and `glints` after
the boxes are built and the walking plan is made, and `spare` for a slow graphics card (not tried on one). Clinic frame
cost on an RTX 4070 Ti SUPER at 1080p: 0.3 ms before, 0.7 ms after.

## People
`web/src/places/people.ts`: `createPerson(cast.ana, { pose, seat })` gives `group`, `setPose`, `lookAt`, `update` and
`walkSpeed`. About 900 triangles and one material each. A place returns its people from `build`. `places/view.ts` paints the
view out of a daytime window.

## Room fittings
`web/src/places/room.ts`: `windowOn` (painted view and blind), `doorFrame`, `doorLeaf`, `ceilingTiles`, `radiator`,
`wallPart` (power, network, switch, alarm), `extinguisher`, `exitSign`. `view` has `street`, `yard` and `city` (always
night). Not rebuilt from the kit, so add them here when a place needs one: wall and floor textures, stairs, cable runs.

## Sound
`web/src/places/sound.ts`: a place gives a `Scape` (floor type by position, `beds` that hum, `events` now and then) and
calls `createPlaceSound(scape)`, then `listen(at, facing)` every frame and `did(what, at)` for a deed: paper,
computer, door, switch, card, refused, plug, unplug. `SoundLevels` is the button with the volumes; M is music.

## Phone, key help and small things
`web/src/places/Phone.tsx`: `<Phone title task hints messages check sound close />` and `<KeyHelp close />`.
`web/src/places/things.ts`: coffee, cooler, bell, handset, lights, bin, fishTank, and the hidden duck and oldServer.
A place returns `{ people, things }` from `build`; give each place its own few, and new ones of its own.

## People and talk
- A character is data: `places/talk.ts` (`greet`, `topics` with `when`, `mood`, `once`), shown by `places/TalkPanel.tsx`
  (`<Talk character world memory remember close />`). Example: `cases/talk/cannotSave.ts`. `world` is whatever the place
  passes, here the shared site and the notes read.
- What people remember is `PeopleState`, one plain object in localStorage, to move into the shared world.
- `places/actors.ts`: an `Actor` has a `route` of stops; `mover(actor)` walks it and stops them while spoken to.
- `places/people.ts` people cast no shadow (shadows are worked out once); they carry a soft shade.

## What is next (clinic thread, 24 Dec)
1. More of what people do by themselves: walk to a machine to test a fix, react to sounds and outages. (All three jobs
   have talk, and `reports` in `cases/talk/others.ts` sends the phone how a change went.)
3. `tools/floating.mjs` on the clinic (needs the `loose` check from claude/night-basement).
The printer job is on hold.

## Traps in the night office (for the data center)
- Never real pointer lock in browser tests: headless Edge grabs the owner's mouse. Replace it, as `e2e/walk.spec.ts` does.
- Hiding or adding a light at run time rebuilds every shader, which stutters (`night/cells.ts`). Keep lights in place.
- Walking collision comes from instanced boxes (`night/walk.ts`); very thin ones are ignored, turned ones use their own
  outline. A box left in a doorway blocks it.
- The global CSS styles every `input` and `select`; a window drawn in another style must override it.

## Not checked
The fix on a real Windows Server VM (needs Brian's OK). Mouse feel on a real screen. Lamp, old server, vending machine,
coat and doorway fixes by eye. Weak computers.

## Next
1. Brian's verdict on the clinic before more places.
2. Swap in the shared props file when the warehouse thread sends its commit (laptop, desk, chairs, bed, cabinets, clock...).
