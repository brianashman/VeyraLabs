# Veyra Labs 0.5.0: walk in and fix it


**The biggest Veyra Labs update so far.** Veyra Labs is a hands-on IT and security training platform that runs on your
own computer. IT problems no longer live only in a terminal. You can now walk into the building, find out what is
wrong, and fix it with your own hands.

## Small and quick

The Windows download is **about 24 MB**: one program, with nothing else to install, and the six 3D places, the music and the
simulated servers all in it. The first page answers in under a second. On our test PC, with an RTX 4070 Ti SUPER graphics
card at 1920x1080, most places are ready in about 3 seconds and Tidewater Colocation in about 4. Everything 3D is built in
code, with no model files.

## Six places to work in

- **Wren House Operations Room.** A night shift on Ubuntu servers. Walk to a rack, open its terminal and fix it.
- **The clinic.** Staff cannot save, cannot sign in, or start on Monday. Sort it out at the server.
- **The warehouse.** Labels and scanners are dead, and the lorry leaves at 08:30. Walk the bay, open the comms
  cabinet and get the work moving. Then there is a packing bench to build, and a cabinet that loses power.
- **The security room.** A server is asking for a name nobody knows. Find out how someone got in and shut them out.
- **Tidewater Colocation.** Broken servers, a failed drive to swap by hand, a lost power feed and a long night shift.
- **Wren House Lower Ground.** Rocky Linux behind the racks. Two jobs need your own Rocky Linux VM.

All of them run in first person, in your browser, on your own computer.

## What you do matters

- Plug in cables, configure switches and firewalls, read the screens and talk to the people who work there.
- In the security room, time moves on. Weak spots you leave open can be used, and people remember how you treated them.
- Jobs can end in different ways. A report explains what happened.
- There is more than one way to solve a job. The result is checked, not the exact commands you typed.
- Hold Shift to run. You can choose another key.
- Every screen has a computer behind it, with its leads.

## A desktop when you want one

- On a Linux problem that runs on the simulator, press **Desktop** to work on the same server with windows: files,
  services, logs, a system monitor and terminals.
- The clinic's file server has a Windows-style desktop.
- The terminal is still there, and it is the lighter way to work.

## Easier to learn from

- Instructions in plain language, with your current task on screen.
- Hints that go one step at a time, and explanations of technical terms.
- Every setting on one page, with search, reset, export and import. You can also ask your AI model to change one.
- Settings for the 3D places: keys, mouse, sound, music, picture quality and how fast incidents move.

## A much better practice server

- Many more commands behave as they do on Ubuntu, including `journalctl` filters, `systemctl`, `ss`, `dig`, `lsof`
  and `du`.
- The terminal shows faintly what Tab would fill in. You can turn this off.
- `help` lists commands in groups and says what each one does.

## Also new

- Two new projects: bring a Rocky Linux web server into service, and get a Windows file server through its access review.
- Two more Rocky Linux lessons, and more Linux review questions.
- The problem list is easier to scan, with the chosen ticket open beside it and suggestions on top.
- Choose whether a problem asks you to write your idea and your explanation.
- Choose which tabs show, and their order, in Settings.
- "Delete my data" and "Export progress" include your progress, reports and settings in the 3D places.
- Ask the lab partner "What's on my screen?".
- Use LM Studio, or point the app at another local AI server such as Unsloth or Ollama.
- Pages switch at once, without a loading step.
- Fixes: connecting to a local AI model no longer waits two seconds, a chat you delete while the model is answering
  stays deleted, "Delete my data" removes more, and reverting a VM now says that it also ends the problems open in its
  containers.

## Good to know

- The 3D places are simulations with simplified networks, made for practice. Some jobs in Wren House Lower Ground, and many
  problems outside the 3D places, use a real virtual machine that you set up.
- The 3D places are very demanding. Use a powerful computer with a graphics card for them, and lower the picture quality
  if they feel slow. The rest of the app is light: terminal problems, lessons and questions work without the places.
- The app says once that the places are demanding, and says more on a computer with no real graphics card. The picture
  quality never changes while you play.
- Skill percentages can read lower than in 0.4.0, because there is more content to complete.
- 12 Windows questions no longer count toward Linux.
- If you go back to 0.4.0, you have to type your AI key again.
- This is still an early pre-release, so expect rough edges.

Veyra and Veyra Labs were built with AI agents under Brian's direction.

Built with Veyra 4287350.

**Windows:** download the zip, unzip it and double-click `Start Veyra Labs.cmd`.
**Linux (x64, preview):** download the tar.gz. The interface has been tried on Ubuntu-based systems. The 3D places are
untested on a real Linux PC.
