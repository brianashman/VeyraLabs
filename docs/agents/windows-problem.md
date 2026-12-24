# Add a Windows Server problem

**Add** `src/VeyraLabs.Api/Exercises/Content/win-<id>.exercise.json`. Same format as [problem.md](problem.md), with:

- `"os": "windows"` and `"wholeVm": true`; no `extends`.
- `solution` in PowerShell. No simulator runs it: a person solves it on a real VM.
- `ticket`, `difficulty`, `hints`, `rootCause` and `variables` as for Linux.

**Copy** `Exercises/Content/win-account-blocked.exercise.json`.

**Also change**

- `tests/VeyraLabs.Tests/WindowsTests.cs`: the expected number of Windows problems.
- A new operation or check is code in Veyra (`../Veyra/docs/agents/windows-part.md`). Its skills and tools go in
  `Exercises/Families.cs`, keyed by the first operation.

**Test**: `.\vl check` ([testing.md](testing.md)).

This only proves that the scripts build. Say in your report that it was not solved on a real VM, unless it was.
Testing on a VM needs the owner's permission.

**Traps**

- In PowerShell `-and` and `-or` have equal precedence: put brackets in every check that mixes them.
- The fix must pass, an unsafe shortcut must fail, and restoring the VM must bring the fault back.

Playing it on a VM records the version it was checked on in `content-checks.json` (see [testing](testing.md)).
