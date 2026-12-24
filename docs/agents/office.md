# Add to the office at night

The scene is in `web/src/night/`. Everything is boxes made in code; there are no model files. Look at `DESIGN.md`
first: it stays muted, and only what needs attention is bright.

## A rack

`web/src/night/rackList.ts` is the only file. Racks stand left to right in list order, and there is room for six.

- **Scenery:** add `{ name, job, check }`.
- **A real server:** add `real` with `faults` (ids of simulated Linux problems that are not projects), `thing`,
  `trouble` and `well`. Its lights, label, camera view, panel and plain view follow from that.

Choose faults whose checks can fail and then pass on the simulated server, and whose ticket suits the rack's job.
`NightOfficeTests` reads the list, so `.\vl check` proves each fault without editing the test. The monitoring screen
shows five or six lines; the whiteboard drawing is painted by hand in `textures.ts`.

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
