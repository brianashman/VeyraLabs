# Veyra Labs: agent guide

Practice troubleshooting and security investigation: an ASP.NET app (.NET 11, Native AOT) with a React front end.
To add something, read this page and **one** recipe. Do not survey the code first.

Use `outline`, where it is installed, to explore C# and TypeScript code before opening files: `outline . --map` (overview),
`outline <path>` (types and members), `--find NAME`, `<file> --body NAME --with-calls` (source),
`--refs NAME` (uses, matched by name), `--changed [git ref]`. Path comes first. TypeScript results
are approximate (exports only). Open the whole file when you edit it or `outline` shows too little.

## Where things are

[docs/what-is-simulated.md](docs/what-is-simulated.md) says what is real. [docs/map.md](docs/map.md) says what each folder does and how a problem travels from its file to its score.

- `../Veyra`: a second repository, needed to build. `src/Veyra.Labs` (lab operations, checks, simulator) and the log
  generator. It has its own `AGENTS.md`. For a second copy of both, use `.\vl copy <name>`.

## Build and test

```powershell
.\vl check --changed   # build and test only what your changes can break; .\vl alone lists the rest
```

To look at or play the running app, use `.\vl drive`, never a browser script of your own. It keeps the app and a headless
browser open, so after the first call a step takes about a second (`--help` lists the steps):

```powershell
.\vl drive "go hall" "view cold" "text" "shot"      # also: click <name>, key w 800, at x z, skip 60, apply <hook> <rule>
```

For many pictures or before-and-after sheets, use `.\vl shots` (`--help`; named spots in `tools/views.json`).

To change one part, work in its own ground: `.\vl asset <name>` (a person or object), `.\vl rules <module> ...` (a place's
rules) and `.\vl sim <problem> ...` (the simulated server). All are far quicker than the app.

## Do not wait

Waiting on a browser or a test is where most agent time has gone.

- Start a long check (`vl check`, `vl ui`, a playthrough) in the background and go on with the next independent piece.
- Run browser tests with `.\vl ui`, not `npx playwright`: it uses this copy's ports and takes turns with the other
  copies. Run `.\vl drive stop` when you are done; memory is what this computer runs short of.
- A browser that a tool starts must never take the real mouse: `web/src/lib/driven.ts` fakes pointer lock in it. Keep
  it the first import of `main.tsx`. A script that opens any other page with pointer lock needs the same stand-in.
- The computer is shared by many copies (the owner's rule). Threads that work side by side only write code; they do not
  each test everything. Every heavy step (build, test, browser run, measurement) goes through the queue
  (`tools/heavy.mjs`): `vl` does that itself, and anything else is run as `.\vl run dotnet test ...`. The full run happens once, after the merge. While the
  owner is using the app, the queue holds browser runs, measurements and full checks back, and lets builds and unit tests through slowly. Run
  long commands in the background and go on writing code.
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
| A desktop app, game or wallpaper | [desktop.md](docs/agents/desktop.md) |
| An API address | [api.md](docs/agents/api.md) |
| A release (only when asked) | [release.md](docs/agents/release.md) |

`CONTRIBUTING.md` is for people working in Visual Studio; `PROGRESS.md` is history. You rarely need either.

Text a player reads follows [docs/writing.md](docs/writing.md).

Planned features and versions are in [docs/roadmap.md](docs/roadmap.md).
