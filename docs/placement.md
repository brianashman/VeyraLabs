# Placing things in the 3D places, and their physics

A room says what stands on what. The stage (`web/src/stage`) works out where that is, checks it, and hands the loose
things to the physics library.

## Adding a thing

```ts
const stage = stageOf(scene)
// A top that things can stand on: the middle of its face, then its width and depth.
stage.support('round table', kit, 0, 0.745, 1.8, 0.95, 0.85)
stage.thing('red mug', { rel: { on: 'round table', at: [-0.3, 0.1] }, mass: 0.35, name: 'the mug' }, (kit) => {
  kit.box(0, 0, 0, 0.085, 0.11, 0.085, 0xc0453a)
})
```

Draw the thing around its own origin. Its height, footprint and collision shapes come from what you draw, so never
type a height to make it sit right.

| `rel` | What it means |
| --- | --- |
| `{ on, at?, yaw? }` | On a named top or on another thing. `at` is across and towards the front, from the middle. |
| `{ rest: [x, y, z] }` | On whatever is under this place, at about this height, or the floor when `y` is low. |
| `{ against: [x, y, z], yaw? }` | Its back to the wall or board behind it. |
| `{ floor: [x, z] }` | On the floor. |
| `{ front: id, gap? }` | On the floor in front of a top or a thing, facing it. |
| `{ fixed: [x, y, z] }` | Exactly there. It has to touch something. |

`kind` is `dynamic` (the default: it can be picked up and pushed), `static`, or `fixed` (held where it was put). Make
anything with a usable spot, or anything somebody sits on, `static` or `fixed`.

`stage.prop(id, prop, at, turn, spec)` does the same for a model that is already a `THREE.Group`.

## Other shared pieces

- **Somebody typing:** `workstation(edge, top, yaw)` in `stage/typing.ts` gives the person, chair, keyboard and hand
  places from the desk's edge. Draw the keyboard there, add it to `scene.userData.keyboards`, and call
  `person.typeOn(hands)`.
- **Cables:** `lead(into, from, to, colour, via)` in `places/lead.ts`. Both ends are ports, so no cable starts or
  ends in the air.

## Names for fixed things

A small thing drawn outside the stage needs a name, so that it can be told apart from the room:
`own('bell', () => kit.box(...))` for boxes, or `group.userData.object = 'bell'` for a model. A named thing that
is small and stands on a top is moved by the engine when it overlaps another or covers something written. Things with
the same name stay together. A name that starts `fitted/` is built into its place (a server in its rack).

## The audit

`stage/audit.ts` looks over the finished scene as drawn, with shapes read from the meshes. It fails on: two things
going through each other or into the furniture, a thing that floats or hangs over an edge, and anything covering an
eighth or more of something written. Small unnamed things on a desk are taken as the boxes that touch.

## Checking

With the app running:

```
node tools/stage-check.mjs http://localhost:5173
```

For every place it fails on: a thing that cannot be placed, floating or hanging over an edge, anything that moves when
physics wakes, two bodies inside each other, a usable spot with nothing to see, and a typing person whose hands are
not on a keyboard, and everything the audit finds. The night office is checked by the audit alone. `--shots folder` saves pictures. Unit tests: `node --test web/tests-stage/*.test.ts`.

In development, `?debug=physics` or the `` ` `` key shows the tops, anchors, collision shapes, contacts and problems.
`R` puts everything back.

## In the game

Physics starts from the placed positions with every body asleep, and from then on it alone moves them. `F` picks up
and puts down anything up to 6 kg, and walking into a thing on the floor pushes it. People and doors are not
simulated.

## Limits

- Only things described to the stage move. Furniture, racks and most fittings are fixed geometry.
- Collision shapes are boxes.
- A usable spot does not follow a thing that moves, which is why those things are fixed.
