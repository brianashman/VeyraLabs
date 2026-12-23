# Veyra Labs 0.2.0: networking (draft, not published)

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

Needs the Veyra changes this version was built with.

## Before publishing

- Try a few of the new problems on your own lab VM.
- Read the new lessons once.
- Try the Linux one-file build on a real Linux machine; so far it has only run under WSL, with the simulated server.
- Decide what the Veyra branch becomes, since this version needs it.
