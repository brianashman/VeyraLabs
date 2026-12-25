# Code map

One page on where things are. Two programs make up the app: a **server** in C# (`src/VeyraLabs.Api`) and the **pages**
in TypeScript (`web/src`). A second repository next to this one, `Veyra`, holds the practice server and its faults.

## Server: `src/VeyraLabs.Api`

| Folder or file | What it does |
|---|---|
| `Mine` | **Your own code.** Problems, questions, lessons and API addresses you add |
| `Program.cs` | Starts the app. Its `api.Map...` lines lead to the addresses the pages call, which live beside the code they use (`AttemptApi.cs`, `LabApi.cs`) |
| `Exercises` | The problems: one file each in `Content`, and the C# that loads them |
| `Services` | What happens with a problem: start, check, hint, score, walk through |
| `Questions`, `Learning` | Multiple-choice questions and lessons |
| `Investigations`, `Soc` | Security cases and alert shifts |
| `Drills`, `Preferences` | Timed number drills, and settings |
| `Data` | Saves your progress |
| `Labs` | Real virtual machines (VMware). Skip until you need it |
| `Ai` | The optional local AI model. Skip until you need it |

## Pages: `web/src`

| Folder | What it does |
|---|---|
| `mine` | **Your own pages** |
| `pages` | One file for each screen |
| `components` | Pieces that several screens use |
| `lib` | Talking to the server, menus, settings, themes |
| `night`, `building` | The 3D office at night, and the whole app drawn as a building |
| `cases`, `secops`, `places` | The other 3D places (`places` is what they share) |
| `site`, `world` | The rules behind those places, with no drawing |
| `stage`, `screens`, `office2d` | Placing 3D objects, computers and the shared desktop, the flat picture on the first page |
| `games` | The small games on the desktops |

## The Veyra repository, `..\Veyra\src\Veyra.Labs`

`Environments` says how each fault is made and checked on a Linux or Windows machine. `Simulated` is the pretend
server: its files, services and commands.

## You can ignore

`node_modules`, `bin`, `obj`, `wwwroot` (built files), `web/bench` (speed measurements), `tools` (below) and
`docs/agents` (for AI agents), `demo`, `deploy` and `PROGRESS.md` (history). Tests are in `tests`, `web/e2e`, `web/world-tests` and
`web/tests-stage`.

## Tools for trying the app

`.\vl drive` plays the running app from the command line: [drive.mjs](../tools/drive.mjs), with its parts in `tools/lib`
(`app.mjs`, `studio.mjs`, `places.mjs`). A screen lets it read and set its state through `dev(...)` in
[dev.ts](../web/src/lib/dev.ts), which is not in a release build.

## How one problem goes from its file to your score

Take `Exercises/Content/inventory-wrong-port.exercise.json`.

1. **Load.** At startup `ExerciseLibrary` in [Definitions.cs](../src/VeyraLabs.Api/Exercises/Definitions.cs) reads every
   problem file. `"extends": "inventory"` fills in the parts in `Exercises/Bases/inventory.json`.
2. **List.** The Problems screen ([ProblemsPage.tsx](../web/src/pages/ProblemsPage.tsx)) asks for `/api/exercises`.
3. **Start.** `StartAsync` in [AttemptStart.cs](../src/VeyraLabs.Api/Services/AttemptStart.cs) makes a practice server, applies
   the problem's `operations` to break it, and confirms that it really is broken.
4. **Work.** [AttemptPage.tsx](../web/src/pages/AttemptPage.tsx) shows a terminal. What you type goes through
   [TerminalHub.cs](../src/VeyraLabs.Api/TerminalHub.cs) to the server from step 3.
5. **Check.** `SubmitAsync` in [AttemptSubmit.cs](../src/VeyraLabs.Api/Services/AttemptSubmit.cs) runs the problem's `checks`. A check looks at the machine, never at the
   commands you typed.
6. **Score.** `Scoring.Score` in [Checking.cs](../src/VeyraLabs.Api/Services/Checking.cs) turns the results into a score.

## Three good places to start reading

1. [Mine/MyContent.cs](../src/VeyraLabs.Api/Mine/MyContent.cs): a whole problem, question and lesson, short enough to
   read in a few minutes. [CONTRIBUTING.md](../CONTRIBUTING.md) walks you through adding one.
2. [Checking.cs](../src/VeyraLabs.Api/Services/Checking.cs): how a score is worked out, in plain C#.
3. [AttemptStart.cs](../src/VeyraLabs.Api/Services/AttemptStart.cs) and [AttemptSubmit.cs](../src/VeyraLabs.Api/Services/AttemptSubmit.cs): they are the
   heart of the app.

A first change that needs no TypeScript: add a question or a problem in `Mine`, then run `.\vl check`.
