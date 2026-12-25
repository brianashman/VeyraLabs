# What's new

## 0.5.0 (2026-12-25, pre-release)

3D places
- Six places to walk into, in first person: Wren House Operations Room at night, a clinic, a warehouse, a security room,
  Tidewater Colocation and, on Rocky Linux, Wren House Lower Ground.
- Fix things by hand: cables, switches, firewalls, accounts, drives and power. Jobs are checked by their result.
- In the security room time moves on, people remember how you treated them, and a report explains what happened.
- Hold Shift to run. Every screen has a computer and its leads.
- A notice says once that the places are demanding. Picture quality never changes during play.
- A loading screen draws each place once before you enter. The graphics card needs clearly less time per frame in most
  places than in earlier builds of them.
- A work phone with calls, messages and one hint at a time, and explanations of technical terms.
- Settings for keys, mouse, sound, music, picture quality and how fast incidents move.
- The building: everything in the app, floor by floor.

Practice server
- Many more commands behave as on Ubuntu, `help` is grouped, and the terminal can show what Tab would fill in.

The rest of the app
- All settings on one page, with search, reset, export and import. Ask your AI model to change one, with Undo.
- Two projects: a Rocky Linux web server and a Windows file server.
- Two more Rocky Linux lessons and more Linux review questions.
- A Linux desktop for problems on the simulator, and a Windows-style one on the clinic's file server.
- Choose which tabs show, and their order.
- A clearer problem list, and a Today page that shows where you left off.
- Written answers can be made optional.
- Delete data and Export progress include the 3D places.
- The lab partner can look at what is on your screen.
- Choose LM Studio, Unsloth or another local AI server.
- Pages switch at once.
- Fixes: no two-second wait when connecting to a local model, a deleted chat stays deleted, "Delete my data" removes
  more, and reverting a VM says that it ends the problems in its containers.

Changes if you come from 0.4.0
- Skill percentages can read lower, because there is more content to complete.
- 12 Windows questions no longer count toward Linux.
- Going back to 0.4.0 means typing the AI key again.

Checked
- The 14 problems that behave differently in this version were run on real lab VMs and pass.

## 0.4.0 (2026-12-23, pre-release)

- Five guided Linux projects: closing a leaver's access, hardening a server, a site with backups, recovering a site, and
  a service that restarts itself.
- The simulated server knows many more commands, and prints output and errors the way Ubuntu does.
- Rocky Linux, as its own system on your own VM: problems, lessons and questions on SELinux, firewalld, dnf and LVM.
- Ask for a lab: say what you want to practice and your AI model picks a tested problem and writes its ticket.
- "Walk me through it" on a problem, when you are stuck.
- More problems, review questions and SOC work.
- Veyra Labs can tell you when a new version is out, and makes security fixes stand out. It asks on first start, asks
  GitHub at most once a day, sends nothing about you and never installs anything. Settings has the choice and "Check now".
- An investigation across two servers: a break-in that starts on a Linux web server and moves to a Windows one.
- For Windows Server: five more lessons (auditing, full volumes, DNS, IIS and remoting) and a first project, on a real VM.
- Ask the people behind a ticket: whoever uses the server, and their manager. Their answers are written with the
  problem. With an AI model you can ask in your own words; the model only picks which answer you meant.
- Rooms, under Learn: one topic at a time, with its lessons, a problem for each and questions to finish. The room on
  what you have been getting wrong is put first.
- 30 more lessons, on the shell, processes, files, security, Windows Server and Rocky Linux, with many more questions to go with them.
- Today gives one next step, with the reason: a lesson, then a problem that uses it, for Linux and for Windows. A result
  leads straight to the step after it.
- Export your progress to a file and import it on another computer, under Settings, Advanced.
- Eight problems that showed no skills now show them.
- The problem page says why hints are locked, and the lab partner tip no longer covers buttons.
- Five new projects: close a leaver's access, harden a server behind a default-drop firewall, put a site online with
  two nights of backups, recover an overwritten site and protect it, and have systemd bring a service back while a
  health check keeps a record. Each is graded by what the server does, so any sound way of building it passes.

## 0.3.1 (2026-12-23, pre-release)

Security and bug fixes only.

- Security: other web pages can no longer show the app in a frame, where a disguised click could restore a VM or clear
  data.
- Hints and a hypothesis saved while the VM was busy are no longer lost, so a hint taken during a check now counts.
- Shutting down a Windows Server lab VM now sends a Windows command.
- A second image download no longer spoils the one already running, and a partly downloaded image can be found and
  removed on the Storage page.
- A typed command is no longer graded wrongly when one of its arguments holds a path.
- "Answer again" in the lab partner keeps the earlier answer if the new one fails.
- An incomplete lab registration shows a message instead of failing with a server error.

## 0.3.0 (2026-12-23, pre-release)

- A Storage page under Settings: the app's files, the VMs and the installer images, with sizes, folders and what is safe
  to remove.
- VM and image folders can be changed under Advanced. The VM folder follows VMware's own setting unless you change it.
- An evidence board on every investigation: pin log records, say what each one shows, and see after submitting which
  steps of the intrusion your records cover. It does not change the score.
- Investigations about a new local administrator and about a cleared Security log, each as an attack and as ordinary
  administration, with lessons, attack path steps and a SOC alert for the cleared log.
- Two investigations with missing evidence, under Windows default auditing and without command lines, and a lesson on
  what logs cannot tell you.
- Background activity follows natural working days, so quiet and busy hours no longer give an attack away.
- Four more scenario questions on new accounts, new administrators and a cleared log.
- Windows Server, on your own VM: problems on a stopped service, NTFS permissions, a firewall rule, a blocked local
  account and a broken scheduled task, each with a lesson and questions.

## 0.2.0 (2026-12-23, pre-release)

Networking
- Problems: a service listening only on the IPv6 loopback, a port already taken, a firewall that drops the service's port, an allow list with the wrong port, a hosts
  entry the system never reads.
- A guided project: publish a page on a server whose firewall refuses everything by default.
- Lessons: firewalls, listening addresses, routes, and finding where a request stops, with four new questions.
- Two security lessons, on Windows sign-ins and services and on programs that call home, linked to the investigations.

More Linux problems
- A runaway process to track back to its service, and a job whose errors are not in the journal, each with a lesson.
- A full filesystem that stops the nightly copy, with a lesson on df and du.
- Five user-account problems (locked, expired, no shell, lost group, two at once), with a lesson. All passed on a lab VM.
- A wrong ExecStart, a drop-in override, one fault hiding another, and a fix that must survive a restart.

- Twelve more scenario questions on incident response, storage, processes and packages.

Investigations and SOC
- A service left behind by an intruder, a program calling home over DNS, and a harmless look-alike for each.
- The whole break-in: one longer case, from a password spray to a program left calling home, in six stages.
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

Lab partner
- It is now handed the matching parts of the app's lessons, chosen from your question only. Tried once with five networking
  questions on gemma-4-e4b: before, it suggested iptables for an nftables firewall and ping for a timeout; after, it
  gave the lessons' answers in four, and in the fifth suggested nslookup where getent is the better check.
- First words after about 2 s for the first question, about 0.1 s for the next ones.

Fixing it your way
- Checks judge the result, not the command. Moving an old server to another port now counts as much as turning it off,
  a timer drop-in counts like editing the unit, and firewall rules are read in order, with ranges and sets.
- Seventeen problems show their other sound ways after you submit, and when to use each. Every way with commands passed on a
  real lab VM.

The app
- Ctrl+K to search and jump.
- The top bar stays on one line from 1024 pixels wide.
- The Veyra command line suggests the command or scenario you probably meant.
- A quiet moment when the server you were fixing turns healthy.
- An optional one-file build for Windows and Linux.
