# Progress

## Milestone 1: first complete experience

Built:

- React app: dashboard, problems, exercise workspace, skills, history, settings
- ASP.NET Core (.NET 11) backend, SQLite persistence, SignalR terminal
- Two data-driven exercises with seed variations and four-step hint ladders
- Hypothesis required before the first hint; hints are recorded and cost points
- Objective checks, side-effect checks, transparent scoring, skill estimates, achievements
- Simulated Ubuntu server, including a shell and a small `nano`
- VMware lab support: safety inspection, registration, identity checks, snapshot, prepare, restore

## Verified

- `dotnet test`: 20 tests pass (both exercises solved through the terminal hub, hint rules,
  catalog rejection of unsafe input, VM safety rules against a fake `vmrun` and SSH)
- In a browser: started an exercise, saved a hypothesis, took a hint, fixed the fault, scored it,
  and saw XP and skills update
- SSH client against a local test SSH server: key login, host-key pinning, commands with input,
  exit codes, interactive shell, resize, close
- The practice service runs under Ubuntu's Python (WSL): healthy gives 200, a stale database address gives 503
- `start.ps1` builds and serves the app; the safety check reads a real `.vmx` file and rejects a bridged adapter
- Generated preparation scripts and the VM setup script pass `bash -n`

## Not verified

- **Nothing has run against a real VM.** Registration, snapshot, preparation, checks, terminal and
  restore on VMware Workstation are untested end to end. No authorized Ubuntu Server VM existed.
- Native AOT publish has not been attempted, so no AOT support is claimed.

## Known limits

- The simulated server supports only the commands `help` lists, and its state is lost when the app restarts.
- Explanations are saved but not graded (needs Milestone 2).
- Passphrase-protected SSH keys are not supported.
- Questions, Projects, Learning, AI generation and Veyra integration are not built.
- No CI yet, by priority.

## Next

1. Run Milestone 1 on a real Ubuntu Server VM and fix what that shows.
2. Milestone 2: LM Studio connection, graded explanations, debriefs.
3. Milestone 3: AI-generated exercises over the same definition format and operation catalog.
