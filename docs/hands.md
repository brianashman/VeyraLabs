# Hands

One way to look at, take, carry, put down, open, slide, turn, press and plug things: `web/src/places/hands.ts`.
A usable thing is data. Hands keeps no truth of its own: it is given the shared model's state, shows it, and works out
the next state with the thing's own rules. Whoever keeps the model decides what follows.

## One example

```ts
{ id: 'ups-flap', name: 'the battery flap', verb: 'open', weight: 'medium',
  at: [0.49, 0.48, -4.33], box: [0.08, 0.14, 0.06], mover,
  is: (s) => s.power!.door,
  use: (s) => batteryDoor(s, !s.power!.door),
  refuse: (s) => /* a sentence, when it will not do that now */ undefined }
```

That gives the outline when aimed at, the prompt ("Open the battery flap"), the movement, the sound when it settles,
and a twitch, a buzz and the reason when it refuses.

- `mover` is `{ object, set(v from 0 to 1), value() }`: a prop's own mover, or `motion(object, { by, turn })`.
- `weight` (light, medium, heavy) sets how fast it moves, how low and late it follows in the hand, and its sound.
- To carry things, give `createHands` a function saying what is in the hand, and give each place a thing can lie in
  `holds(state)` and `rest`. Hands draws it, flies it to and from the hand, and hides it while carried.
- `say` replaces the prompt, `shown` hides the target when it makes no sense.

## Wiring a place

```ts
const hands = createHands(scene, body.camera, body.play, items, inHand)
// add hands.spots to the place's spots; hands.active(id); hands.tick(dt); hands.set(state) on every change
const { next, why } = hands.use(id) // keep `next` in the model, show `why`
```

The worked example is the battery backup in the warehouse: `web/src/cases/warehouse/upsItems.ts`.

## Next

- Move the hall's drive swap and cage power job onto Hands, then join them into one long shift.
- Take up the security thread's shared world and consequence rules: hand actions change that world and nothing else.
