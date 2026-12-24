# Veyra Labs: agent guide

Practice troubleshooting and security investigation: an ASP.NET app (.NET 11, Native AOT) with a React front end.
To add something, read this page and **one** recipe. Do not survey the code first.

Use `outline` (`E:\Projects\tools\bin\outline.exe`, where it exists) to explore C# and TypeScript code before opening files: `outline . --map` (overview),
`outline <path>` (types and members), `--find NAME`, `<file> --body NAME --with-calls` (source),
`--refs NAME` (uses, matched by name), `--changed [git ref]`. Path comes first. TypeScript results
are approximate (exports only). Open the whole file when you edit it or `outline` shows too little.

## Where things are

- `src/VeyraLabs.Api`: the server. Content is in `Exercises/`, `Learning/`, `Questions/`, `Investigations/`.
- `web/src`: pages, components and `lib/`. `tests/VeyraLabs.Tests`: .NET tests. `web/e2e`: Playwright.
- `../Veyra`: a second repository, needed to build. `src/Veyra.Labs` (lab operations, checks, simulator) and the log
  generator. It has its own `AGENTS.md`. For a second copy of both, use `.\vl copy <name>`.

## Build and test

```powershell
.\vl check      # only what your changes can break; .\vl alone lists new, copy, play and ui
```

To look at or play the running app, use `.\vl drive`, never a browser script of your own. It keeps the app and a headless
browser open, so after the first call a step takes about a second (`--help` lists the steps):

```powershell
.\vl drive "go hall" "view cold" "text" "shot"      # also: click <name>, key w 800, at x z, skip 60, apply <hook> <rule>
```

For many pictures or before-and-after sheets, use `.\vl shots` (`--help`; named spots in `tools/views.json`).

## Do not wait

Waiting on a browser or a test is where most agent time has gone.

- Start a long check (`vl check`, `vl ui`, a playthrough) in the background and go on with the next independent piece.
- Never run the whole browser suite twice for the same commit. While working, run only the file: `.\vl ui walk`.
- Test a rule of a place without a browser where no picture or click is needed (`world-tests/`, `tests-stage/`).
- To reach a late stage of a place, change its state through its own rules (`.\vl drive "hooks"`), do not play up to it.

[docs/agents/testing.md](docs/agents/testing.md) has the details.

To look at or play the running app, use `.\vl drive`, never a browser script of your own. It keeps the app and a headless
browser open, so after the first call a step takes about a second (`--help` lists the steps):

```powershell
.\vl drive "go hall" "view cold" "text" "shot"      # also: click <name>, key w 800, at x z, skip 60, apply <hook> <rule>
```

For many pictures or before-and-after sheets, use `.\vl shots` (`--help`; named spots in `tools/views.json`).

## Do not wait

Waiting on a browser or a test is where most agent time has gone.

- Start a long check (`vl check`, `vl ui`, a playthrough) in the background and go on with the next independent piece.
- Never run the whole browser suite twice for the same commit. While working, run only the file: `.\vl ui walk`.
- Test a rule of a place without a browser where no picture or click is needed (`world-tests/`, `tests-stage/`).
- To reach a late stage of a place, change its state through its own rules (`.\vl drive "hooks"`), do not play up to it.

[docs/agents/testing.md](docs/agents/testing.md) has the details.

Run the app with `.\start.ps1 -NoBrowser` (port 5180). That port and `%LOCALAPPDATA%\VeyraLabs` are the owner's: to
try a change, use your own port and data folder:

```powershell
$env:VEYRALABS_DATA="$env:TEMP\veyralabs-try"; dotnet run --project src/VeyraLabs.Api --no-launch-profile -- --urls=http://localhost:5181
```

## Rules

- No reflection. Every type the API sends or reads is in a `JsonSerializerContext`. Warnings are errors.
- Grade by the outcome: checks read the machine, never the commands typed. A model never writes an answer key.
- Do not open a browser on the user's desktop. Do not start, change or snapshot a real VM without being asked.
- Changes to Veyra only add; ask before a breaking one.
- UI: follow `DESIGN.md`. Plain English in everything a learner reads.
- Do not commit `bin`, `obj`, `wwwroot` or changed `packages.lock.json` files in Veyra.

## Recipes (`docs/agents/`)

| To add | Read |
| --- | --- |
| A Linux problem | [problem.md](docs/agents/problem.md) |
| A Windows Server problem | [windows-problem.md](docs/agents/windows-problem.md) |
| A project (build something) | [project.md](docs/agents/project.md) |
| A new kind of fault or check | `../Veyra/docs/agents/linux-fault.md` |
| A question | [question.md](docs/agents/question.md) |
| A lesson | [lesson.md](docs/agents/lesson.md) |
| An investigation | [investigation.md](docs/agents/investigation.md) |
| A detection rule to tune | [tuning-rule.md](docs/agents/tuning-rule.md) |
| An operating system | [operating-system.md](docs/agents/operating-system.md) |
| A rack or furniture in the night office | [office.md](docs/agents/office.md) |
| A page, tab or saved preference | [web-page.md](docs/agents/web-page.md) |
| An API address | [api.md](docs/agents/api.md) |
| A release (only when asked) | [release.md](docs/agents/release.md) |

`CONTRIBUTING.md` is for people working in Visual Studio; `PROGRESS.md` is history. You rarely need either.

Text a player reads follows [docs/writing.md](docs/writing.md).

Planned features and versions are in [docs/roadmap.md](docs/roadmap.md).
