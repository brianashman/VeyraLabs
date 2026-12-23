# Make a release

Only when the owner asks. Publishing (push, tag, GitHub release, website) needs their yes each time.

1. `<Version>` in `src/VeyraLabs.Api/VeyraLabs.Api.csproj`.
2. `CHANGELOG.md`: a new section at the top. `docs/release-notes-<version>.md`.
3. `README.md`: the version, download names, the counts table, and the Veyra commit it was built with.
4. Test everything: `dotnet test tests/VeyraLabs.Tests` and `npm --prefix web run e2e`.
5. Build the web app, then the two single files. `PathMap` keeps local folder names out of the program:

```powershell
npm --prefix web ci; npm --prefix web run build
dotnet publish src/VeyraLabs.Api -c Release -p:SingleFile=true -p:DebugType=none -p:PathMap="E:\Projects\=/src/" -o publish-single
dotnet publish src/VeyraLabs.Api -c Release -r linux-x64 --self-contained -p:SingleFile=true -p:PublishAot=false -p:PublishSingleFile=true -p:EnableCompressionInSingleFile=true -p:DebugType=none -p:PathMap="E:\Projects\=/src/" -o publish-linux
git -C ../Veyra restore "*packages.lock.json"
```

6. `VeyraLabs-<version>-win-x64.zip` holds a folder with the exe, `LICENSE`, `THIRD-PARTY-NOTICES.md` and
   `Start Veyra Labs.cmd`. Package the Linux tar with `tar --owner=veyra:0 --group=veyra:0`, so it carries no user name.
7. After publishing, the website (`vylera.github.io`) names the version in its Veyra Labs components.

Screenshots: from a copy with its own port and `VEYRALABS_DATA`, simulated server only, no names, paths or addresses.
