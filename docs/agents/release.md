# Make a release

Only when the owner asks. Publishing (push, tag, GitHub release, website) needs their yes each time.

1. `<Version>` in `src/VeyraLabs.Api/VeyraLabs.Api.csproj`. Take off the `-dev`: while it is there the app keeps its
   data in `VeyraLabs-test` and listens on 5190. Put `-dev` on the next number after the release.
2. `CHANGELOG.md`: a new section at the top. `docs/release-notes-<version>.md`.
   Older copies flag a release as a security update only if its title says "security fix(es)" or "security update", or
   its notes have a line starting "**Security.**" or "Security:". Tag it `v<version>`, and keep the download names, which
   the update notice looks for.
3. `README.md`: the version, download names, the counts table, and the Veyra commit it was built with.
4. Test everything: `dotnet test tests/VeyraLabs.Tests` and `npm --prefix web run e2e`.
5. Build the web app, then the Windows single file. `PathMap` keeps local folder names out of the program:

```powershell
npm --prefix web ci; npm --prefix web run build
dotnet publish src/VeyraLabs.Api -c Release -p:SingleFile=true -p:DebugType=none -p:PathMap="E:\Projects\=/src/" -o publish-single
git -C ../Veyra restore "*packages.lock.json"
```

6. The Linux download is compiled on Linux (WSL will do), with the web app already built:
   `deploy/package-linux.sh`. It writes the `.tar.gz` with a neutral owner.
7. `VeyraLabs-<version>-win-x64.zip` holds a folder with the exe, `LICENSE`, `THIRD-PARTY-NOTICES.md` and
   `Start Veyra Labs.cmd`.
8. After publishing, the website (`vylera.github.io`) names the version in its Veyra Labs components.

Screenshots: from a copy with its own port and `VEYRALABS_DATA`, simulated server only, no names, paths or addresses.
