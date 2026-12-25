# Everyday commands

One tool, from the repository's folder (without Windows: `node tools/vl.mjs`):

```powershell
.\vl check --changed        # build and test only what your changes can break, browser tests included
.\vl new problem my-id      # also: question <id> <skill>, lesson <id>, investigation <id>
.\vl copy my-task           # a second copy of both repositories, with its own branch, port and data
.\vl play --problem sudo    # play problems through the running app
.\vl ui                     # browser tests, headless: all of them, or those named (.\vl ui walk)
```

`check` looks at uncommitted and new files. After committing, use `--since <branch or commit>`. It prints one line per
step and only the failures; the full output is in `.play/check.log`. It also names leftover `TODO`s and unreadable
JSON by file and line.

**The computer is shared.** The queue is `tools/heavy.mjs`. Heavy steps take turns, first come first served with the performance copy and then the merge branch ahead (two at once while the computer is calm and at most one of them draws in a browser, else one; nothing starts while other programs keep the processor or memory busy (for half an hour at most), and nothing that draws while they keep the graphics card busy (with no limit); frame-time measurements alone, set `VEYRALABS_ALONE=1` if the command does not say it is one), below normal priority and off a quarter
of the cores. While the owner uses the app, browser runs wait. The same while a virtual machine of more than 2 GB runs: that is the owner testing (the project's own lab VMs do not count). A guard watches the computer while a step runs: a spike
keeps new steps out, then slows the step, then stops and requeues it, and a step far over its usual time is stopped. It
logs to `%TEMP%\veyralabs-guard.log`; every run gets a line in `%TEMP%\veyralabs-runs.log`. For a build the owner is waiting for, and only for that, add `--first` before the command (`node E:/Projects/VeyraLabs-fast/tools/heavy.mjs --first <command>`): it goes ahead of everyone and does not wait for a busy computer. `vl` does this by itself; for anything heavy run by hand, say `.\vl run dotnet test ...`, or from a copy
without it, `node E:/Projects/VeyraLabs-fast/tools/heavy.mjs dotnet test ...`.

Ports and data folders are chosen per copy, so copies run side by side. Only one browser run goes at a time on the
computer (the others wait their turn), and `.\vl ui` does nothing if the whole suite already passed at this commit
(`--again` runs it anyway). A run uses one browser; with `VEYRALABS_WAYS=2` the spec files are shared out over two apps side by side (`tools/lib/suite.mjs`), each with its own port and database: run them with `.\vl ui`, which
builds once first. A new spec file needs its seconds added to `takes` there.

`ui` includes an accessibility check (`web/e2e/wcag.spec.ts`, using axe) of every page and the main working screens,
in both themes and at phone width. Add a new page to its list.

## Testing one part on its own

Each part has a ground of its own, so most changes need no whole app:

```powershell
.\vl asset elena mug                 # people and objects: pictures from fixed cameras and checks of size, floating parts, glow
.\vl rules world/beacon "w = start(5)" "w = wait(1000)" "report(w).outcome"      # a place's rules, no browser
.\vl sim sudo-wrong-group "sudo -l"  # a simulated server with that fault, your commands, then which checks pass
node --test tests-stage/*.test.ts    # layout and physics (in web/); vl check runs them when stage files change
```

`vl check --changed` picks among these by the files that changed. A change kept inside objects runs those objects' checks
and takes one picture of a place; a change to the wording of sentences runs only the browser tests that quote the old
wording; the browser tests still run once (`.\vl ui`) before a copy is handed over.

## Looking and playing by hand

`.\vl drive` keeps a private app, a dev server and a headless browser open (it starts them itself and closes after 10
idle minutes; stop it when done, since memory is what this computer runs short of). Each argument
is one step, so one call can go somewhere, act, say what the screen says and take a picture.
A step that fails stops the run and saves a picture of what was there.

```powershell
.\vl drive "go warehouse" "skip 600" "text" "shot late"
.\vl drive "go hall" "hooks" "get night" "apply night s => r.tick(s) 300"
.\vl drive "go /learn" "click Read the lesson" "buttons"
.\vl drive stop
```

Web edits show at once. After server or content edits the next call rebuilds the app. For something longer than a few
steps, write a file exporting `default async ({ page, enter, stand, frames, shot }) => {}` and use `run file.mjs`, which
reuses the open browser. A screen offers its state to `get`, `set` and `apply` with `dev()` from `web/src/lib/dev.ts`
(development only); add one line there to a screen that lacks it.

## Playing problems

`play` starts its own copy of the app, never port 5180 or the owner's data. For each problem it starts it (the app
refuses one that is not broken), types each unsafe shortcut and expects to be refused, then types each written fix and
expects to pass. Options: `--problem a,b` (ids or parts), `--os linux|rocky`, `--changed HEAD`, `--only fix|unsafe`,
`--resume` (after an interruption), `--list`.

A problem's `solution` and `approaches` are played as they are. Add `<id>.play.json` beside it for the rest:

```json
{
  "unsafe": [{ "name": "config readable by everyone", "fails": ["private"], "run": ["sudo chmod 644 /etc/x && ..."] }],
  "fix":    [{ "name": "build", "run": ["sudo mkdir /srv/www", { "write": "/etc/a.conf", "text": "line\n" }] }]
}
```

`fails` lists the check ids that must fail. `reboot: false` or `true` changes whether a case on a VM is restarted (the VM, or
its container) before checking (fixes are, shortcuts are not). The simulator knows only simple `sed`.

## On a real VM

Ask the owner first. Put the VM in `.play/labs.json` (not committed):

```json
{ "ubuntu": { "os": "linux", "vmx": "C:\\VMs\\lab\\lab.vmx", "host": "192.168.x.x", "key": "%LOCALAPPDATA%\\VeyraLabs\\ssh\\veyralabs_ed25519" } }
```

A Windows Server VM is the same with `"os": "windows"`; its problems are played on the whole VM.

`.\vl play --vm ubuntu` starts the VM, restores it through the app when a problem used the whole VM, and shuts it
down. It refuses a VM that is already on (`--running-ok` overrides). Allow about ten seconds a case in a container and
a few minutes for a whole-VM one.

## What has been checked against which version

Facts go out of date, so `content-checks.json` records what was checked: the system version, the date and the source.
The app reads one thing from it: the first `https://` address in a lesson's or question's
source is the "Source" link under its explanation. Put the page that best supports it first, and open it to check.
Anything not listed has not been checked, and so has anything whose file changed since.

```powershell
.\vl due           # how much is left to check, for each system
.\vl due --list    # each piece, and why
.\vl checked rocky-rpm --version "Rocky Linux 10" --source "https://docs.rockylinux.org/..."
```

- A `vl play --vm` run records the problems and projects whose every case passed, with the version the VM reports.
- For a lesson or a question, check it (run its commands on a lab VM, or read the system's own documentation) and
  then record it. Never record one that was not checked.
- When a new system version comes out, change `newest` at the top of `content-checks.json`: everything checked on an
  older one is listed again.
