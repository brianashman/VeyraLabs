# Add an API address

1. Put the work in a class under the area it belongs to (`Services/`, `Data/`, `Soc/`, ...). Register it in
   `src/VeyraLabs.Api/Program.cs` if it is a new service.
2. Map the address under `/api` in that area's `Map...` method, or in `Program.cs`.
3. **Add every request and response type to a `JsonSerializerContext`.** `AppJson` (end of `Program.cs`) is the usual
   one; some areas have their own (`git grep -n "JsonSerializable(" src`). A new context is added to
   `ConfigureHttpJsonOptions` in `Program.cs`.
4. Call it from `web/src` with `useApi`, `request` or `post` (`lib/api.ts`) and write its TypeScript type.

**Copy** the `/api/storage` addresses in `Program.cs` with `Data/Storage.cs`.

**Test**: a test that calls it, copying `tests/VeyraLabs.Tests/PreferencesTests.cs`.

```powershell
dotnet test tests/VeyraLabs.Tests --filter "FullyQualifiedName~NativeAotTests|FullyQualifiedName~<YourTests>"
```

**Traps**

- Native AOT: no reflection, no anonymous types in responses, no `JsonSerializer` call without a context type.
- Throw `LabException(message, status)` for anything the learner should read.
- A new kind of finished work (a new table) also goes into the progress export: `Data/ProgressFile.cs`.
- Changing state uses POST, PUT or DELETE; anything destructive takes a `Confirmed` flag from the browser.
- A slow POST should show in the activity list: `Services/JobTracking.cs`.
