# Add to the office at night

The scene is in `web/src/night/`. Everything is boxes made in code; there are no model files. Look at `DESIGN.md`
first: it stays muted, and only what needs attention is bright.

## A rack

`web/src/night/rackList.ts` is the only file. Racks stand left to right in list order, and there is room for six.

- **Scenery:** add `{ name, job, check }`.
- **A real server:** add `real` with `suits` (a pattern over problem ids: any simulated problem it matches can appear
  there, chosen by what is unsolved and how hard), `unit`, `thing`, `trouble` and `well`. Its lights, label, camera view, panel and plain view follow from that.

Choose faults whose checks can fail and then pass on the simulated server, and whose ticket suits the rack's job.
`NightOfficeTests` reads the list, so `.\vl check` proves each fault without editing the test. The monitoring screen
shows five or six lines; the whiteboard drawing is painted by hand in `textures.ts`.

## A thing to click, or a screen

- **A thing:** an entry in `things.ts` (where it is, what to call it). If it does something in the room, give it an
  effect with the same id in `wings.ts` or `scene.ts`. If it opens a screen, set `opens`.
- **A screen:** `devices.ts` lists each device's apps. A new app is a name there and a component in `Screen.tsx`. Apps
  show real state from the simulated server (`/api/attempts/{id}/look/{view}`), never made-up readouts.

## The 2D view

`web/src/office2d/draw.ts` draws the office flat on canvas and imports nothing, so it can be used on a plain page. Still
things go in `paintStill`; something that moves is a `Mover` (its box, how often it repaints, how to draw it), and
something clickable is an entry in `spots`. Racks follow `rackList.ts`; five fit beside the switch. `FlatView.tsx` puts a
real button over each spot. Keep movers small: the slow computers this view is for pay for every repainted pixel.

## A room

An entry in `floor.ts` (name and view from inside), its walls and floor in `room.ts`, and its furniture in a builder
like `wings.ts`. Keep light count low: every light costs on every pixel.

## A piece of furniture

Add boxes in `office.ts` (office half, x below 1.35) or `servers.ts` (server room). Draw it around its own origin,
facing +z, then place it:

```ts
const crate = kit.at(0.6, 0, 2.0, 0.3)                       // x, height, z, turn in radians
crate.box(0, 0, 0, 0.5, 0.4, 0.4, 0x8a6a45, { jitter: 0.1 }) // x, bottom, z, width, height, depth, colour
crate.box(0, 0.4, 0, 0.5, 0.02, 0.4, 0x6b5033)
```

Units are metres. `surface` is `matte` (default), `satin`, `metal` or `glow`; `power` above 1 makes a glow bloom.
Pictures and signs are painted on a canvas in `textures.ts` and shown with `panel`. Anything on a wall goes in that
wall's group (`walls.back` and so on) so it hides with the wall. Nothing that casts a shadow may move: shadows are
drawn once.

## Look at it

Start the app (`AGENTS.md`), open `/night`, and check the whole floor and a close view. It needs a real graphics card;
in a headless browser pass `--use-angle=d3d11`.

## A room in the changing wing

One entry in `rooms.ts`: a name, a footprint (`w` along the back wall, `depth` up to 5) and a `build` that places
pieces from `parts.ts` and `racktypes.ts`. `annex.ts` picks rooms from the seed on every visit; `?seed=7` in the
address gives the same ones again. The weather and moonlight come from `nights.ts`.

## Keep it fast

The target is an ordinary laptop with built-in graphics. Every real light is paid for on every pixel, so a lamp that
never switches, changes colour or casts a shadow is baked: set `light.userData.bake = true` (see `bake.ts`). A baked
lamp costs nothing to draw.

After adding a room or a rack, check the budget, with `npx vite --port 5231` running in `web`:

```powershell
node bench/budget.mjs
```

It counts draw calls, triangles, real lights and textures over forty visits, and `node bench/walk.mjs` does the same
from eye height in every room. `bench/compare.mjs <folder>` takes a
picture and the frame rate of each level.
