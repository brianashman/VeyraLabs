# Add a Linux problem

**Add** `src/VeyraLabs.Api/Exercises/Content/<id>.exercise.json`. It is found automatically; change nothing else.

**Copy** `Exercises/Content/inventory-hosts-ignored.exercise.json`, or start from this:

```json
{
  "id": "inventory-example",
  "extends": "inventory",
  "version": 1,
  "title": "What the learner sees in the list",
  "category": "Networking",
  "difficulty": 2,
  "ticket": "What the person reporting it says. The service on port {port} stopped finding its database.",
  "learningObjectives": ["One thing they will be able to do"],
  "skills": ["networking", "log-analysis"],
  "operations": [{ "op": "set_hosts_entry", "args": { "name": "db.veyra.internal", "address": "10.66.4.17" } }],
  "checks": [
    { "id": "running", "type": "service_active", "label": "The service is still running", "collateral": true },
    { "id": "name", "type": "name_resolves_locally", "label": "The database name resolves to this host" }
  ],
  "hints": ["A nudge", "Where to look", "What it means", "The exact fix"],
  "rootCause": "What was wrong and why it showed this way.",
  "takeaways": ["Worth remembering next time"],
  "solution": ["sudo sed -i 's/^.*db.veyra.internal.*/127.0.0.1 db.veyra.internal/' /etc/hosts"]
}
```

**Test** (under a minute; a failure names the problem or check):

```powershell
dotnet test tests/VeyraLabs.Tests --filter "FullyQualifiedName~FamilyTests|FullyQualifiedName~QuestionTests"
```

It starts every problem on the simulated server, expects each check that is not `collateral` to fail, runs `solution`,
expects every check to pass, and checks that a recall question can be asked. Run `dotnet test tests/VeyraLabs.Tests`
once before committing.

## Fields

- `extends`: `"inventory"` (`Exercises/Bases/inventory.json`: installs the service, starts and enables it, checks it
  runs, answers, starts at boot, keeps its token private and its code unchanged) or `"account"`. State only what
  differs. A check with the same `id` replaces the base's; your own `set_service_state` replaces the last step.
- `ticket` needs a `{name}` filled from `variables` (the base may supply it), so another try reads differently.
- `difficulty` is 1 to 4. Four `hints`, from vague to exact.
- `approaches`, only for more than one sound fix: `[{ "how": "", "when": "", "solution": [""] }]`. Each is tested.
- `cause`, only for a new kind of fault: one sentence naming it, asked back later as a question.

## Operations (`args`)

| Operation | Arguments |
|---|---|
| `set_service_state` | `running`, `enabled`: `"true"` or `"false"` |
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
| `install_runaway_process`, `install_report_job` | none |
| `install_backup_job`, then `fill_backup_disk` | `data` for the job; none for the disk |
| `install_lab_user`, then `set_user_locked`, `set_user_expired`, `set_user_shell`, `set_lab_user_group` | see an `account-*` problem |
| `install_collector`, `install_session_store` (full disk, no inodes) | none |
| `add_unit_setting` | `setting`: `workdir`, `envfile` or `requires` |
| `install_ops_sudo_rule`, `install_handbook` (after `install_lab_user`) | see a `sudo-*` or `folder-*` problem |

The exact arguments of every operation are the patterns in `../Veyra/src/Veyra.Labs/Environments/`.

Checks (`type`): `service_active`, `service_enabled`, `http_health` (port), `service_user`, `config_private`,
`program_unchanged`, `rival_stopped`, `rival_not_at_boot`, `name_resolves_locally`, `port_open_at_boot` (port),
`firewall_kept`, `user_unlocked`, `user_not_expired`, `user_shell_bash`, `lab_user_in_group`, `runaway_calm`,
`runaway_calm_at_boot`, `report_written`, `report_account`, `report_folder_guarded`, `collector_running`,
`collector_at_boot`, `collector_space_freed`, `export_runs`, `shop_has_inodes`, `shop_checkout_runs`,
`shop_settings_kept`, `ops_can_restart`, `ops_no_root_shell`, `ops_no_other_service`, `handbook_readable`,
`handbook_private`. A check that only guards against a
side effect gets `"collateral": true`.

## Ask for a lab

A new problem can be asked for straight away: its subjects come from the words in its id and from its skills
(`Ai/LabPicker.cs`). A test fails if it ends up with none. For a new composable fault, add it to `FaultTopics` there.

## Walk me through it

A new Linux problem can be walked through with nothing written for it (`Services/WalkPlan.cs`): the changes are its
`solution`, split at `&&` and `;`, and the looks around them come from the command and the check types. A new check type
can add a symptom look in `Symptom`. A composed fault needs its repair in `FaultCatalog.RepairCommands`. `WalkPlanTests`
plays every problem. Commands never come from a model.

## Traps

- The simulator knows a limited set of commands (`sed` takes `s/a/b/` and `/a/d`). It cannot tell you how Linux really
  behaves: a new kind of fault also needs a run on a real lab VM, which needs the owner's permission.
- A check that already passes on the broken server must be `"collateral": true`. The base's `running` and `health`
  checks are not, so restate the one your fault leaves passing, as `running` is above.
- A check must accept every sound fix, not only the one in `solution`.
- A new operation or check is code in Veyra. A new first operation also needs its skills and tools in
  `Exercises/Families.cs`.
- `SearchTests` counts the problems whose id starts `backup-`: raise it for another one.
