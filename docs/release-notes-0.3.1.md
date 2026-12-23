# Veyra Labs 0.3.1: security and bug fixes

**Please update from 0.3.0 or earlier.** There are no new features.

**Security.** Another web page could show Veyra Labs inside an invisible frame and trick you into clicking its buttons,
for example to restore a VM or clear your data. The app now refuses to be framed.

**Also fixed.**

- Hints and a hypothesis saved while the VM was busy are no longer lost.
- Shutting down a Windows Server lab VM now sends a Windows command.
- A second image download no longer spoils the one already running, and a partly downloaded image can be removed on the
  Storage page.
- A typed command is no longer graded wrongly when one of its arguments holds a path.
- "Answer again" in the lab partner keeps the earlier answer if the new one fails.
- An incomplete lab registration shows a message instead of a server error.

## Run it

**Windows:** download `VeyraLabs-0.3.1-win-x64.zip`, unzip it and double-click `Start Veyra Labs.cmd`. Your browser
opens at http://localhost:5180. Close any older copy first. Your history carries over.

**Linux (x64):** unpack `VeyraLabs-0.3.1-linux-x64.tar.gz`, run `./VeyraLabs.Api` and open http://localhost:5180.

What is and is not tested has not changed since
[0.3.0](https://github.com/vylera/veyra-labs/releases/tag/v0.3.0): the Linux build is experimental, and the programs
are not signed.

SHA-256:

- `VeyraLabs-0.3.1-win-x64.zip`: `229c52f6aead4783b4b4b703bc0384af8dc328d33e8ae86a1ba432ab81d05a5a`
- `VeyraLabs-0.3.1-linux-x64.tar.gz`: `113fa2d3416279004b5b6c99ed5f699f365283aeaba4330d1bc8a9116d64330c`
