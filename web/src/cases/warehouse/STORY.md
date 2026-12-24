# Kestrel Freight warehouse: two networking jobs

The player does the technical work: moves patch leads at the cabinet, configures the switch from the laptop beside it,
addresses devices and tests the result. The notes in the building are reference, not the game.

## Job 1: Morning outage
Tuesday 07:40. Labels will not print and the loading-bay scanners are dead. An electrician fitted a camera the evening
before and put the leads back "by colour" and from an out-of-date port map.

| Lead | Left on | Effect | A fix |
|---|---|---|---|
| Scanner access point | port 6 (shut down) | No scanners | `no shutdown` on port 6, or move it to a stock port |
| New camera | port 3 (stock) | Camera on the stock network | Port 9 or 10 |
| Label printer | port 7 (guest) | No labels | Port 4 or 5 |
| Guest Wi-Fi | port 4 (stock) | Visitors can reach the stock server | Port 7 or 8 |

The configuration must be saved.

## Job 2: Build packing bench 2
A new printer, scanner access point and camera, from panel sockets A8 to A10.

- Cable each to a switch port.
- Ports: access mode, printer and access point on VLAN 10 (STOCK), camera on VLAN 30 (CAMERAS), up.
- Static addresses in .20 to .99, mask 255.255.255.0, gateway .1, with no duplicates.
- Port security on the three new ports, every unused port shut, guest Wi-Fi kept apart, configuration saved.

## The switch console
A small part of an IOS-like command line: `enable`, `configure terminal`, `interface` and `interface range`, `vlan`,
`name`, `switchport mode`, `switchport access vlan`, `switchport port-security` (and sticky), `shutdown`,
`description`, `show` (interfaces status, vlan brief, mac address-table, port-security, running-config,
startup-config), `write memory`, `reload`. `?` lists what each mode takes. Short forms work.

Port security remembers the first device on a port and shuts the port if a different one appears. `shutdown` then
`no shutdown` clears it. `reload` drops whatever was not saved.

## What is simulated
Everything on the network. Veyra has no engine for switches, so the switch, its commands and the devices are a model in
the browser (`web/src/site/`, `cli.ts`; see `docs/site-model.md`). Grading reads the state of that model, so any arrangement that works passes. No real
machine is involved.

## Job three: the cabinet that goes dark

The battery in the comms room backup is worn out, so every dip in the mains drops the switch and the stock server.
The clean order: save the switch configuration (the camera moved to port 10 this morning and was not saved), shut the
server down, switch the switch off, turn the output off, swap the battery, then bring output, switch and server back.
Graded from the site: the end state, that the switch never lost power while on, and that the server was shut down first.
The model is `site/power.ts` and the job `site/scenarios/warehouse-power.ts`.

## The mornings on a clock

`web/src/site/morning.ts` runs 07:40 to the lorry at 08:30, at four seconds of morning to one real second. It only
reads the network. The words are in `web/src/site/morning-texts.json`; calls ring only while what they say is true,
and a request costs its minutes. Three ways the cabinet is found: the electrician's visit, the overnight double
swap, and the loose uplink. A new one is a line in `site()` and a title in `WarehousePage.tsx`.
