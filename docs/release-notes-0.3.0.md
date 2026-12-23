# Veyra Labs 0.3.0: evidence and Windows Server

Show what an intruder did with the log records themselves, and practise on a Windows Server as well as on Linux.

**Evidence board.** On every investigation, pin the records that matter and say what each one shows. After you submit,
you see which steps of the intrusion your records cover. It does not change your score.

**Windows Server.** Five problems (a stopped service, NTFS permissions, a firewall rule, a blocked local account and a
broken scheduled task), each with a lesson. **They need your own Windows Server VM**, for example Microsoft's free
180-day evaluation. The built-in simulator only imitates Linux, and nothing from Microsoft is included.

**More investigations.** A new local administrator and a cleared Security log, each as an attack and as ordinary work,
and two cases where the logs cannot tell you everything. Working days now look natural, so busy and quiet hours no
longer give an attack away.

**Also.** A Storage page showing what is on your computer and what is safe to remove, and folder settings for VMs and
images. New VMs now go to VMware's own default folder. If VMware has none set, choose one under Settings, Advanced.

The full list is in [CHANGELOG.md](../CHANGELOG.md).

This is an early pre-release. For Linux: 35 troubleshooting problems, 4 projects, 22 lessons and 265 review questions.
For Windows Server: 5 problems, 5 lessons and 6 questions. Both share 19 investigations and the SOC queue.

## Run it

**Windows:** download `VeyraLabs-0.3.0-win-x64.zip`, unzip it and double-click `Start Veyra Labs.cmd`. Your browser
opens at http://localhost:5180. Closing the window stops it. You do not need .NET or Visual Studio. Your history from
0.2.0 carries over.

**Linux (x64):** unpack `VeyraLabs-0.3.0-linux-x64.tar.gz`, run `./VeyraLabs.Api` and open http://localhost:5180.

## Know before you use it

- The Linux build is experimental. Under Ubuntu on WSL it starts, serves its pages and opens an investigation. Lab
  VMs of either system, lab terminals, containers, the Storage page's folder buttons and a Linux desktop without
  Windows are untested there.
- Lab VMs need VMware Workstation and the Windows OpenSSH client. They have been tested with Ubuntu Server and Windows
  Server 2025. Automatic VM creation makes Ubuntu VMs only and has not been tried in this build.
- Windows Server has no containers, automatic VM creation, projects or AI-written problems yet. A problem uses the
  whole VM.
- The programs are not signed, so Windows will warn about an unknown publisher. Choose **More info**, then **Run
  anyway**, if you trust the download.
- Lab VMs should be disposable: the lab user is an administrator and the exercises break things on purpose.
- Veyra Labs has no sign-in and is for one person on their own computer, so do not expose it to a network.

SHA-256:

- `VeyraLabs-0.3.0-win-x64.zip`: `981015ead0ee5bb1b5c0cbf27aabbc58951efedacb56481546241c7325e7b216`
- `VeyraLabs-0.3.0-linux-x64.tar.gz`: `913a97f74065b124a648686dd04d443e314923eb3a6dfc99da5112f841c3ddd6`
