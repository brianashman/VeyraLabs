# Progress

## Milestone 1: first complete experience

Built:

- React app: dashboard, problems, exercise workspace, skills, history, settings
- ASP.NET Core (.NET 11) backend, SQLite persistence, SignalR terminal
- Three data-driven exercises (one with two faults) with seed variations and four-step hint ladders
- Hypothesis required before the first hint; hints are recorded and cost points
- Objective checks, side-effect checks, transparent scoring, skill estimates, achievements
- First-run checklist, VM picker from VMware's library, IP detection, replay and new-variation buttons
- Simulated Ubuntu server, including a shell and a small `nano`
- VMware lab support: safety inspection, registration, identity checks, snapshot, prepare, restore
- Today overview: open problems, reviews due, lab VM status, recent work
- Restore a VM to its baseline at any time; save and resume a problem (VM off, disk-only snapshot);
  simulated problems save themselves
- A screen lock with the current step and a timer while a VM task runs

## Milestone 2: local AI (partly)

Built: endpoint, model, temperature, token and timeout settings with a connection test; grading of
the written explanation with structured output (falls back when a server rejects the schema);
a streaming tutor chat after submission; saved results. The API key is never sent back to the
browser or to a different server.

Verified against LM Studio with `google/gemma-4-e4b`: model listing, one graded explanation
(about 14 s) and tutor answers, plus the same flow against a fake server in tests.

Not built: AI-written hints (the ladders are predefined) and using review results in skill
estimates. Context limits are only the output token setting and fixed input caps.

## Milestone 3: AI-generated exercises (first version)

Built: a Create page with saved chat sessions; a catalog of eight faults the model composes (one to three per
exercise); app-built operations, checks, hints and root cause; a playability check on the simulated server;
publishing to Problems and removing again; model capability detection through LM Studio, gating picture
attachments and the thinking switch.

Verified with `google/gemma-4-e4b`: drafts, a revision, a refusal for an Active Directory request, a request
with a screenshot, and one drafted exercise solved on the simulated server. A made exercise, including the two new
operations (`set_config_value`, `set_program_access`), has not been run on a real VM.

## Projects (2026-12-22)

Three assignments under the Projects tab (a team folder, a status page run as a systemd service, a nightly backup with
a timer), with seed variations, requirements checked on the server, progress checks before submitting, hints, scoring,
skills and history. They use the problem machinery, so a project is a definition with `project: true`. The simulated
server gained `mkdir`, `cp`, `groupadd`, `useradd`, user-written units and timers, shell scripts without variables and
Python's web server. On a real VM a project always uses a container. Tested: a reference build of each project meets
every requirement on the simulated server; not run on a real VM. The loaded model can write
more: it picks one to three of those parts, their details, a title and a short background, and the app keeps the
requirements, checks, hints and answer. Not built: kinds of project beyond those three parts, and projects in
programming languages or build tools.

## Learning (2026-12-22)

A Learn tab with nine hand-written lessons, each with command walk-throughs, some with a model to try (permissions,
service state, name lookup, ports), a knowledge check graded by the app, and links to matching problems, projects and
questions. It suggests what to read from unresolved problems and missed questions, and Today and a checked problem link
to it. Passing a check first time is worth two points, later one. The lab partner is given the lesson being read.
Tested with API tests and in a browser; not tried with a real model, and the lesson commands were not run on a real VM.

## SOC alert queue (2026-12-22)

A shift takes one case per company, runs the app's detection rules (`Soc/Alerts.cs`) over the
records and mixes the alerts into one queue. The learner closes or escalates each, keeps a timeline and reports on what
they escalate. Which alerts are real comes from the case's facts (Veyra's marked malicious records, and the answers to
the questions named in `Intruder`). Shift settings (companies, share under attack, hardest case, longest queue, which
cases, hints, guidance) are saved preferences. Investigations moved here from Problems; `/problems#investigations`
redirects. A loaded model can explain a record or alert, review the handover or plan a shift, and is never told the
answers. Tested with API tests, a fake model server and in a browser; not tried with a real model or a Native AOT
publish. Not built: writing detection rules, and AI-written cases.

## Verified

- `dotnet test`: 38 tests pass (the exercises solved through the terminal hub, hint rules,
  catalog rejection of unsafe input, VM safety rules against a fake `vmrun` and SSH)
- In a browser: started an exercise, saved a hypothesis, took a hint, fixed the fault, scored it,
  and saw XP and skills update
- SSH client against a local test SSH server: key login, host-key pinning, commands with input,
  exit codes, interactive shell, resize, close
- The practice service runs under Ubuntu's Python (WSL): healthy gives 200, a stale database address gives 503
- `start.ps1` builds and serves the app; the safety check reads a real `.vmx` file and rejects a bridged adapter
- Generated preparation scripts and the VM setup script pass `bash -n`

## Containers (2026-12-22)

On the real VM: three problems open at once, terminal inside a container, repair and submit, scoring
after a container reboot, start over and stop. Not run there: a VM restart with problems open, and a
made (AI) exercise.

## Automatic VMs (2026-12-22)

The local model plans a VM from a description, within memory and disk limits the app enforces, and the app
builds it from Ubuntu's cloud image with cloud-init. One VM has been created on real VMware Workstation 26.5:
image download, import, disk growth, first boot, package install, move to host-only, registration and baseline
snapshot all worked in about two minutes (1 CPU, 1 GB, 12 GB, nginx serving, no internet afterwards). Ubuntu's
image needs its hardware version and serial port rewritten before VMware will start it. A failed build keeps
`last-failed-vmware.log` and `last-failed-console.log` next to the downloaded image. Not run for real: the
override of a broken limit, swap, extra accounts and folders, and preparing an exercise on a created VM.

## Models and memory (2026-12-22)

Settings loads and unloads LM Studio models and shows graphics memory and RAM. Loading and unloading was run for real
with the small embedding model only; the memory needed by a model is an estimate from its file size.

## Veyra investigations (2026-12-22)

Three investigations (Veyra's three scenarios) through a project reference to a local Veyra checkout. Tested: for three
seeds each, every typed answer appears in the logs and the correct answers score in full; answers are not sent before
submission; results reach skills and history. Checked in a browser: generating, searching, counting by field and the
debrief. Builds and tests also pass without Veyra, where the investigation tests return without running.
A fourth, "Commands after hours", is a folder under `Investigations/Scenarios`, which Veyra loads without code (same test).
Limits: little variety, and some question wording hints at the answer.

## Not verified

- On a real VM, registration, a baseline snapshot and exercise preparation have worked. Submission,
  restore, save, resume, deleting a save and the powered-off snapshot have not been run on one.
- Native AOT publish has not been attempted, so no AOT support is claimed.

## Known limits

- The simulated server supports only the commands `help` lists, and terminal history is not kept across restarts.
- Passphrase-protected SSH keys are not supported.
- Lessons cover the Linux topics the problems practise, and nothing else. Other topics are taught only by the lab partner.
- Made exercises only break the one practice service; new kinds of fault are code changes.
- The shared-folder and backup problems have been solved only on the simulated server, never on a real VM.
- No CI yet, by priority.

## Next

1. Run Milestone 1 on a real Ubuntu Server VM and fix what that shows.
2. Finish Milestone 2 as real use shows what is missing.
3. Run a made exercise on the real VM, then widen the fault catalog.

- Problems can be deleted and restored (built-in and investigations too), and added by hand. Create sessions can be added, renamed and deleted.
- Settings, Advanced has Delete data: each kind of data is listed with its size and can be deleted on its own, after a typed phrase. VMs, snapshots and AI models are never touched, and the lab SSH key is kept unless ticked. Tried on a test data folder only.

## Practice server moved to Veyra (2026-12-22)

The simulated server, break scripts and state probes now live in `Veyra.Labs`, so Veyra Labs no longer builds without
Veyra. Exercise files are unchanged. Not tried on a real VM since the move.
