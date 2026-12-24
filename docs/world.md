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

Open remote desktop to one home address. Open to everyone: scans, guesses, a complaint about a slow server, a break-in
about five minutes after the first sign, files sent out, the log cleared, everything gone about nine minutes in (the seed
varies both). Left closed: the colleague calls. The log also holds ordinary sign-ins, port sweeps and wrong names tried,
so reading it takes judgement.

Once somebody is in, the player can end the session, disable the account, change its password, keep a copy of the log
(`wevtutil epl Security <file>`) and isolate the server, which stops everything at once but also stops everybody's work.
A break-in thrown out before the end reads "Contained". The shift can be ended at any time, which plays twenty more
minutes at once. After a bad ending the player can go back to the last moment when no stranger could get in.

## People

`dialogue.ts` holds five people's lines and sixteen calls, written from the project's dialogue file and edited to agree
with this world. `people.ts` picks a line by the situation and by trust; answers move trust and can teach facts; each
person has one thing they tell only when trusted. Calls are ordinary rules. One left unanswered for a minute costs trust.

## The second: the server that calls out (`/secops?job=beacon`)

`beacon.ts`. Somebody is already on the server, through a port opened "for two weeks".
Nothing moves for about a quarter of an hour unless the player half-does something: stopping only the program, blocking
one address or closing one thing tips them off, and they add a task, sometimes an account, sign back in and send files
out. Cutting the server off stops all of it. Clean-up is by hand and console: network lead, a blank disk into the server
and then the evidence locker, a backup looked through before it is restored (the seed may spoil the Sunday one). Elena
asks whether it was Marcus, and the answer moves his trust. It ends with three statements to the partners, each needing
evidence. `legacy.ts` saves what was left open and who trusts whom, for a later scenario; nothing reads it yet.

All three ways in exist (the open port with a guessed password, the emailed password, the contractor’s account): the
firm has all three weak spots in every game and the seed picks which was used. Papers show a weak spot exists; only the
log shows it was used, so a statement needs both. There are ten endings. The words are in `callsOutText.ts`, written from
the project’s text file.

## Not done

- Nobody walks in or moves; Elena and J. Morgan are spoken to where they sit, the rest by phone.
- Lines for promises and warnings (`playerWarnedMe`, `playerKeptPromise`, `playerBrokePromise`) are not used.
- The warehouse incident in the security room does not use the world.
- Veyra's simulated servers do not report to it.
- Time only passes while the room is open and its tab is in front.
