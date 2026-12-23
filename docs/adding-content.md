# Adding content

Each item is data in one place. This page is enough to add one; you do not need to read the rest of the code.
Check your work with `dotnet test tests/VeyraLabs.Tests`, which covers every problem, lesson and investigation.

Everything here is for Linux unless it says otherwise. A problem, project, lesson or question for another system
names it in an `"os"` field (in C#, `with { Os = "..." }`). Investigations are shared by every system.

## A Linux problem

One file: `src/VeyraLabs.Api/Exercises/Content/<id>.exercise.json`. It is found automatically.

```json
{
  "id": "inventory-example",
  "extends": "inventory",
  "title": "What the learner sees in the list",
  "category": "Networking",
  "difficulty": 2,
  "ticket": "What the person reporting it says. {port} is filled in.",
  "learningObjectives": ["One thing they will be able to do"],
  "skills": ["networking", "log-analysis"],
  "operations": [{ "op": "set_hosts_entry", "args": { "name": "db.veyra.internal", "address": "10.66.4.17" } }],
  "checks": [{ "id": "name", "type": "name_resolves_locally", "label": "The database name resolves to this host" }],
  "hints": ["A nudge", "Where to look", "What it means", "The exact fix"],
  "rootCause": "What was wrong and why it showed this way.",
  "takeaways": ["Worth remembering next time"],
  "solution": ["sudo sed -i 's/^.*db.veyra.internal.*/127.0.0.1 db.veyra.internal/' /etc/hosts"],
  "cause": "Only for a new kind of fault: one sentence naming it, asked back later as a question."
}
```

`"extends": "inventory"` (see `Exercises/Bases/inventory.json`) installs the practice service, starts and enables it,
and checks that it runs, answers, starts at boot, keeps its token private and its code unchanged. State only what
differs. The ticket needs at least one `{name}` filled from `variables` (the base may supply them), so that another
try reads differently. A check with the same `id` replaces the shared one; your own `set_service_state` replaces the final step.

`approaches` is optional, for a problem that really has more than one sound fix:
`[{ "how": "...", "when": "...", "solution": ["..."] }]`. They are shown after submitting, and each `solution` in them
is tested like the main one.

`solution` is required. The test starts the problem on the simulated server, expects it broken, runs those lines and
expects every check to pass. The simulator knows a limited set of commands (`sed` takes `s/a/b/` and `/a/d`).
Run a new kind of fault once on a real lab VM as well: the simulator cannot tell you how Linux behaves.

| Operation | Arguments |
|---|---|
| `set_service_state` | `running`, `enabled`: `true` or `false` |
| `set_config_access` | `owner`, `group`: `root` or `veyrasvc`; `mode`: `600`, `640`, `644`, `400` |
| `set_config_value` | `key`: `PORT` or `DB_HOST`; `value` |
| `set_program_access` | `mode`: `600` or `644` |
| `set_hosts_entry` | `name` ending `.veyra.internal`; `address` like `10.66.x.x` |
| `set_name_sources` | `sources`: `myhostname` |
| `set_firewall` | `port`; `mode`: `block` or `allowlist` |
| `install_rival_service` | `port` |
| `add_unit_dropin` | `user`: `nobody` |
| `set_unit_program` | `program`: `app.py`, `main.py` or `inventory.py` |
| `install_status_site` | `team`; `port` 8080 to 8099; `bind`: `::1` (after `install_page_source`) |
| `install_runaway_process` | none |
| `install_report_job` | none |
| `install_backup_job`, then `fill_backup_disk` | none |
| `install_lab_user`, then `set_user_locked`, `set_user_expired`, `set_user_shell` or `set_lab_user_group` | see the account problems |

Checks: `service_active`, `service_enabled`, `http_health` (port), `service_user`, `config_private`,
`program_unchanged`, `rival_stopped`, `rival_not_at_boot`, `name_resolves_locally`, `port_open_at_boot` (port),
`firewall_kept`, `user_unlocked`, `user_not_expired`, `user_shell_bash`, `lab_user_in_group`, `runaway_calm`,
`runaway_calm_at_boot`, `report_written`, `report_account`, `report_folder_guarded`. A check that only guards against side effects gets `"collateral": true`.

`"extends": "account"` does the same for user-account problems (`set_user_locked`, `set_user_expired`, `set_user_shell`,
`set_lab_user_group`). A new family of similar problems can have its own file in `Exercises/Bases`.

A new operation or check is code in the Veyra repository (`src/Veyra.Labs`: the real script and the simulator), and
its commands go in the tool list in `Exercises/Families.cs`. Everything else here is content.

## A lesson

One file: `src/VeyraLabs.Api/Learning/Content/<id>.lesson.json`. Copy `addresses.lesson.json`.

- `parts`: `title`, `text` (paragraphs), and optionally `walk`: a `command`, its real `output` and a `note`.
  Run the command on a real server and paste what it prints.
- `checks`: `prompt`, `answer`, three `wrong`, and `why`.
- `after`: lessons to read first. `practice`: ids of problems or projects that use it.

Say why as well as how.

## A question

Add to `src/VeyraLabs.Api/Questions/bank.txt` under its `# skill` heading:

```
= unique-id 2
? The question
+ The right answer
- A wrong one
- Another
- A third
h A hint that does not give it away
e Why the answer is right
```

The number is the difficulty, 1 to 4. No two questions of a skill may share an answer. A fault name after the number
(`hosts`, `firewall`, ...) keeps the question back while a problem with that fault is open. Check facts against the
man page.

## An investigation

One folder: `src/VeyraLabs.Api/Investigations/Scenarios/<id>/` with `lab.json`, `scenario.yaml`, `questions.yaml`
and `answer-key.yaml`. Copy the folder closest to what you want; `service-left-behind` is an attack and
`service-for-a-reason` a false alarm. Only attacks list `intruder` question ids in `lab.json`.

`"posture"` in `lab.json` sets what gets recorded: `windows-default` (no program starts), `process-names-only` (4688
without command lines) or `verbose-lab`; leave it out for the recommended baseline. Where the records cannot answer a
question, make "These logs cannot determine it" an option and the right one.

What can happen in a timeline: `adversary.credential-spray.rdp-nla`, `adversary.remote-session.rdp`,
`adversary.discovery.commands`, `adversary.persistence.service`, `adversary.command-and-control.dns-beacon`, and the
harmless `benign.remote-session.rdp`, `benign.discovery.commands`, `benign.software.service-install`,
`benign.software.update-check`, `benign.stale-mobile-credentials`, `benign.helpdesk.account-unlock`. A new activity is
code in Veyra.

The evidence board comes with every investigation; there is nothing to add. What a record can show (the stages, and how
one is read from a record) is in `Investigations/Stages.cs`, shared with the attack path.

## A project

Like a problem, in a file named `project-<id>.exercise.json` with `"project": true` and `deliverables`. Its checks are
shown from the start. Add its reference build to `tests/VeyraLabs.Tests/ProjectTests.cs`.

## Another operating system

Content of a system shows once the app supports the system and it has at least one problem or lesson. Supporting one
takes these, and nothing in the Linux code changes:

1. In Veyra, an `ILabCatalog`: the operations and checks its problems may name. `LinuxCatalog` is the example.
2. An `IGuest` (`Labs/Vmware/Guest.cs`): the commands run inside its lab VM. `LinuxGuest` is the example.
3. One `OperatingSystems.Add(...)` at startup (`OperatingSystems.cs`) with its id, name, catalog and guest. Leave
   `Simulated` and `Authoring` off until there is a simulator for it, and AI problem writing knows its faults.
4. Its id, name and note in `web/src/lib/systems.ts`.

Windows Server is supported this way, without a simulator: its operations and checks are `WindowsCatalog` in Veyra
(a new area of problems is one file in `Environments/WindowsServer`, listed in `WindowsParts`),
its guest is `WindowsGuest`, and its problems set `"os": "windows"` and `"wholeVm": true`. Its questions are in
`Questions/windows.txt`. A Windows problem's `solution` is PowerShell, run by hand on a real VM.

Still Linux only: the simulator, containers for single problems, automatic VM creation, projects, seeded fault
variants and AI problem writing.
