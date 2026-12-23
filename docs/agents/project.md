# Add a project

A project is a build assignment whose checks are the requirements, shown from the start.

**Add** `src/VeyraLabs.Api/Exercises/Content/project-<id>.exercise.json`: the format in [problem.md](problem.md) with
`"project": true`, `deliverables` (required), `constraints`, and `operations` that only prepare the starting server.

**Copy** `Exercises/Content/project-team-folder.exercise.json`.

**Also change** `tests/VeyraLabs.Tests/ProjectTests.cs`: add an `[InlineData("project-<id>")]` to
`Each_project_starts_unmet_and_a_reference_build_meets_every_requirement`, and a `case` in `Build` that does what a
learner would, using only simulator commands.

**Test**

```powershell
dotnet test tests/VeyraLabs.Tests --filter "FullyQualifiedName~ProjectTests"
```

**Traps**

- Every check that is not `"collateral": true` must fail before the build.
- A new kind of requirement is a check in Veyra: `../Veyra/docs/agents/linux-fault.md`.
- The projects a model can write are a separate thing (`Ai/ProjectWriter.cs`); a new file does not join them.
