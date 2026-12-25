# Make a release

Only when the owner asks. Publishing (push, tag, GitHub release, website) needs their yes each time.

1. `<Version>` in `src/VeyraLabs.Api/VeyraLabs.Api.csproj`. Take off the `-dev`: while it is there the app keeps its
   data in `VeyraLabs-test` and listens on 5190. Put `-dev` on the next number after the release.
2. `CHANGELOG.md`: a new section at the top. `docs/release-notes-<version>.md`.
   Older copies flag a release as a security update only if its title says "security fix(es)" or "security update", or
   its notes have a line starting "**Security.**" or "Security:". Tag it `v<version>`, and keep the download names, which
   the update notice looks for.
3. `README.md`: the version, download names, the counts sentence, the pictures and the Veyra commit it was built with.
4. Test everything: `dotnet test tests/VeyraLabs.Tests` and `npm --prefix web run e2e`.
5. Build the web app, then the Windows single file. `PathMap` keeps local folder names out of the program:

```powershell
npm --prefix web ci; npm --prefix web run build
dotnet publish src/VeyraLabs.Api -c Release -p:SingleFile=true -p:DebugType=none -p:PathMap="$(Split-Path -Parent $PWD)\=/src/" -o publish-single
git -C ../Veyra restore "*packages.lock.json"
```

6. The Linux download is compiled on Linux (WSL will do), with the web app already built:
   `deploy/package-linux.sh`. It writes the `.tar.gz` with a neutral owner.
7. `VeyraLabs-<version>-win-x64.zip` holds a folder with the exe, `LICENSE`, `THIRD-PARTY-NOTICES.md` and
   `Start Veyra Labs.cmd`.
8. After publishing, the website (`vylera.github.io`) names the version in its Veyra Labs components.

Screenshots: from a copy with its own port and `VEYRALABS_DATA`, simulated server only, no names, paths or addresses.

## Size

These keep the download small. They apply to every publish, so a release needs no extra switch. Sizes are for the
Windows exe, measured when each was added.

| Setting | Why | Saved |
| --- | --- | --- |
| `OptimizationPreference` Size (csproj) | Native code made for size. Start, API, terminal and investigation times were unchanged. | 8.6 MB |
| `EventSourceSupport` false (csproj) | Only external profilers and counter tools read these events. Turn it on to profile. | 1.6 MB |
| `CreateSlimBuilder` (Program.cs) | The app listens on http on this computer. No HTTPS, HTTP/3, IIS or Windows event log: add them back if that changes. | 2.4 MB |
| Brotli copies (vite.config.ts, csproj, SingleFile.cs) | The program carries web files compressed and sends them as they are. | 5.3 MB |
| Physics WebAssembly as a file (vite.config.ts) | The package also holds it as text in its script, which is larger. The build stops if the package changes shape. | 0.3 MB |
| Music as Opus in Ogg (web/public/night/music) | Encoded from the original WAV takes (tracks 1 to 4: take-1 to 4; 5 and 6: take-1-take-1 and take-2-take-2, silent tail trimmed) at volume 0.2237, 112 kbit/s (track 3: 96), with ffmpeg `libopus -vbr on -application audio`. At 96 the others lost stereo width in the treble. | 1.1 MB |

Stack traces and exception messages are kept on purpose (`StackTraceSupport`, `UseSystemResourceKeys`): error
reports need them.

