# Getting started

Veyra Labs is a hands-on IT and security training platform that runs on your own computer. It is under the
[MIT License](LICENSE).

## Set up once

1. Install Visual Studio 2026 with the **ASP.NET and web development** workload, the .NET 11 SDK and Node.js 22.
2. Check that [Veyra](https://github.com/vylera/Veyra) is in a folder named `Veyra` next to this one, at the commit
   that [README.md](README.md#run-from-source) names.
3. In PowerShell, in this folder, run `.\start.ps1`. This builds the web pages, which Visual Studio does not do.
4. Press Ctrl+C to stop it.

## Run and debug

1. Open `VeyraLabs.slnx` in Visual Studio.
2. Press **F5**. It opens <http://localhost:5180>.
3. To stop at a line, click in the margin beside it (F9), then use the app until it gets there.
4. Press **Shift+F5** to stop. Restart after changing C#.

Only one copy can use port 5180, so stop `start.ps1` before pressing F5.

Run `.\start.ps1` again after pulling changes to the web pages (the `web` folder).

## Add your first thing

1. Make a branch: `git switch -c my-first-change`
2. Open [`Mine/MyContent.cs`](src/VeyraLabs.Api/Mine/MyContent.cs).
3. Change `Lessons() => []` to `Lessons() => [ExampleLesson()]`.
4. Press F5 and find "The sticky bit" at the end of **Learn**.
5. Copy `ExampleLesson`, rename it and change its words. Give it its own `Id` and add it to the list.

Problems and questions work the same way. `Do.` lists the ways to break the practice server and `Expect.` lists what
you can check. A mistake in a problem stops the app at startup, and the message names the problem.

## Change the interface

1. Keep Veyra Labs running (F5 or `start.ps1`).
2. In a second PowerShell, run `npm --prefix web run dev`.
3. Open <http://localhost:5173>. Saved changes under `web/src` show at once.
4. Run `.\start.ps1` again to put them in the normal app on port 5180.

| To change | Edit |
| --- | --- |
| Top menu, or the tabs inside a page | [`lib/menus.ts`](web/src/lib/menus.ts) |
| A page's words and layout | its file in [`pages`](web/src/pages) |
| A 3D place or one of its jobs | [`places/list.ts`](web/src/places/list.ts), then the [code map](docs/map.md) |
| Add your own page | [`mine/pages.ts`](web/src/mine/pages.ts): remove the two `//` |

## Test

`.\vl check` builds and tests only what your changes can break. `.\vl` lists the other everyday commands.

1. Stop the app (Shift+F5).
2. Run the tests with **Test > Run All Tests** in Visual Studio, or:

```powershell
dotnet test
```

## Commit

```powershell
git add src/VeyraLabs.Api/Mine
```

```powershell
git commit -m "feat: my first lesson"
```

```powershell
git push -u origin my-first-change
```

When you are happy with it, merge it:

```powershell
git switch main
```

```powershell
git merge my-first-change
```

```powershell
git push
```

## Starter tasks, easiest first

1. **A question.** Copy `ExampleQuestion`. `skill` is one of the headings (lines starting `#`) in
   [`bank.txt`](src/VeyraLabs.Api/Questions/bank.txt) and its neighbours. It joins the pool under **Questions**,
   which picks a few at a time, so it may not show at once.
2. **A networking lesson.** Copy `ExampleLesson` with `Skill: "networking"`. `Practice` needs at least one problem id,
   such as `inventory-wrong-port`.
3. **A web service problem.** Copy `ExampleProblem`. Start with `Do.InstallService(8080)`, break it with
   `Do.ServiceState(running: false, enabled: false)`, and check it with `Expect.ServiceRunning(...)` and
   `Expect.ServiceStartsAtBoot(...)`.
4. **A new API address.** Add a line to `Endpoints` in the same file.
5. **A new kind of fault.** This is real code in Veyra's `src/Veyra.Labs`. Follow how `ReportMode` is done:
   - `Environments/Families.cs`: its name, its allowed values and the shell script for a real VM.
   - `Simulated/SimFamilies.cs`: what it does to the practice server.
   - Then add a method for it to `Do` in [`Mine/Make.cs`](src/VeyraLabs.Api/Mine/Make.cs).
