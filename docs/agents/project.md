# Add a project

A project is a build assignment whose checks are the requirements, shown from the start.

**Add** `src/VeyraLabs.Api/Exercises/Content/project-<id>.exercise.json`: the format in [problem.md](problem.md) with
`"project": true`, `deliverables` (required), `constraints`, and `operations` that only prepare the starting server.

**Copy** `Exercises/Content/project-team-folder.exercise.json`.

A Windows Server project is `win-` work too: see [windows-problem.md](windows-problem.md) for `os` and `wholeVm`. No
simulator runs it, so it has no case in `ProjectTests`.

**Also change** `tests/VeyraLabs.Tests/ProjectTests.cs`: add an `[InlineData("project-<id>")]` to
`Each_project_starts_unmet_and_a_reference_build_meets_every_requirement`, and a `case` in `Build` that does what a
learner would, using only simulator commands.

**Test**: `.\vl check` ([testing.md](testing.md)).

**Traps**

- Every check that is not `"collateral": true` must fail before the build.
- A new kind of requirement is a check in Veyra: `../Veyra/docs/agents/linux-fault.md`.
- The projects a model can write are a separate thing (`Ai/ProjectWriter.cs`); a new file does not join them.

Playing it on a VM records the version it was checked on in `content-checks.json` (see [testing](testing.md)).
