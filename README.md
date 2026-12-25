# Veyra Labs

![A basement server room with racks on both sides under amber lamps](docs/media/opening.jpg)

**Break and fix servers and networks in places you can walk through, on your own computer.**

Veyra Labs is a hands-on IT and security training platform. You get something that is not working, find out why, and
put it right. Then what you did is checked, including for anything you broke on the way.

**[Download for Windows](#start-in-a-few-minutes)** · [Linux](#start-in-a-few-minutes) ·
[Run from source](#run-from-source) · [What is simulated](docs/what-is-simulated.md)

It is for people learning IT support, system administration, networking or security. You practice reading the evidence,
finding the cause and proving the fix, on problems you can try again. It is practice, not a certificate.

## Small and quick

The Windows download is **about 24 MB**. It is one program, and there is nothing else to install. The six 3D places, the
music and the simulated servers are all in it. It opens in your web browser. The app itself uses
about 35 MB of memory at start and 50 to 80 MB in use, not counting your browser.

The first page answers in under a second. On our test PC, with an RTX 4070 Ti SUPER graphics card at 1920x1080, most
places are ready in about 3 seconds and Tidewater Colocation, the largest, in about 4. Every room, object and person in
3D is built in code, so there are no model files.

## One job, from the first sign to the fix

It is 07:40 in a warehouse. No parcel labels print and the scanners are offline. The lorry leaves at 08:30.

![The warehouse job in four pictures: a waiting loading bay, a red status board, a green board, a forklift at work](docs/media/warehouse-job.webp)

You walk the building, look at what is there, ask the people and try things on the equipment. When it works, you see it.

| Before | After |
| :---: | :---: |
| <img src="docs/media/board-before.jpg" alt="The bay board: printer offline, scanners offline, nothing labeled" width="420"> | <img src="docs/media/board-after.jpg" alt="The bay board: printer OK, scanners OK, 42 of 42 labeled" width="420"> |

The job checks the result, not the commands you typed. A quick fix that leaves something open counts against you.

## What you do has consequences

In the security room, time moves on while you work. A weak spot you leave open can be used, people remember how you
treated them, and a report at the end explains what happened.

## Six places

<table>
<tr>
<td align="center" width="50%"><img src="docs/media/warehouse.jpg" alt="A loading bay with shelving and a status board" width="420"><br><b>The warehouse</b><br>Patch leads and a switch console. Simulated.</td>
<td align="center" width="50%"><img src="docs/media/clinic.jpg" alt="A clinic reception with a member of staff at the desk" width="420"><br><b>The clinic</b><br>A share, a locked account, a new starter. Simulated, or your own VM.</td>
</tr>
<tr>
<td align="center" width="50%"><img src="docs/media/security.jpg" alt="A dark office at night, rain on the windows and an empty evidence board" width="420"><br><b>The security room</b><br>Read the logs, find how someone got in, shut them out.</td>
<td align="center" width="50%"><img src="docs/media/office.jpg" alt="A server room behind glass beside a night office" width="420"><br><b>Wren House Operations Room</b><br>The night shift: walk the floor and work the tickets.</td>
</tr>
<tr>
<td align="center" width="50%"><img src="docs/media/hall.jpg" alt="The glass entrance to a server floor, with aisles of racks behind it" width="420"><br><b>Tidewater Colocation</b><br>Ubuntu servers with something wrong, and a failed drive to swap.</td>
<td align="center" width="50%"><img src="docs/media/basement.jpg" alt="A small brick server room under warm lamps" width="420"><br><b>Wren House Lower Ground</b><br>Rocky Linux. Two of its three jobs need your own Rocky VM.</td>
</tr>
</table>

You walk the places in first person, with a mouse and keyboard. They ask more of your computer than the rest of the
app. If they feel slow, lower the picture quality under **Settings**.

## At the desk

A ticket tells you what someone noticed and gives you a server to work on, from a terminal. What you do is checked on
the machine afterward.

![A ticket beside a terminal on a simulated server](docs/media/ticket.jpg)

In **SOC**, alerts from made-up companies land in one queue. Search their logs, close or escalate each alert, and
report what was real.

![An alert queue beside the log records of one company](docs/media/soc.jpg)

**Learn** has lessons with commands to step through, things to try and a short check at the end.

<img src="docs/media/lesson.jpg" alt="A file permissions model with switches for who may read, write and run" width="640">

A Linux problem that runs on the simulator can also be worked on a desktop, with files, services, logs and terminals
on the same machine. In Settings you choose which tabs show, and their order.

![A Linux desktop with a terminal and a file manager open](docs/media/desktop.jpg)

In all there are 73 tickets, 12 build projects, 73 lessons, over 500 review questions and 21 investigations, for Linux,
Windows Server, Rocky Linux and security. A model on your own computer can help you think, if you want one.
The [guide](docs/guide.md) covers each part.

## Start in a few minutes

Veyra Labs 0.5.0 is an early pre-release. You need no account, virtual machine or cloud service to start.

1. **Windows:** download `VeyraLabs-0.5.0-win-x64.zip` from the
   [latest release](https://github.com/vylera/veyra-labs/releases/tag/v0.5.0), unzip it and double-click
   `Start Veyra Labs.cmd`.
   **Linux (x64, preview):** download `VeyraLabs-0.5.0-linux-x64.tar.gz`, unpack it, run `./VeyraLabs.Api` and open
   <http://localhost:5180>. The interface has been tried on Ubuntu-based systems. The 3D places are untested on a real
   Linux PC.
2. Open **Places** and pick the warehouse, or open **Problems** and take a ticket.
3. Stuck? Each ticket has hints that you open one at a time.

**The 3D places are very demanding.** Use a powerful computer with a graphics card for them. The rest of the app is
light. In a virtual machine without a graphics card, the places are too slow to use.

## What is real and what is not

The places are simulations with simplified networks. The built-in server imitates Ubuntu and knows a limited set of
commands; type `help` in its terminal. Windows Server problems and some Rocky jobs need your own VM. On real VMs,
Ubuntu Server, Rocky Linux and Windows Server 2025 have been run. [What is simulated](docs/what-is-simulated.md) goes
through it piece by piece, and [PROGRESS.md](PROGRESS.md) records what is verified and what is not.

## Before you use it

- It is a single-user tool. It listens on your own computer only and has no sign-in, so do not expose it to a network.
- Use only disposable VMs. Exercises break things, and the lab key gives full control of the VM.
- Do not type real passwords or secrets into it, above all with an AI server on another machine.

[Security](docs/security.md) has the rest.

## Run from source

You need Windows, [Git](https://git-scm.com), the [.NET 11 SDK](https://dotnet.microsoft.com/download) and
[Node.js 22+](https://nodejs.org). Veyra Labs builds against [Veyra](https://github.com/vylera/Veyra), so clone
the two side by side. The second command picks the
version of Veyra that this version of Veyra Labs was built and tested with:

```powershell
git clone https://github.com/vylera/Veyra
git -C Veyra checkout 4287350
git clone https://github.com/vylera/veyra-labs
cd veyra-labs
.\start.ps1
```

It opens <http://localhost:5180> in your browser (`-NoBrowser` turns that off). The simulated server has a limited set
of commands; type `help` in its terminal.

[Building and developing](docs/running.md) covers the native build and the tests, and
[CONTRIBUTING.md](CONTRIBUTING.md) goes from opening Visual Studio to your first change.

## License and credits

Veyra and Veyra Labs were built with AI agents under Brian's direction.

Veyra Labs is under the [MIT License](LICENSE), except the music and one question file. The music in
`web/public/night/music` was made with Stable Audio and is under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/),
with [the credit named here](THIRD-PARTY-NOTICES.md#music). `src/VeyraLabs.Api/Questions/commands.txt` adapts
[tldr-pages](https://github.com/tldr-pages/tldr) and stays under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Port questions use the IANA port registry, review scheduling
follows py-fsrs, and investigations use MITRE ATT&CK technique names, (c) The MITRE Corporation.
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) has these and the fonts and packages, with their terms.

Veyra Labs is part of the V Suite by Vylera, with [Veyra](https://github.com/vylera/Veyra), [Vyko SDK](https://github.com/vylera/vyko-sdk) and
[Vyko Lang](https://github.com/vylera/vyko-lang).
