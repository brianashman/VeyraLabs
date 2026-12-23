# Veyra Labs 0.2.0: networking

Find out why a server cannot be reached, and fix it your own way.

**Networking.** Problems where a service listens on the wrong address, a port is taken, a firewall drops the traffic or a
name points to the wrong place, with lessons that show the commands and their real output, and a project that ends with a
page served through a closed firewall.

**More of Linux.** Accounts that cannot sign in, a full filesystem, a runaway process and a job whose errors are not in
the journal.

**Investigations.** A longer case that follows one break-in from the first password guess to a program calling home, and
the attack path afterwards.

![The stages of an attack, shown after submitting an investigation](screenshots/attack-path.png)

**Your way of fixing it.** The machine is checked, not the commands you typed. After you submit, many problems show the
other sound fixes and when to prefer each.

![Two ways to fix a problem, shown after submitting](screenshots/ways-to-fix.png)

**Also.** Ctrl+K to search and jump, faster reset and submit on a lab VM, and an optional one-file build.

![The Ctrl+K search box](screenshots/search.png)

The full list, with how each speed figure was measured, is in [CHANGELOG.md](../CHANGELOG.md).

This is an early pre-release: 35 troubleshooting problems, 4 projects, 13 investigations, 19 lessons and 261 review
questions.

## Run it

**Windows:** download `VeyraLabs-0.2.0-win-x64.zip`, unzip it and double-click `Start Veyra Labs.cmd`. Your browser
opens at http://localhost:5180. Closing the window stops it. You do not need .NET or Visual Studio.

**Linux (x64):** unpack `VeyraLabs-0.2.0-linux-x64.tar.gz`, run `./VeyraLabs.Api` and open http://localhost:5180.

## Know before you use it

- The Linux build is experimental. It has only been run under Ubuntu on WSL, with the simulated server. Lab VMs, lab
  terminals, containers and a Linux desktop without Windows are untested there.
- Lab VMs need VMware Workstation and the Windows OpenSSH client. Only Ubuntu Server has been tested, and automatic VM
  creation has not been tried in this build.
- The programs are not signed, so Windows will warn about an unknown publisher. Choose **More info**, then **Run
  anyway**, if you trust the download.
- Lab VMs should be disposable: the lab user has passwordless sudo and the exercises break things on purpose.
- Veyra Labs has no sign-in and is for one person on their own computer, so do not expose it to a network.

SHA-256:

- `VeyraLabs-0.2.0-win-x64.zip`: `2acbd026967b88d421796128368ad1fe0521e4389fc3a85ac2e97abbe2faf3e7`
- `VeyraLabs-0.2.0-linux-x64.tar.gz`: `56dc5fdd2cb5dbab1cd248d5bf25042872f373f16fe8ecd88609d410bde8e443`
