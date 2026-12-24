# Sounds of the 3D places

`web/src/places/madeSounds.js` holds every sound made in code, for all the places. `sound.ts` plays them:

- A place's `Scape.loops` go on from the moment the visitor first clicks. `loop(id, name, at, on)` starts and stops one.
- `made(name, at, level)` plays one once. `did(deed, at)` is the older way, by what was done.

Each sound's output gain in `calibratedGain` was measured once, by rendering it offline and setting the loudest
0.3 s to its level: about -23 dB for something done, -27 to -28 dB for something that goes on. Change a gain by
hand if it is wrong to the ear; nothing measures in the app.

Heard so far in the warehouse only. The clinic, basement and security room can use the same names.
