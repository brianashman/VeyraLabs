# Add a rule to tune

The learner changes a detection rule's settings until it catches the attacks without too many false alarms.

1. Veyra: days of the signal with what really happened, in
   `../Veyra/src/Veyra.Application/Detections/DetectionDaysSignals.cs`.
2. `src/VeyraLabs.Api/Soc/Tuning.cs`: an entry in `TuningRules.All` (settings, goals, notes) and the code that applies
   it to the records. Copy `failed-logons`.
3. `tests/VeyraLabs.Tests/TuningTests.cs`: an `InlineData` with its id.

**Test**

```powershell
dotnet test tests/VeyraLabs.Tests --filter "FullyQualifiedName~TuningTests"
```

**Traps**

- Every goal must be reachable on any seed, and the starting settings must meet none.
- Any settings that meet a goal pass: never grade against one "correct" choice.
