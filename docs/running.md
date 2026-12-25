# Building and developing

## Run from source

See [the README](../README.md#run-from-source).

## Native build

Veyra Labs compiles with .NET Native AOT into a native program that needs no .NET runtime to run. Building it needs
the C++ build tools (Visual Studio's "Desktop development with C++" workload).

```powershell
npm --prefix web ci; npm --prefix web run build
dotnet publish src/VeyraLabs.Api -c Release -o publish
```

Run it from inside that folder, where it finds the web pages:

```powershell
cd publish; .\VeyraLabs.Api.exe --urls=http://localhost:5180 --OpenBrowser=true
```

For a single program file with everything inside (web app, scenarios and SQLite), build the web app first, then:

```powershell
dotnet publish src/VeyraLabs.Api -c Release -p:SingleFile=true -o publish-single
```

The Linux (x64) download is compiled ahead of time too, which has to happen on Linux (WSL will do). With the .NET 11
SDK, clang and zlib1g-dev installed, build the web app, then run this to get the archive in `publish-linux`:

```bash
deploy/package-linux.sh
```

The program needs glibc 2.34 or newer (Ubuntu 22.04, Debian 12, RHEL 9 or later).

Publishing adds entries to the `packages.lock.json` files in the Veyra folder beside this one. Discard them with
`git -C ../Veyra restore "*packages.lock.json"`.

On Linux, `chmod +x VeyraLabs.Api`, run it and open http://localhost:5180. Under Ubuntu on WSL the pages load, problems on
the simulated server can be solved in the terminal and are graded, and an investigation opens. Lab VMs, lab terminals,
containers and a Linux desktop without Windows have not been tried.

`start.ps1` and `dotnet run` still use the ordinary runtime, but reflection-based JSON is off there too: every type
the API sends or receives has to be listed in a `JsonSerializerContext`. In the native build, connecting to a lab VM over SSH,
its read-only checks, starting and shutting it down, lab terminals and problems in containers have been run. Automatic
VM creation has not.

## Develop

New here? [CONTRIBUTING.md](../CONTRIBUTING.md) goes from opening Visual Studio to your first change.

The look and behaviour of the interface, and the reasons for them, are in [DESIGN.md](../DESIGN.md).

```powershell
dotnet test
```

```powershell
dotnet run --project src/VeyraLabs.Api
```

```powershell
npm --prefix web run dev
```

The interface tests start their own server on port 5182 with an empty data folder, and use Edge on Windows.
They do not touch a copy of Veyra Labs that is running.

```powershell
npm --prefix web run e2e
```

The dev web server on <http://localhost:5173> forwards API calls to the backend.
Data lives in `%LOCALAPPDATA%\VeyraLabs`; set `VEYRALABS_DATA` to use another folder.

Built-in exercises are JSON files in `src/VeyraLabs.Api/Exercises/Content`; made ones are stored in the database in
the same format. Both can only use the operations and checks listed in Veyra's `src/Veyra.Labs/Environments`; there are no
free-form scripts.
