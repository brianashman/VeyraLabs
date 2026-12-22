using VeyraLabs.Api.Exercises;

namespace VeyraLabs.Api.Questions;

/// <summary>
/// One multiple-choice question with its answer. <c>Ops</c> names the faults the answer would give away: while a
/// problem built on any of them is open, the question is held back. <c>Investigation</c> does the same for
/// investigations.
/// </summary>
public sealed record Question(string Id, string Skill, int Difficulty, string Prompt, string Answer, string[] Wrong,
    string Explanation, string[] Ops, bool Investigation = false);

/// <summary>Written and checked by hand, so they need no model and their answers can count toward skills.</summary>
public static class QuestionBank
{
    private const string Access = OperationCatalog.ConfigAccess, Service = OperationCatalog.ServiceState, Hosts = OperationCatalog.HostsEntry,
        Value = OperationCatalog.ConfigValue, Program = OperationCatalog.ProgramAccess, Member = OperationCatalog.GroupMember,
        Folder = OperationCatalog.FolderAccess, Timer = OperationCatalog.TimerState, Script = OperationCatalog.ScriptMode,
        Owner = OperationCatalog.BackupOwner;

    private static Question Q(string id, string skill, int difficulty, string prompt, string answer, string[] wrong,
        string explanation, params string[] ops) => new("bank." + id, skill, difficulty, prompt, answer, wrong, explanation, ops);

    private static Question I(string id, string skill, int difficulty, string prompt, string answer, string[] wrong, string explanation) =>
        new("bank." + id, skill, difficulty, prompt, answer, wrong, explanation, [], true);

    public static readonly Question[] All =
    [
        Q("mode-640", "linux-permissions", 1, "A file has mode 640. Who can read it?",
            "Its owner and members of its group", ["Only its owner", "Every user on the machine", "Members of its group only"],
            "6 gives the owner read and write, 4 gives the group read, 0 gives everyone else nothing.", Access, Program),
        Q("mode-execute", "linux-permissions", 1, "A script has mode 644. What happens when a user runs it as ./job.sh?",
            "It is refused, because no one has execute permission", ["It runs, because the owner can write it", "It runs only for its owner", "It runs, but cannot change any files"],
            "Running a file directly needs the execute bit. 644 grants read and write only.", Script),
        Q("dir-execute", "linux-permissions", 2, "On a directory, what does the execute (x) permission allow?",
            "Entering it and reaching the files inside", ["Running the programs stored in it", "Listing the names of its files", "Deleting the directory itself"],
            "x on a directory means passing through it. Listing names needs r.", Folder, Access),
        Q("least-privilege", "linux-permissions", 2, "A service must read a file holding a secret. Which setup exposes it least?",
            "Owner root, group the service's own group, mode 640", ["Owner root, group root, mode 644", "Owner the service user, mode 666", "Mode 777, so that the service is certain to read it"],
            "The service reads through its group, cannot change the file, and other users get nothing.", Access, Program),
        Q("sudo-test", "linux-permissions", 2, "How can you check whether the user svc can read /etc/app.conf without signing in as svc?",
            "sudo -u svc test -r /etc/app.conf && echo yes", ["sudo cat /etc/app.conf", "ls /etc/app.conf", "chmod --check svc /etc/app.conf"],
            "Testing as that user takes ownership, groups and directory permissions into account. Reading as root proves nothing about svc.", Access, Program),

        Q("enable-start", "systemd", 1, "What does systemctl enable do to a service?",
            "Sets it to start at boot, without starting it now", ["Starts it now, without changing what happens at boot", "Restarts it whenever it exits", "Allows ordinary users to control it"],
            "enable changes what happens at boot. Use enable --now to start it at the same time.", Service, Timer),
        Q("status", "systemd", 1, "A service is not answering. What is a good first command?",
            "systemctl status <name>", ["sudo reboot", "systemctl enable <name>", "rm -rf /var/log/<name>"],
            "Look before changing: status shows whether it runs, why it stopped and its last log lines."),
        Q("daemon-reload", "systemd", 2, "You edited a unit file. What makes systemd read the change?",
            "systemctl daemon-reload", ["systemctl enable <name>", "journalctl --flush", "systemctl status <name>"],
            "systemd keeps unit files in memory until it is told to reload them. The service still needs a restart."),
        Q("unit-user", "systemd", 2, "Where is it decided which user a systemd service runs as?",
            "The User= line of its unit", ["The owner of its program file", "Whoever last ran systemctl start", "The group of its configuration file"],
            "Without User= a system service runs as root.", Access, Program, Owner),
        Q("oneshot", "systemd", 3, "A Type=oneshot service shows as inactive after running. What does that mean?",
            "Nothing by itself: it did its job and exited", ["It failed", "It is disabled", "It was never started"],
            "A oneshot unit runs to completion. A failure shows as failed, with the reason in the journal.", Timer, Script),

        Q("journal-unit", "log-analysis", 1, "Which command shows the log of just one service?",
            "journalctl -u <name>", ["cat /etc/<name>", "systemctl list-units", "dmesg <name>"],
            "-u limits the journal to one unit."),
        Q("first-error", "log-analysis", 2, "A service logs hundreds of errors after failing. Which line usually says most about the cause?",
            "The first error after it last worked", ["The very last line", "The line repeated most often", "Any line with the word warning"],
            "Later errors are often consequences of the first."),
        Q("journal-since", "log-analysis", 2, "A problem began this morning. How do you limit the journal to that time?",
            "journalctl --since today", ["journalctl --limit morning", "systemctl status --today", "journalctl -u today"],
            "--since and --until accept dates, times and words such as today."),
        I("evidence", "log-analysis", 2, "Many failed sign-ins are followed by a successful one. What should you establish first?",
            "Whether the success came from the same source and account as the failures", ["That the server should be rebuilt", "That the user forgot their password", "That the failures can be ignored because one succeeded"],
            "Source and account tie the events together. Only then can you say what the success means."),

        Q("hosts-order", "name-resolution", 1, "On most Linux servers, what is consulted before DNS for a host name?",
            "/etc/hosts", ["/etc/hostname", "/etc/services", "The ARP table"],
            "nsswitch.conf normally lists files before dns, so an /etc/hosts entry wins.", Hosts),
        Q("getent", "name-resolution", 2, "Which command shows the address a name resolves to the way programs on this machine see it?",
            "getent hosts <name>", ["nslookup <name>", "hostname <name>", "cat /etc/resolv.conf"],
            "getent follows the system's own lookup order. nslookup asks DNS only and skips /etc/hosts.", Hosts, Value),
        Q("nxdomain", "name-resolution", 2, "A program reports that a host name could not be resolved. What does that tell you?",
            "No address was found for the name, so no connection was tried", ["The other host refused the connection", "The port is closed", "A firewall dropped the reply"],
            "Resolution comes before connecting.", Value, Hosts),
        Q("stale-dns", "name-resolution", 3, "A name resolves on one server to an old address, but correctly everywhere else. Where do you look first?",
            "That server's /etc/hosts", ["The DNS server's zone file", "The database's own log", "The network switch"],
            "A difference on one machine points to something local to it.", Hosts),

        Q("listening", "networking", 1, "Which command lists the ports this server is listening on?",
            "ss -ltnp", ["ping localhost", "ip route", "systemctl list-ports"],
            "-l listening, -t TCP, -n numbers, -p the process.", Value),
        Q("loopback", "networking", 2, "A service listens on 127.0.0.1 only. Who can connect to it?",
            "Programs on the same machine", ["Any machine on the network", "Only machines on the same subnet", "Only root"],
            "The loopback address is not reachable from outside."),
        Q("refused", "networking", 2, "curl reports connection refused. What is the most likely meaning?",
            "Nothing is listening on that address and port", ["The name did not resolve", "The server returned an error page", "The request timed out on the way"],
            "A refusal is the machine answering that the port is closed.", Value, Service),
        Q("health-503", "networking", 2, "A health check answers with HTTP 503. What do you know?",
            "The service is listening but reports it cannot do its job", ["Nothing is listening", "The client's name lookup failed", "The service is not running"],
            "Any HTTP status means something accepted the connection and replied.", Hosts, Value),

        Q("usermod-a", "users-groups", 1, "How do you add sam to the group reports and keep sam's other groups?",
            "sudo usermod -aG reports sam", ["sudo usermod -G reports sam", "sudo groupadd reports sam", "sudo chown sam reports"],
            "Without -a, -G replaces the whole list of supplementary groups.", Member),
        Q("id", "users-groups", 1, "Which command shows the groups a user belongs to?",
            "id <user>", ["who <user>", "passwd -S <user>", "ls -l /home/<user>"],
            "id prints the user, primary group and every supplementary group.", Member),
        Q("new-file-group", "users-groups", 2, "A user creates a file in an ordinary shared directory. Which group does the file get?",
            "The user's primary group", ["The directory's group", "The root group", "Every group the user is in"],
            "A new file takes its creator's primary group unless the directory says otherwise.", Folder),
        Q("setgid", "users-groups", 3, "What does the setgid bit on a directory do?",
            "New files in it take the directory's group", ["Only the owner can delete files in it", "Files in it run as root", "New members join its group automatically"],
            "It keeps files in a shared folder belonging to the team.", Folder),
        Q("new-session", "users-groups", 2, "A user was just added to a group but is still refused. What is a likely reason?",
            "Their current session started before the change", ["Group changes need a reboot of the server", "Groups do not apply to directories", "The group needs a password"],
            "Group membership is read when a session starts. Sign out and in again.", Member),

        Q("timer-unit", "scheduling", 1, "Which command lists systemd timers and when each runs next?",
            "systemctl list-timers", ["crontab -l", "systemctl status cron.d", "journalctl --timers"],
            "crontab shows cron jobs only, not systemd timers.", Timer),
        Q("persistent", "scheduling", 3, "What does Persistent=true do in a timer?",
            "Runs a missed job after the machine starts again", ["Keeps the service running all the time", "Retries the job until it succeeds", "Stops the timer being disabled"],
            "It covers runs missed while the machine was off.", Timer),
        Q("test-job", "scheduling", 2, "You repaired a nightly job run by a timer. How do you prove it now works?",
            "Start its service by hand and read the result", ["Wait until tomorrow", "Check that the timer is enabled", "Run the script as root"],
            "Starting the service runs it the way the timer will, with the same user and settings. Running as root hides permission faults.", Timer, Script, Owner),
        Q("job-user", "scheduling", 2, "A job works when root runs the script but fails from its service. What differs most often?",
            "The user it runs as, and so what it may read and write", ["The kernel version", "The shell's colour settings", "The network card"],
            "A service with User= has that user's permissions only.", Owner, Script),

        I("spray", "authentication", 2, "What marks a password spray rather than a brute force attack?",
            "A few passwords tried against many accounts", ["Many passwords tried against one account", "One correct password used twice", "Sign-ins only during office hours"],
            "Spraying stays under each account's lockout limit by spreading attempts across accounts."),
        I("lockout", "authentication", 2, "An account keeps locking soon after its password was changed. What is a common cause?",
            "A device or saved session still using the old password", ["The new password being too long", "The server's clock showing the right time", "Too few accounts on the domain"],
            "Phones, mapped drives and saved credentials keep retrying the old password."),
        I("logon-fail", "authentication", 1, "Which Windows security event records a failed sign-in?",
            "4625", ["4624", "4688", "7045"],
            "4624 is a successful sign-in, 4688 a new process and 7045 a new service."),
        I("contain", "incident-response", 2, "You confirm an attacker is using an account right now. What comes first?",
            "Contain it: disable the account or end its sessions, keeping the evidence", ["Delete the logs to protect the data", "Rebuild every server", "Write the final report"],
            "Stop the harm without destroying what shows how it happened."),
        I("benign", "incident-response", 2, "A detection rule fires on an administrator's commands. What decides whether it is an incident?",
            "Whether the person, time and purpose are accounted for", ["The rule firing at all", "The command being run from a terminal", "How many characters the command has"],
            "An alert is a question. Context and confirmation answer it."),
    ];

    private sealed record Cause(string Key, string Family, string Text);

    private static readonly Cause[] Causes =
    [
        new("unreadable", "service", "The service user could not read its settings file"),
        new("exposed", "service", "Every user could read the settings file that holds the API token"),
        new("stopped", "service", "The service had been stopped"),
        new("boot", "service", "The service was not set to start at boot"),
        new("hosts", "service", "The database name pointed at the wrong address on this server"),
        new("port", "service", "The service listened on a different port from the one being checked"),
        new("dbhost", "service", "The settings named a database host that does not exist"),
        new("program", "service", "The service user could not read the program it was meant to run"),
        new("member", "share", "A person was missing from the team's group"),
        new("foldergroup", "share", "The shared folder belonged to the wrong group"),
        new("setgid", "share", "New files did not take the shared folder's group"),
        new("closed", "share", "The team's group was not allowed to write in the folder"),
        new("timer", "backup", "The timer that starts the job was not active or not enabled"),
        new("script", "backup", "The job's script could not be executed"),
        new("owner", "backup", "The job's user could not write to the destination folder"),
    ];

    /// <summary>What one step of an exercise broke, or nothing when it only sets the scene.</summary>
    private static IEnumerable<string> Broken(StepSpec step)
    {
        string Arg(string name) => step.Args.GetValueOrDefault(name, "");
        switch (step.Op)
        {
            case Access: yield return Arg("mode").EndsWith('4') ? "exposed" : "unreadable"; break;
            case Service:
                if (Arg("running") == "false") yield return "stopped";
                if (Arg("enabled") == "false") yield return "boot";
                break;
            case Hosts: yield return "hosts"; break;
            case Value: yield return Arg("key") == "PORT" ? "port" : "dbhost"; break;
            case Program: yield return "program"; break;
            case Member when Arg("member") == "false": yield return "member"; break;
            case Folder: yield return Arg("group") != TeamShare.Group ? "foldergroup" : Arg("mode") == "770" ? "setgid" : "closed"; break;
            case Timer when Arg("running") == "false" || Arg("enabled") == "false": yield return "timer"; break;
            case Script: yield return "script"; break;
            case Owner when Arg("owner") != BackupJob.User: yield return "owner"; break;
        }
    }

    /// <summary>The ops of a problem that are faults, which is what a question about it could give away.</summary>
    public static string[] FaultOps(ExerciseDefinition exercise) =>
        exercise.Operations.Where(o => Broken(o).Any()).Select(o => o.Op).Distinct().ToArray();

    /// <summary>
    /// "What was behind it?" for a problem the learner has submitted, built from the steps that broke it. The wrong
    /// answers are general statements, never another problem's solution.
    /// </summary>
    public static Question? Recall(string attemptId, ExerciseDefinition exercise, Random random)
    {
        var broken = exercise.Operations.SelectMany(Broken).Distinct().ToArray();
        if (broken.Length == 0) return null;
        var answer = Causes.First(c => c.Key == broken[0]);
        var wrong = Causes.Where(c => !broken.Contains(c.Key)).OrderBy(c => c.Family == answer.Family ? 0 : 1)
            .ThenBy(_ => random.Next()).Take(3).Select(c => c.Text).ToArray();
        return new Question("recall." + attemptId, exercise.Skills[0], exercise.Difficulty,
            $"Think back to \"{exercise.Title}\". Which of these was {(broken.Length > 1 ? "one of the causes" : "the cause")}?",
            answer.Text, wrong, exercise.RootCause, FaultOps(exercise));
    }
}
