# Veyra Labs

**Practice Linux and Windows Server troubleshooting and security investigation on your own computer.** You get a
ticket, investigate a broken server in a real terminal, fix it and explain it. Then the machine itself is checked, including for anything
you broke along the way. Your results build a skill profile that stays with you.

Part of the V Suite by Vylera: Veyra Labs, [Veyra](https://github.com/vylera/Veyra), [Vyko SDK](https://github.com/vylera/vyko-sdk) and
[Vyko Lang](https://github.com/vylera/vyko-lang).

![A broken service in the terminal, with the ticket beside it and the lab partner helping](docs/screenshots/lab-partner.png)

**Latest release: [Veyra Labs 0.4.0](https://github.com/vylera/veyra-labs/releases/tag/v0.4.0)** (early pre-release).

- **Windows:** download `VeyraLabs-0.4.0-win-x64.zip`, unzip it and double-click `Start Veyra Labs.cmd`.
- **Linux (x64, less tested):** download `VeyraLabs-0.4.0-linux-x64.tar.gz`, unpack it and run `./VeyraLabs.Api`, then
  open <http://localhost:5180>. It has only been run under WSL, with the simulated server.

New in 0.4.0: Rocky Linux; asking your AI model for a lab; walkthroughs and guided rooms; questions for the people behind a
ticket; more lessons, questions and SOC work; and a notice when a new version is out.
[CHANGELOG.md](CHANGELOG.md) has the full list.

No VM, account or cloud service is needed to start. Veyra Labs comes with a simulated Ubuntu server, and can also use
disposable VMware VMs and a local AI model in [LM Studio](https://lmstudio.ai).

## Run from source

You need Windows, [Git](https://git-scm.com), the [.NET 11 SDK](https://dotnet.microsoft.com/download) and
[Node.js 22+](https://nodejs.org). Veyra Labs builds against [Veyra](https://github.com/vylera/Veyra), so clone
the two side by side. The second command picks the
version of Veyra that this version of Veyra Labs was built and tested with:

```powershell
git clone https://github.com/vylera/Veyra
git -C Veyra checkout ad6c041
git clone https://github.com/vylera/veyra-labs
cd veyra-labs
.\start.ps1
```

It opens <http://localhost:5180> in your browser (`-NoBrowser` turns that off). The simulated server has a limited set
of commands; type `help` in its terminal.

## What you can do

| | |
| --- | --- |
| **Problems** | 49 Linux tickets about web services, networking, user accounts, shared folders, processes, backups and more, 15 for Windows Server and 9 for Rocky Linux |
| **Questions** | Over 500 built-in review questions for Linux, security, Windows Server and Rocky Linux, scheduled to come back when you need them |
| **Projects** | 9 Linux build assignments, such as a nightly backup or a service that restarts itself, and 1 for Windows Server |
| **Learn** | 40 hand-written Linux and security lessons, 22 Windows Server lessons and 9 for Rocky Linux, each with a knowledge check, and rooms that work through one topic |
| **SOC** | An alert queue and 21 investigations over simulated logs |
| **Lab partner** | A local model that helps you think it through |

### Fix it, then have it checked

The score comes from checks on the machine, not from a model reading your answer. Side effects count: opening a file
to everyone may bring a service back, but it loses you points.

![A solved ticket scoring 100, with each check listed](docs/screenshots/solved.png)

### Pick up where you left off

![The Today page: work in progress, level, achievements and a suggested lesson](docs/screenshots/today.png)

![The list of tickets, with search and filters](docs/screenshots/problems.png)

### Work a SOC shift

Alerts from several made-up companies land in one queue. Search their logs, close or escalate each alert, and report
on what was real.

![An alert queue beside the log records of one company](docs/screenshots/soc-shift.png)

### Learn and track your skills

![A lesson on file permissions, with a model to try, in the Paper theme](docs/screenshots/lesson.png)

![Skill levels built from lessons, problems and questions](docs/screenshots/skills.png)

There are several light and dark themes under **Settings, Appearance**.

## Status

Veyra Labs is an early build. On real VMs, only Ubuntu Server has been run. [PROGRESS.md](PROGRESS.md) records what is
verified and what is not.

## Local AI (optional)

Start the local server in LM Studio, then open **Settings** and press **Test and list models**.
After you submit a problem you can have your explanation graded and ask the tutor follow-up
questions. The model's grade is advice: the score comes only from checks on the machine, and the
tutor is unavailable until you submit, so it cannot give the answer away.

While a problem is open you can ask the **lab partner** (Ctrl+J) for help. It reads the ticket and your recent terminal
lines, and is not given the root cause or hints you have not opened.

Under **Models and memory**, Settings lists the models in LM Studio with Load and Unload buttons, a live reading of
graphics memory (NVIDIA only) and RAM, and a warning when a model is unlikely to fit.

Beside it, **active VMs** shows how many lab VMs are on. From there you can start or shut down a VM, or experiment on
it freely: in a scratch container of its own where the VM supports containers, so open problems are not disturbed.
Under **Settings, Advanced** you can have idle VMs shut down after a time you choose (off by default, with a warning
first).

**Activity**, at the top right, shows what is running in the background (downloads, VM creation, snapshots, model
loading, AI requests), with sizes and where files go, and what finished or failed. It can also send a desktop
notification when slow work ends.

## Finding a problem

**Problems** covers a small web service, a team's shared folder and a nightly backup job.
Search in plain words ("a short one about backups I have not solved"): your local model picks the matches, and without
one the search matches words. Filter by difficulty, time and command, and filter **History** by when you did them.
Commands are listed by kind of problem, so a filter does not give the fault away.

Each problem lists the broad skills it can use before you start. After you submit, **Skills learned** shows what you
practised, how each skill level moved and what is worth remembering.

## Learn

**Learn** has short Linux lessons with commands to step through, small models to try and a knowledge check, each leading
into matching problems, projects and questions. They are written by hand and need no model. The lab partner can see the
lesson you are reading, and can teach other topics with your model, which may get facts wrong.

## Make your own exercises

Open **Create** and describe what you want to practice. The local model picks from the faults the lab knows how to
make and undo, writes the ticket, and you refine it in the same session. The application builds the operations, checks
and answer key itself, and proves on the simulated server that the draft breaks and can be fixed. Add it to
**Problems** to play it, simulated or on a real VM.

With LM Studio, Veyra Labs asks what the chosen model can do. Attaching a picture and switching thinking off are only
offered when the model reports them.

## Add your own

Write your problems, projects, questions, lessons and API addresses in
[`MyContent.cs`](src/VeyraLabs.Api/Mine/MyContent.cs), which starts with examples. Type `Do.` to see the ways to break
the practice server and `Expect.` to see what you can check. Then check your work and restart:

```powershell
dotnet test tests/VeyraLabs.Tests
```

## SOC

Everything about security work is under **SOC**. It runs on simulated Windows and network logs, so it needs no VM.

A **shift** puts alerts from several simulated companies in one queue. Some are intrusions and some only look like one.
You search each company's logs, close or escalate each alert, build a timeline and write a short incident report.
Veyra Labs raises the alerts with its own rules over Veyra's records; whether each one is real, and what the report has
to say, comes from Veyra's facts about the incident.

**Shift settings** choose how many companies, how many of them are under attack, how hard the cases are, the longest
queue, which cases can be drawn, and whether there are hints, guidance and AI help. A shift with fewer than four
companies earns less XP and counts for less toward your skills.

With a model loaded you can ask it to explain a log record or an alert rule, review your handover, or set a shift up
from a description and write its opening. It is not told the answers, and it can be wrong. It does not write cases.

An **investigation** is one company's logs with questions to answer. Answers are compared with the generator's own
record of what happened, not judged by a model, and the result counts toward your skills and history.

`Veyra.Labs` is the practice server, the ways it breaks and the tests of its state; `Veyra.Application` generates the
investigation logs. The exercises, hints, grading and everything that runs a VM stay here. If your Veyra checkout is
not beside this one, set the `VeyraRoot` MSBuild property.

More investigations are folders under `src/VeyraLabs.Api/Investigations/Scenarios`; see the README there.

## Use a real VM

Needs VMware Workstation, the Windows OpenSSH client, and a Linux VM you can afford to reset.

**Which distributions.** Any that runs systemd and has Python 3.7 or newer. The setup script installs what is
missing with `apt`, `dnf`, `yum`, `zypper` or `pacman`; with another package manager it lists the packages to
install by hand. Distributions without systemd (Alpine, Void, Devuan) and NixOS are not supported. Only Ubuntu
Server has been run on a real VM. The simulated server imitates Ubuntu, and automatic VM creation makes Ubuntu.

1. In **Settings**, generate the lab SSH key. It is separate from your own keys.
2. Install the VM with **OpenSSH server** and a NAT adapter. 2 vCPUs, 4 GB RAM and a 30 GB disk are plenty.
   From Windows, `ssh` into it, then run the download command and the `sudo bash` command that Settings shows.
   The script (`deploy/lab-vm-setup.sh`) creates a `veyralab` user with passwordless sudo, so use a disposable VM only.
3. Power off, set the VM's network adapter to **Host-only**, turn shared folders off, and power on.
4. In Settings, pick the VM from the list (or give its `.vmx` path), check safety, **Detect** or type its IP address, and register.
5. Create the baseline snapshot. Veyra Labs shuts the VM down for it and starts it again, because saving a running VM's memory can take many minutes.

**Containers.** With `systemd-nspawn` in the VM (the `systemd-container` package on most distributions), each problem runs in its own
`systemd-nspawn` container (`deploy/lab-box.sh`): its own files, services and loopback network on a
shared copy of the VM's system. Several problems can be open at once, they save themselves, and the VM
is not changed, so no restore is needed. The setup script installs the package. Without it, a problem
uses the whole VM. Containers share the VM's kernel, so they are not a security boundary. Restoring the
VM removes any open containers.

Veyra Labs refuses bridged or NAT adapters and shared folders. Before every change it confirms the
machine is the registered VM (SSH host key, network adapter address, machine id and a marker file),
and it asks for your approval before preparing or restoring. Restore uses VMware snapshots, so it
works even when the guest is badly broken. Veyra Labs never deletes snapshots.

## Windows Server

Five problems (services, NTFS permissions, the firewall, a local account and a scheduled task), each with a lesson.
**They need your own Windows Server VM**: the built-in simulator only imitates Linux. Nothing from Microsoft is
included. Microsoft offers a free 180-day [evaluation of Windows Server](https://www.microsoft.com/en-us/evalcenter/evaluate-windows-server-2025),
which has to be activated over the internet in its first 10 days.

1. Choose **Windows Server** from the system menu at the top, and generate the lab SSH key in **Settings**.
2. Create a VM with a NAT adapter and install Windows Server (Server Core is enough: 2 vCPUs, 4 GB RAM, 60 GB disk).
3. Inside it, in PowerShell as Administrator, run the two commands that Settings shows. The script
   (`deploy/lab-vm-setup.ps1`) turns on OpenSSH, creates a `veyralab` administrator that signs in with the lab key,
   and marks the VM as a lab. Use a disposable VM only.
4. Shut it down, set the adapter to **Host-only**, power it on, then register it and create the baseline snapshot.

A Windows problem uses the whole VM, so one can be open at a time and **Restore** reverts it to the snapshot.
There are no containers, automatic VM creation, projects or AI-written problems for Windows yet.

## Let the AI create a VM

In **Settings**, switch on **Automatic VMs**, download Ubuntu's server image once (about 775 MB) and describe what
the VM is for. The local model chooses its size, packages, extra accounts and folders; without a model the feature
is unavailable. The app builds it, sets it up on NAT, moves it to host-only, registers it and takes its baseline.

The app, not the model, holds each VM to your limits: 4 GB or 15% of memory (whichever is larger) stays free once
it is running, and 50 GB or 10% of the drive once its disk is full. Change the numbers under **Settings → Advanced**.
A VM that would break one is only created if you confirm a warning, and one that cannot fit is refused. VMs stay
small unless plenty is free, packages come from a fixed list, and the model writes no commands.

## Native build (optional)

Veyra Labs compiles with .NET Native AOT into a native program that needs no .NET runtime to run. Building it needs
the C++ build tools (Visual Studio's "Desktop development with C++" workload).

```powershell
npm --prefix web ci; npm --prefix web run build
dotnet publish src/VeyraLabs.Api -c Release -o publish
```

Run it from inside that folder, where it finds the web pages:

```powershell
cd publish; .\VeyraLabs.Api.exe --urls=http://localhost:5180 --OpenBrowser=true
```

For a single program file with everything inside (web app, scenarios and SQLite), build the web app first, then:

```powershell
dotnet publish src/VeyraLabs.Api -c Release -p:SingleFile=true -o publish-single
```

The Linux (x64) download is compiled ahead of time too, which has to happen on Linux (WSL will do). With the .NET 11
SDK, clang and zlib1g-dev installed, build the web app, then run this to get the archive in `publish-linux`:

```bash
deploy/package-linux.sh
```

The program needs glibc 2.34 or newer (Ubuntu 22.04, Debian 12, RHEL 9 or later).

Publishing adds entries to the `packages.lock.json` files in the Veyra folder beside this one. Discard them with
`git -C ../Veyra restore "*packages.lock.json"`.

On Linux, `chmod +x VeyraLabs.Api`, run it and open http://localhost:5180. Under Ubuntu on WSL the pages load, problems on
the simulated server can be solved in the terminal and are graded, and an investigation opens. Lab VMs, lab terminals,
containers and a Linux desktop without Windows have not been tried.

`start.ps1` and `dotnet run` still use the ordinary runtime, but reflection-based JSON is off there too: every type
the API sends or receives has to be listed in a `JsonSerializerContext`. In the native build, connecting to a lab VM over SSH,
its read-only checks, starting and shutting it down, lab terminals and problems in containers have been run. Automatic
VM creation has not.

## License and credits

Veyra Labs is under the [MIT License](LICENSE), except `src/VeyraLabs.Api/Questions/commands.txt`, which adapts
[tldr-pages](https://github.com/tldr-pages/tldr) and stays under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Port questions use the IANA port registry, review scheduling
follows py-fsrs, and investigations use MITRE ATT&CK technique names, (c) The MITRE Corporation.
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) has these and the fonts and packages, with their terms.

## Security

Veyra Labs is a single-user tool for your own computer.

- It listens on `localhost` only and has no sign-in. Do not expose it with port forwarding or a reverse proxy.
- Lab VMs should be disposable: the lab user has passwordless sudo, and exercises deliberately break things.
- Use **NAT** while installing a VM and **Host-only** for exercises. Avoid Bridged, which puts the VM on your
  home network. Host-only still lets the VM reach services on your computer that listen on that network.
- The lab SSH key has no passphrase. Do not use it for anything else.
- History, explanations and any AI API key are stored unencrypted in the data folder. Settings, Advanced, Delete data can remove them.
- A remote AI endpoint receives your explanations and questions. Do not type real passwords or secrets into them.
- The setup script gives whoever holds the lab key root access to that VM. Read it before you run it.

## Develop

New here? [CONTRIBUTING.md](CONTRIBUTING.md) goes from opening Visual Studio to your first change.

The look and behaviour of the interface, and the reasons for them, are in [DESIGN.md](DESIGN.md).

```powershell
dotnet test
```

```powershell
dotnet run --project src/VeyraLabs.Api
```

```powershell
npm --prefix web run dev
```

The interface tests start their own server on port 5182 with an empty data folder, and use Edge on Windows.
They do not touch a copy of Veyra Labs that is running.

```powershell
npm --prefix web run e2e
```

The dev web server on <http://localhost:5173> forwards API calls to the backend.
Data lives in `%LOCALAPPDATA%\VeyraLabs`; set `VEYRALABS_DATA` to use another folder.

Built-in exercises are JSON files in `src/VeyraLabs.Api/Exercises/Content`; made ones are stored in the database in
the same format. Both can only use the operations and checks listed in Veyra's `src/Veyra.Labs/Environments`; there are no
free-form scripts.
