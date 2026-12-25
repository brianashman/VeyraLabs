# What is simulated, and by whom

**Veyra** is the engine in `../Veyra` (C#). **Veyra Labs** is this app (C# server in `src/`, React in `web/`).
This describes version 0.5.0.

## In short

| Who | Simulates |
| --- | --- |
| **Veyra** | A practice Linux server, and the logs of companies where something did or did not happen |
| **Veyra Labs, server** | What happens to the office racks, one two-system break-in, alerts, rules and drills |
| **Veyra Labs, browser** | Lesson models, and the 3D places' sites: network, power, doors, hardware, people |
| **Nobody** | Real VMs. They are real Ubuntu, Rocky Linux or Windows Server in VMware |

## The app

Paths starting `Veyra.` are in `../Veyra/src`. Other paths are in this repository.

| Thing | Who | Code | How real |
| --- | --- | --- | --- |
| Ubuntu server: files, owners, modes, services, accounts, disks, firewall, shell | Veyra | `Veyra.Labs/Simulated` | **Simplified.** One machine in memory with a limited set of commands |
| Faults in problems | Both | `Veyra.Labs/Environments` (the approved operations and checks), `src/VeyraLabs.Api/Exercises` (tickets, which faults) | Linux problems use the same operations and checks on the simulator and on a VM. Windows ones run on a VM only |
| Windows logs, DNS and firewall records of a small company, with its staff and any intruder | Veyra | `Veyra.Core`, `Veyra.Application/Investigations`, `content/packs` in Veyra | **Simulated records.** No machines behind them, and they do not change while you work |
| Linux server investigations (SSH, sudo and service logs) | Veyra | `Veyra.Application/Linux` | Simulated records. Some message formats are unchecked (noted in the file) |
| Extra investigation scenarios | Veyra Labs writes them, Veyra runs them | `src/VeyraLabs.Api/Investigations/Scenarios` | As above |
| Break-in across Linux and Windows | **Veyra Labs** | `Investigations/TwoServers.cs` | Its own record generator, not Veyra's |
| Days of activity for rule tuning | Veyra | `Veyra.Application/Detections` | Simulated records |
| SOC alerts and detection rules | Veyra Labs | `src/VeyraLabs.Api/Soc` | Real rules over simulated records. Veyra knows what really happened |
| Office racks: power button, restart, second ticket, a server cut off from its database | Veyra Labs, acting on Veyra's simulator | `Services/Consequences.cs`, `Services/Attempts.cs` | **Simplified.** The cut-off is a flag, not a network |
| Wren House Operations Room: rooms, weather, other equipment, and the picture on Today | Nobody | `web/src/night`, `web/src/office2d` | **Only shown.** The five real racks show their simulated server's state |
| People behind a ticket | Neither | `Services/People.cs`, `Exercises/People.json` | **Scripted answers.** A local model only picks which question was meant |
| Lesson models (permissions, services, name lookup, ports) | Veyra Labs, browser | `web/src/components/Demos.tsx` | A few rules each. Nothing runs |
| Subnet, name and traffic drills | Veyra Labs | `src/VeyraLabs.Api/Drills` | **Made-up command output** to read |

## The 3D places

Paths are under `web/src` unless the row says Veyra.

| Thing | Who | Code | How real |
| --- | --- | --- | --- |
| A site: cables, switch and VLANs, DHCP, DNS, reachability, firewall, accounts, shares, printers, event log | Veyra Labs, browser | `site/model.ts` | **Simplified.** Plain data and rules, no packets |
| Switch, firewall and server consoles | Veyra Labs, browser | `cases/warehouse/cli.ts`, `secops/sim.ts` | A small set of typed commands that change the site |
| Mains, battery backup, two power feeds | Veyra Labs, browser | `site/power.ts`, `site/feed.ts` | On, off and tripped. No electrical model |
| Drives, rebuilds, the night shift | Veyra Labs, browser | `site/hall.ts`, `site/night.ts` | Scripted clocks and states |
| Doors, badges, cameras | Veyra Labs, browser | `site/physical.ts` | A recording is a list of movements, not video |
| A world that moves on: attacker, timing, consequences | Veyra Labs, browser | `world/` | **Rules and a seed.** Time passes only while the room is open |
| People: trust, calls, what they remember | Veyra Labs, browser | `world/people.ts`, `world/dialogue.ts`, `places/talk.ts` | **Written lines** chosen by the situation. No AI |
| Walking, hands, rooms, the picture on a screen across the room | Veyra Labs, browser | `places/`, `cases/`, `screens/` | **Only shown** |
| Rocky Linux server with firewalld (one job in Wren House Lower Ground) | **Veyra** | `Veyra.Labs/Simulated/SimRocky.cs` | Simplified, like the Ubuntu one |

Which place uses what:

| Place | What is behind it |
| --- | --- |
| Clinic, warehouse | The browser site model, judged in the browser. The clinic then offers a similar problem on a real VM |
| Security room: remote access, server that calls out | The browser site model and world |
| Security room: box in the loading bay | **Both:** Veyra's logs (`the-whole-break-in`, fixed seed) plus browser doors, cameras and consoles |
| Tidewater Colocation | Ticket jobs use Veyra's simulated Ubuntu. The drive and night shift jobs are browser only |
| Wren House Lower Ground | Ticket jobs on a real Rocky VM. The firewall one can also use Veyra's simulator |

## The two desktops

One shared desktop (`web/src/screens/os/Shell.tsx`) has a Windows look and a Linux look. See
[terminal-and-desktop.md](terminal-and-desktop.md).

| Desktop | Where | What is behind it | How real |
| --- | --- | --- | --- |
| Linux, on a problem | The **Desktop** button on a Linux problem that runs on the simulator | The same simulated server as the terminal, through `Services/DeskApi.cs` and Veyra's `SimDesk.cs`. A change is a command run as you | **Simplified.** It can do nothing the terminal could not |
| Windows, the clinic's file server | The account job in the clinic | The browser site model, the same one the room and its PowerShell read | **Simulated** in the page. It is not Windows |
| A computer in a 3D place | Consoles, log readers and laptops | Whatever that place runs on (see above) | A real shell only where the job has a real or simulated server behind it |

Notes, Music and the two games (Bad Sectors and Cable Run) are ordinary programs in the app and simulate nothing.

## What is real

- **VMs.** `src/VeyraLabs.Api/Labs/Vmware` runs them. A problem breaks a real system and checks read it back.
  Containers inside a Linux VM are real too, but share its kernel.
- **Grading** reads the machine or the site's final state, never the commands typed. Investigation answers are compared
  with the generator's record.
- **A local AI model**, if you set one up, explains and suggests. It simulates nothing and never writes an answer key.

## How the two connect

Veyra Labs builds against a Veyra folder beside it. There is no network service between them.

| Through | Used for |
| --- | --- |
| `Veyra.Labs` (`ILab`, `SimulatedLab`) | The simulated server, and the operations and checks for every system |
| `Veyra.Application` | Investigation logs and tuning days. `Investigations/VeyraAdapter.cs` is the only file that calls the generator |

The browser site model is separate. It does not read or change Veyra's simulators or the VMs, and they do not report to
it. [site-model.md](site-model.md) says why.

## Not simulated

- A network of simulated machines talking to each other: packets, routing between real hosts, latency.
- Windows Server itself. Windows problems need a VM; the clinic's PowerShell only changes the site model.
- A Rocky Linux server, apart from one firewalld problem.
- Real booting, a kernel or disk hardware. The simulated server only imitates what its commands report.
- Active Directory as such. The security room has a flat list of accounts with similar commands.
- Logs that react to what you do in an investigation. They are written before you start.
- Linux records in SOC alert shifts.
- Cloud services, mail servers, databases as products.
- People who decide for themselves. All dialogue is written in advance.
- A real machine feeding the 3D world. `outside()` in `world/engine.ts` could take one, but only the
  rooms' own consoles and objects call it.
