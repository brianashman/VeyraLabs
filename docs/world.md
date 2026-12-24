# The world that goes on

A place where time passes and people use what the player leaves open. The core is in `web/src/world` and knows nothing
about drawing or React.

- **One truth.** The shared site model (`docs/site-model.md`). Facts are read from it on every change and never kept
  beside it. Another source can report changes through `outside()`; that is where a real machine's facts would come in.
  Nothing does that yet: the rooms' consoles are the only source.
- **Rules are data.** `{ id, when: [facts], after: [low, high] seconds, chance?, again?, times?, then: effect }`. A
  `Book` holds a place's facts, effects and rules. `remote.ts` is the first one.
- **Seeds.** Every wait and chance comes from the seed, the rule's name and how often it has acted, so a seed replays.
- **The record.** Every line written has the entries that made it possible, so `chain()` can say how something came
  about, and whether the player's own action is at the start of it.

## Fairness rules, checked in `web/world-tests` over 300 seeds

- A careful player wins on every seed and nothing bad ever happens.
- Nothing harmful happens without at least two warnings and half a minute before it.
- Leaving a weak spot open costs marks even when nobody used it.
- Closing a port does not end a session that is already open.

Run them alone with `npx playwright test -c playwright.world.config.ts` in `web`. They need no browser or server.

## The first job: remote access (`/secops?job=access`)

Open remote desktop to one home address. Open to everyone: scans, guesses, a complaint about a slow server, a break-in,
files sent out, the log cleared. Left closed: the colleague calls. The shift can be ended at any time, which plays ten
more minutes at once and judges the result. After a bad ending the player can go back to the last moment when no
stranger could get in.

## Not done

- People's talk (branch `racks`, `places/talk.ts`) is not connected, and nobody walks in or moves.
- The other two incidents in the security room do not use the world.
- Veyra's simulated servers do not report to it.
- Time only passes while the room is open and its tab is in front.
