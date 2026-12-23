# Add an operating system

A system appears once the app supports it and it has a problem or lesson. The Linux code does not change.

Rocky Linux was added this way: copy `Labs/Vmware/RockyGuest.cs`, `Questions/rocky.txt`, the `rocky-*` problems and lessons,
and `tests/VeyraLabs.Tests/RockyTests.cs`.

1. Veyra: an `ILabCatalog`, the operations and checks its problems may name (`../Veyra/docs/agents/lab-catalog.md`).
2. `src/VeyraLabs.Api/Labs/Vmware/<Name>Guest.cs`: an `IGuest`, the commands run inside its lab VM. Copy
   `WindowsGuest.cs`; for a system close to Linux, derive from or copy `LinuxGuest.cs`.
3. `src/VeyraLabs.Api/OperatingSystems.cs`: add an id constant and its entry (name, catalog, `Guest`, `IsGuest`). Leave
   `Simulated` and `Authoring` off unless there is a simulator for it and AI problem writing knows its faults.
4. `web/src/lib/systems.ts`: its id, name and note.
5. Read every place that asks which system is chosen: `git grep -n "'windows'" web/src`. The lab VM text and the
   automatic VM section in `web/src/pages/SettingsPage.tsx` usually need a branch.
6. Questions: a new `Questions/<id>.txt`, embedded in `VeyraLabs.Api.csproj` with `LogicalName="questions-<id>.txt"`
   and loaded in `Questions/QuestionBank.cs` with `Os` set. Ids start with a prefix of their own.
7. `tests/VeyraLabs.Tests/OperatingSystemTests.cs`: exclude its lesson and question prefixes from "is Linux". Add a
   `<Name>Tests.cs` like `WindowsTests.cs`.
8. A setup script for the lab VM in `deploy/`, if `deploy/lab-vm-setup.sh` does not cover it.

**Test**

```powershell
dotnet test tests/VeyraLabs.Tests
```

**Still Linux only:** the simulator, containers for single problems, automatic VM creation, projects, seeded fault
variants and AI problem writing. So its problems set `"wholeVm": true` and are proved only on a real VM.
