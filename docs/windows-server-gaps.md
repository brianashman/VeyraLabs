# What stands in the way of Windows Server

Found by reading and searching the code on 2026-12-23, not by trying to add Windows. Sizes: **small** is a field or a
few edits in one or two files, **medium** is one focused piece of work, **large** is several.
Paths starting `Veyra/` are in the Veyra repository; the rest are under `src/VeyraLabs.Api/` or `web/src/`.

**Since this was written:** both "Do first" rows are done, and the VM commands, catalog and AI prompts take the system
from the content. See "Another operating system" in [adding-content.md](adding-content.md). The other rows still hold.

## Do first (everything else hangs on these)

| What is in the way | File | Size |
|---|---|---|
| Content does not say which system it is for. Exercises, lessons and questions have no such field, so lists cannot be filtered. | `Exercises/Definitions.cs`, `Learning/Lessons.cs`, `Questions/QuestionBank.cs` | small |
| The current system is a constant; it needs to be a saved preference that the server's lists follow. | `web/src/lib/systems.ts`, `components/SystemSwitch.tsx`, `Program.cs` | medium |

## Problems, checks and projects

| What is in the way | File | Size |
|---|---|---|
| Faults and checks are one catalog of Linux commands around one Linux service. Windows needs its own catalog beside it. | `Veyra/src/Veyra.Labs/Environments/Catalogs.cs`, `Families.cs`, `Network.cs`, `Units.cs`, `Specs.cs` | large |
| The built-in simulator imitates an Ubuntu shell only. Windows problems could start on real VMs only. | `Veyra/src/Veyra.Labs/Simulated/` | large (skip at first) |
| Fault families and their wording are Linux. | `Exercises/Families.cs`, `FamilyFaults.cs`, `Faults.cs` | large |
| Projects are built from Linux parts. | `Veyra/src/Veyra.Labs/Environments/Projects.cs`, `Ai/ProjectWriter.cs` | medium |
| Server status checks assume the Linux service. | `Services/ServerChecks.cs`, `Services/Attempts.cs` | small |

## Terminals and VMs

| What is in the way | File | Size |
|---|---|---|
| Lab commands run as `sudo -n`, `systemctl` and `bash -s` over SSH, and the lab marker is a path under `/etc`. These need an interface per system, with a PowerShell one. | `Labs/Vmware/VmwareLabs.cs` | large |
| Per-problem containers use systemd-nspawn. Windows would use the whole VM and a snapshot. | `Labs/Vmware/Boxes.cs`, `Sandbox.cs` | small (turn off for Windows) |
| The terminal itself is a byte stream and should carry PowerShell over OpenSSH. Untested. | `TerminalHub.cs`, `Labs/Vmware/Ssh.cs` | small |
| The setup script and guidance are for Linux. | `Labs/Vmware/`, `pages/SettingsPage.tsx` | medium |
| Creating VMs downloads Ubuntu's cloud image. Windows Server needs an image the user supplies, and its licence. | `Labs/Provisioning/Host.cs`, `Provisioner.cs`, `components/AutoVmSection.tsx` | large (skip at first) |

## Lessons, questions, skills and AI

| What is in the way | File | Size |
|---|---|---|
| Lesson demos and walkthroughs show Linux output. New lessons are data, but any live demo needs a Windows lab. | `Learning/Content/` | medium |
| Skill names such as `linux-permissions` are Linux; Windows needs its own names and labels. | content files, `pages/SkillsPage.tsx` | small |
| Prompts say "Linux": tutor, partner, studio, project writer, summary. | `Ai/Tutor.cs`, `Helper.cs`, `Studio.cs`, `ProjectWriter.cs`, `SkillSummary.cs`, `Ai/Guide.md` | small |
| "Make your own" examples are Linux. | `Mine/Make.cs`, `Mine/MyContent.cs` | small |
| Page text describes an Ubuntu simulation. | `pages/ProblemsPage.tsx`, `ProjectsPage.tsx`, `components/GettingStarted.tsx` | small |

## Investigations (mostly ready)

The logs are already Windows Security, System, Sysmon and Terminal Services, and hosts can already be Windows Server.
The evidence board needs nothing.

| What is in the way | File | Size |
|---|---|---|
| Domain attacks (Active Directory, group policy, file shares) have no activities yet. Each new activity is code. | `Veyra/src/Veyra.Core/Scenarios/Activities.cs`, `Telemetry/` | medium each |
| A new kind of record needs a line saying which stage it shows, and the attack path needs wording for a new stage. | `Investigations/Stages.cs`, `AttackPath.cs` | small |
| One-line record names for new event ids. | `Investigations/VeyraAdapter.cs` | small |
