# Guide

Each part of Veyra Labs, and how to add real machines.

## Real VMs

Needs VMware Workstation, the Windows OpenSSH client, and a Linux VM you can afford to reset.

**Which distributions.** Any that runs systemd and has Python 3.7 or newer. The setup script installs what is
missing with `apt`, `dnf`, `yum`, `zypper` or `pacman`; with another package manager it lists the packages to
install by hand. Distributions without systemd (Alpine, Void, Devuan) and NixOS are not supported. Ubuntu Server and
Rocky Linux have been run on real VMs. The simulated server imitates Ubuntu, and automatic VM creation makes Ubuntu.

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

Fifteen problems, on services, NTFS permissions, the firewall, accounts, scheduled tasks and more, and two projects.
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
There are no containers, automatic VM creation or AI-written problems for Windows yet.

## Local AI (optional)

Start the local server in LM Studio, then open **Settings** and press **Test connection** under **Local AI server**.
You can also choose Unsloth, or another server that speaks the OpenAI format, such as Ollama.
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

## Let the AI create a VM

In **Settings**, switch on **Automatic VMs**, download Ubuntu's server image once (about 775 MB) and describe what
the VM is for. The local model chooses its size, packages, extra accounts and folders; without a model the feature
is unavailable. The app builds it, sets it up on NAT, moves it to host-only, registers it and takes its baseline.

The app, not the model, holds each VM to your limits: 4 GB or 15% of memory (whichever is larger) stays free once
it is running, and 50 GB or 10% of the drive once its disk is full. Change the numbers under **Settings → Advanced**.
A VM that would break one is only created if you confirm a warning, and one that cannot fit is refused. VMs stay
small unless plenty is free, packages come from a fixed list, and the model writes no commands.

## Finding a problem

**Problems** covers a small web service, a team's shared folder and a nightly backup job.
Search in plain words ("a short one about backups I have not solved"): your local model picks the matches, and without
one the search matches words. Filter by difficulty, time and command, and filter **History** by when you did them.
Commands are listed by kind of problem, so a filter does not give the fault away.

Each problem lists the broad skills it can use before you start. After you submit, **Skills learned** shows what you
practiced, how each skill level moved and what is worth remembering.

## Learn

**Learn** has short Linux lessons with commands to step through, small models to try and a knowledge check, each leading
into matching problems, projects and questions. They are written by hand and need no model. The lab partner can see the
lesson you are reading, and can teach other topics with your model, which may get facts wrong.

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

## Make your own exercises

Open **Create** and describe what you want to practice. The local model picks from the faults the lab knows how to
make and undo, writes the ticket, and you refine it in the same session. The application builds the operations, checks
and answer key itself, and proves on the simulated server that the draft breaks and can be fixed. Add it to
**Problems** to play it, simulated or on a real VM.

With LM Studio, Veyra Labs asks what the chosen model can do. Attaching a picture and switching thinking off are only
offered when the model reports them.

## Add your own

Write your problems, projects, questions, lessons and API addresses in
[`MyContent.cs`](../src/VeyraLabs.Api/Mine/MyContent.cs), which starts with examples. Type `Do.` to see the ways to break
the practice server and `Expect.` to see what you can check. Then check your work and restart:

```powershell
dotnet test tests/VeyraLabs.Tests
```
