# What's new

## 0.2.0 (not released)

Networking
- Problems: a port already taken, a firewall that drops the service's port, an allow list with the wrong port, a hosts
  entry the system never reads.
- A guided project: publish a page on a server whose firewall refuses everything by default.
- Lessons: firewalls, listening addresses, and finding where a request stops.

More Linux problems
- A wrong ExecStart, a drop-in override, one fault hiding another, and a fix that must survive a restart.

Investigations and SOC
- A service left behind by an intruder, a program calling home over DNS, and a harmless look-alike for each.
- The attack path, shown after you submit.
- Alerts for new services and for a name looked up at a steady pace.

Faster on a real lab VM
Median of 5 runs, one problem (inventory-wrong-port), Ubuntu Server VM in VMware Workstation on a Windows 11 PC.
- Resetting a problem: 3.6 s to 2.9 s.
- Submitting an answer: 1.8 s to 1.0 s.
- Opening a problem: 3.3 s to 3.2 s.

Starting the app
A Release publish for Windows on the same PC, 2 warm starts: about 0.2 s until the first page of data, 45 MB working set
when idle. Pages of data answer in under 10 ms.

The app
- Ctrl+K to search and jump.
- A quiet moment when the server you were fixing turns healthy.
- An optional one-file build for Windows and Linux.
