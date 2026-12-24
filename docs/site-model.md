# The shared site model

The three 3D places (warehouse, clinic, security operations room) share one simulation of a site's infrastructure, in
`web/src/site/`.

## Why it is in the browser and not in Veyra
Veyra simulates two related things. `Veyra.Core` generates the records of a fixed small business for investigations:
its world is internal, does not change while you work, and has no switches, cables, VLANs or DHCP. `Veyra.Labs` has
a simulated Linux shell for one machine and reads nftables rules. Neither holds the changing state of a site network,
so reusing them would mean writing a new stateful network engine in C#, an API for it and a round trip for every cable
and command, while the 3D places now run with no backend. The first version is therefore one TypeScript module of
plain data and pure functions. The data is JSON and grading only reads it, so it can move into Veyra later if the
server ever needs to judge it. Real Windows and Linux work stays on Veyra's real machines; this model is only for what
we cannot run for real, and the pages say that it is simulated.

## Files
| File | Holds |
|---|---|
| `model.ts` | The `Site` type and every change and question: cables, switch, addresses, DHCP, DNS, reachability, firewall, computers, accounts, shares, detection rules, events |
| `scenario.ts` | `Scenario` and `grade` |
| `warehouse.ts` | The warehouse as it should be, and checks its jobs share |
| `scenarios/*.ts` | One job each |

## A scenario
`site()` returns the place's usual site with the starting changes made. `tasks` are checks on the resulting state.
`night(site)`, when present, adds what the attacker or the staff did next to the event log; a task can then judge the
site that `night` returns. Commands and clicks are never graded.

## Plugging in
- A place without a switch gives each device a `vlan` and leaves it out of `cables`.
- **Clinic:** `accounts` (with groups), `shares` with `access(site, user, share)`, `printers`, and services on devices.
  Add the changes it needs beside `setAccount`.
- **Security room:** `block`, `setForward`, `drop(site, source)`, `endSession`, `setService`, `setProcess`,
  `removeFile`, `setAccount`, `rules` with `alerts(rule, site.events)`, and `record` for the night.
- A place's own command line (the warehouse's is a switch console) turns typed lines into these calls.
- Add a field or a function when a scenario needs it, not before.

Added for the clinic: `Share.folder` and the `full` right, account `expires`, `password` and `mustChange`, a computer's
`drives` and `printer`, `addAccount`, `removeAccount`, `setShare`, `setDevice`, `expired`, and `Task.safety`.
`access` now also counts the account's own name, Everyone and the folder.

## Doors, badges and cameras (`physical.ts`)
Set `site.premises` to use them. `swipe(site, door, badge)` says whether a door opens and logs `door-open` or
`door-denied`; `setBadge` revokes or issues and logs it; `footage(site, camera, from, to)` replays a camera from the
movements in its view and lists the stretches it has nothing for. A camera is a device, so its port decides whether it
is online. The 3D reader, camera and sliding door are in `web/src/cases/fittings.ts`.
