# Add an investigation

**Add** a folder `src/VeyraLabs.Api/Investigations/Scenarios/<id>/` with `lab.json`, `scenario.yaml`,
`questions.yaml` and `answer-key.yaml`. It is found automatically.

**Copy** `service-left-behind` (an attack) or `service-for-a-reason` (a false alarm). Change `<id>` everywhere: every id
in the YAML starts `veyra.core/<id>`, and `lab.json`'s `id` is the folder name.

- `lab.json`: `title` and `teaser` must not give the answer away. An attack lists `"intruder"`: the ids of the
  questions whose answers are the intruder's addresses and accounts. A false alarm has none.
- `"posture"` sets what is recorded: `windows-default` (no program starts), `process-names-only` (no command lines) or
  `verbose-lab`; leave it out for the recommended baseline. Where the records cannot answer a question, make "These logs
  cannot determine it" an option and the right one.
- Activities a timeline may use: `adversary.` `credential-spray.rdp-nla`, `remote-session.rdp`, `discovery.commands`,
  `persistence.service`, `persistence.local-account`, `defense-evasion.log-clear`, `command-and-control.dns-beacon`,
  and the domain ones in `../Veyra/src/Veyra.Core/Scenarios/DomainActivities.cs` (copy `new-domain-admin`);
  `benign.` `remote-session.rdp`, `discovery.commands`, `software.service-install`, `software.update-check`,
  `identity.local-account`, `maintenance.log-clear`, `stale-mobile-credentials`, `helpdesk.account-unlock`.
  A new one is code in Veyra (`../Veyra/docs/agents/activity.md`).

**Also change** `tests/VeyraLabs.Tests/InvestigationTests.cs`: add `[InlineData("veyra.<id>")]` to
`Every_question_is_answerable_from_the_logs_and_correct_answers_score_full`.

**Test**

```powershell
dotnet test tests/VeyraLabs.Tests --filter "FullyQualifiedName~InvestigationTests|FullyQualifiedName~CoherenceTests|FullyQualifiedName~SolvableTests|FullyQualifiedName~SocTests"
```

**Traps**

- Every investigation also appears in the SOC alert queue: a rule in `Soc/Alerts.cs` must fire on its records, and on a
  real (malicious) record exactly when `lab.json` lists `intruder`.
- The evidence board comes for free. How a record maps to an attack stage is in `Investigations/Stages.cs`.

## A Linux investigation

Its records are made in code, not from a folder. In Veyra, follow `../Veyra/docs/agents/scenario.md`. Here:

- `Investigations/Cases.cs`: an entry in `InvestigationKind.All` with an id starting `linux-`.
- `Investigations/Stages.cs` (`OfLinux`): how a new kind of record maps to an attack stage.
- `tests/VeyraLabs.Tests/LinuxInvestigationTests.cs`: an `InlineData` for it.

A `linux-` case stays out of the SOC alert queue, which reads Windows records only, so the SOC trap above does not
apply.

```powershell
dotnet test tests/VeyraLabs.Tests --filter "FullyQualifiedName~LinuxInvestigationTests|FullyQualifiedName~CoherenceTests|FullyQualifiedName~SolvableTests"
```
