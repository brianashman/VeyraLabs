
namespace VeyraLabs.Api.Exercises;

/// <summary>The faults of the shared folder and the backup job, and what a user would notice of any choice of faults.</summary>
public static partial class FaultCatalog
{
    public const string NotInGroup = "share-not-member";
    public const string FolderClosed = "share-folder-closed";
    public const string NoInheritance = "share-no-inherit";
    public const string FolderOpen = "share-folder-open";
    public const string ReportLocked = "share-report-read-only";
    public const string WrongSchedule = "backup-wrong-schedule";
    public const string StaleSource = "backup-stale-source";
    public const string DestinationOpen = "backup-destination-open";
    public const string TimerOff = "backup-timer-off";
    public const string ScriptNotExecutable = "backup-not-executable";
    public const string DestinationOwned = "backup-destination-owner";

    // Declared as a property so that it is ready when All, in the other file, is built.
    private static Fault[] TeamAndBackup =>
    [
        new(NotInGroup, "One person is missing from the team", "one account cannot use the team's shared folder, though colleagues can",
            1, "Users and groups", ["users-groups", "linux-permissions"],
            "Check which groups a user belongs to", "", "id and groups show what an account belongs to. getent group reports shows the team.",
            "sudo usermod -aG reports {person}", "{person} was not a member of the reports group, the only group allowed into the shared folder.",
            ["usermod", "membership", "member of", "not in the group"], "usermod -aG adds one group; without -a it replaces them all.", Share),
        new(FolderClosed, "The team is locked out of its folder", "the shared folder was given to the wrong group, so nobody in the team can use it",
            2, "Users and groups", ["users-groups", "linux-permissions"],
            "Read owner, group and mode together", "", "ls -ld shows the folder itself. Compare its group with the team's.",
            "sudo chgrp reports /srv/reports && sudo chmod 2770 /srv/reports", "The shared folder had been given to the group root with mode 750, so the team had no access.",
            ["chgrp", "chmod", "ownership", "permission"], "ls -ld shows a folder's own owner, group and mode.", Share),
        new(NoInheritance, "New files are not shared", "files one person creates in the shared folder belong only to them, so colleagues cannot edit them",
            3, "Users and groups", ["users-groups", "linux-permissions"],
            "Use the setgid bit on a shared folder", "", "Create a file as a team member and look at its group. A folder can change that rule.",
            "sudo chmod g+s /srv/reports", "The shared folder had lost its setgid bit, so each new file took its creator's own group.",
            ["setgid", "g+s", "chmod"], "The setgid bit on a folder makes new files take the folder's group.", Share),
        new(FolderOpen, "Outsiders can get in", "accounts outside the team can open the shared folder and add files to it",
            2, "Users and groups", ["users-groups", "linux-permissions"],
            "Close a shared folder to everyone outside its group", "", "The last digit of a folder's mode is what everyone else may do.",
            "sudo chmod 2770 /srv/reports", "The shared folder had mode 2777, so every account on the server could enter it and add or remove files.",
            ["chmod", "777", "mode", "permission"], "The last digit of a mode applies to every account that is neither the owner nor in the group.", Share),
        new(ReportLocked, "The report is read only", "the team can open the report but nobody in it can save changes",
            1, "Users and groups", ["linux-permissions"],
            "Tell a file's permissions from its folder's", "", "The folder may be fine. Look at the report itself with ls -l.",
            "sudo chmod 660 /srv/reports/summary.txt", "The report had mode 640, so the reports group could read it but not write to it.",
            ["chmod", "read-only", "read only", "mode", "permission"], "A file has its own mode: access to the folder does not let you change the file.", Share),
        new(WrongSchedule, "The job runs too rarely", "the timer fires once a month, not every night",
            2, "Scheduled jobs", ["scheduling", "systemd"],
            "Read and correct a timer's calendar expression", "", "systemctl list-timers shows when the job will next run. Is that what you expect?",
            "sudo sed -i 's/-01 02/-* 02/' /etc/systemd/system/veyra-backup.timer; sudo systemctl daemon-reload; sudo systemctl restart veyra-backup.timer",
            "veyra-backup.timer had OnCalendar=*-*-01, which fires on the first day of each month only.",
            ["oncalendar", "monthly", "calendar", "schedule is"], "In OnCalendar, *-*-* is every day; reload systemd after editing a unit.", Backup),
        new(StaleSource, "The job copies the wrong file", "the script copies an old export, so the job succeeds and the copy is out of date",
            3, "Scheduled jobs", ["scheduling", "log-analysis"],
            "Verify what a backup holds, not only that it ran", "", "A job can succeed and still be wrong. Compare the copy with the data, then read the script.",
            "sudo sed -i 's/-old//' /opt/veyralab/backup/backup.sh; sudo systemctl start veyra-backup.service",
            "backup.sh copied the file ending in -old.csv, so every successful run saved out-of-date figures.",
            ["-old", "wrong file", "source", "backup.sh", "old export"], "A successful job proves it ran, not that it saved the right thing: compare the copy.", Backup),
        new(DestinationOpen, "Anyone can change the backups", "the backup folder is writable by every account on the server",
            2, "Scheduled jobs", ["linux-permissions"],
            "Keep backups from being altered by other accounts", "", "ls -ld shows who may write in the backup folder.",
            "sudo chmod 750 /var/backups/veyra", "/var/backups/veyra had mode 777, so any account could replace or delete the copies.",
            ["chmod", "777", "writable", "permission", "mode"], "A backup anyone can write to is not a safe backup.", Backup),
        new(TimerOff, "The schedule is off", "the nightly timer is stopped and will not start at boot",
            1, "Scheduled jobs", ["scheduling", "systemd"],
            "Tell a systemd timer from the service it starts", "", "systemctl list-timers shows what is scheduled.",
            "sudo systemctl enable --now veyra-backup.timer", "veyra-backup.timer was stopped and disabled, so nothing started the job at night.",
            ["timer", "disabled", "systemctl"], "A timer decides when and a service does the work; enable the timer.", Backup),
        new(ScriptNotExecutable, "The job cannot start its script", "the script the job runs has lost its execute permission",
            2, "Scheduled jobs", ["scheduling", "log-analysis", "linux-permissions"],
            "Read why a oneshot service failed", "", "Run the job by hand with systemctl, then read its journal.",
            "sudo chmod 755 /opt/veyralab/backup/backup.sh", "backup.sh had mode 644, so systemd could not execute it.",
            ["execute", "executable", "chmod", "permission", "backup.sh"], "journalctl -u NAME says which step of a service failed.", Backup),
        new(DestinationOwned, "The job cannot write its copy", "the backup folder belongs to root, so the job's account cannot write into it",
            2, "Scheduled jobs", ["scheduling", "log-analysis", "linux-permissions"],
            "Give a service account write access to exactly what it needs", "", "The journal shows what the job may not do. Which account does it run as?",
            "sudo chown backupsvc:backupsvc /var/backups/veyra", "/var/backups/veyra belonged to root, so backupsvc could not write the copy.",
            ["chown", "owner", "permission", "cannot write"], "Check the service's User= against the owner of everything it writes.", Backup),
    ];

    private static string Pick(string story, string title, string[] options)
    {
        // A writer may say "the customer export" for the customers data set.
        if (options.FirstOrDefault(o => story.Contains(o, StringComparison.OrdinalIgnoreCase)
                || story.Contains(o.TrimEnd('s') + " export", StringComparison.OrdinalIgnoreCase)) is { } named) return named;
        // Stable across restarts, so a draft keeps its details.
        var sum = 0;
        foreach (var c in title + story) sum = unchecked(sum * 31 + c);
        return options[(int)((uint)sum % (uint)options.Length)];
    }

    /// <summary>The team member or data set an exercise of these families is about.</summary>
    public static string Subject(Fault[] faults, string title, string story) => faults[0].Family switch
    {
        Share => Pick(story, title, TeamShare.People),
        Backup => Pick(story, title, ["orders", "invoices", "customers"]),
        _ => "",
    };

    /// <summary>What users would report, never why. It is all the model is told when it writes a ticket.</summary>
    public static string[] Observed(Fault[] faults, string subject)
    {
        bool Has(string fault) => faults.Any(f => f.Id == fault);
        var seen = new List<string>();
        switch (faults[0].Family)
        {
            case Share:
                if (Has(FolderClosed)) seen.Add($"Nobody in the reports team, {subject} included, can open or save anything in the team's shared folder.");
                else if (Has(NotInGroup)) seen.Add($"{subject} cannot open the team's report, although colleagues can.");
                if (Has(ReportLocked)) seen.Add("The team cannot save changes to its report.");
                if (Has(FolderOpen)) seen.Add("Somebody from outside the team was able to add a file to the team's shared folder.");
                if (Has(NoInheritance)) seen.Add("Files that one person creates in the shared folder cannot be edited by their colleagues.");
                break;
            case Backup:
                if (Has(TimerOff) || Has(ScriptNotExecutable) || Has(DestinationOwned))
                    seen.Add($"No new copy of the {subject} export has appeared in the backup folder.");
                else if (Has(WrongSchedule)) seen.Add($"The last copy of the {subject} export in the backup folder is weeks old.");
                if (Has(StaleSource)) seen.Add($"The figures in the backed up {subject} export are out of date.");
                if (Has(DestinationOpen)) seen.Add("A security review asks for the backup folder to be tightened before Friday.");
                if (Has(ScriptNotExecutable) || Has(DestinationOwned)) seen.Add("Monitoring says the nightly job ends in failure.");
                break;
            default:
                var down = Has(ServiceStopped) || Has(ConfigUnreadable) || Has(ProgramUnreadable);
                if (down) seen.Add("The inventory service does not answer at all.");
                else if (Has(WrongPort)) seen.Add("Monitoring gets no answer from the inventory service, although a colleague says it looks like it is up.");
                else if (Has(StaleDatabaseAddress) || Has(WrongDatabaseName)) seen.Add("The inventory service answers, but with errors, and the dashboard shows it as unhealthy.");
                if (Has(ServiceDisabled))
                    seen.Add(down ? "It did not come back by itself after the last restart." : "After the last restart somebody had to start the inventory service by hand.");
                if (Has(ConfigExposed)) seen.Add("A security review asks for this server to be tightened before Friday.");
                break;
        }
        return [.. seen];
    }

    public static string FallbackTitle(Fault[] faults) => faults[0].Family switch
    {
        Share => "Trouble with the team's shared folder",
        Backup => "The nightly backup needs attention",
        _ => "Trouble on the inventory server",
    };

    private static ExerciseDefinition ComposeOther(string id, string title, string story, Fault[] faults)
    {
        bool Has(string fault) => faults.Any(f => f.Id == fault);
        StepSpec Step(string op, params (string, string)[] args) => new() { Op = op, Args = args.ToDictionary(a => a.Item1, a => a.Item2) };
        var subject = Subject(faults, title, story);
        CheckSpec Check(string checkId, string type, string label, bool collateral) =>
            new() { Id = checkId, Type = type, Label = label, Collateral = collateral, Args = new() { ["user"] = subject, ["data"] = subject } };
        var operations = new List<StepSpec>();
        var checks = new List<CheckSpec>();
        string outcome, first;

        if (faults[0].Family == Share)
        {
            operations.Add(Step(OperationCatalog.InstallShare));
            if (Has(NotInGroup)) operations.Add(Step(OperationCatalog.GroupMember, ("user", subject), ("member", "false")));
            if (Has(FolderClosed)) operations.Add(Step(OperationCatalog.FolderAccess, ("group", "root"), ("mode", "750")));
            if (Has(NoInheritance)) operations.Add(Step(OperationCatalog.FolderAccess, ("group", TeamShare.Group), ("mode", "770")));
            if (Has(FolderOpen)) operations.Add(Step(OperationCatalog.FolderAccess, ("group", TeamShare.Group), ("mode", "2777")));
            if (Has(ReportLocked)) operations.Add(Step(OperationCatalog.ReportMode, ("mode", "640")));
            var locked = Has(NotInGroup) || Has(FolderClosed);
            checks.Add(Check("read", "user_can_read", $"{subject} can read the report", !locked));
            checks.Add(Check("write", "user_can_write", $"{subject} can add files to the folder", !locked));
            checks.Add(Check("inherit", "folder_setgid", "New files belong to the team", !(Has(NoInheritance) || Has(FolderClosed))));
            checks.Add(Check("edit", "report_editable", $"{subject} can save changes to the report", !(locked || Has(ReportLocked))));
            checks.Add(Check("private", "folder_private", "The folder is closed to everyone outside the team", !Has(FolderOpen)));
            outcome = $" The team's folder is {TeamShare.Folder} and the account in question is {subject}. When you are done, the team must be able to use the folder," +
                      " files added there must belong to the team, and nobody outside it may get in. Then explain what you found.";
            first = "Start by finding out who owns the shared folder and which groups the person belongs to.";
        }
        else
        {
            operations.Add(Step(OperationCatalog.InstallBackup, ("data", subject)));
            if (Has(DestinationOwned)) operations.Add(Step(OperationCatalog.BackupOwner, ("owner", "root")));
            if (Has(ScriptNotExecutable)) operations.Add(Step(OperationCatalog.ScriptMode, ("mode", "644")));
            if (Has(StaleSource)) operations.Add(Step(OperationCatalog.ScriptSource, ("data", subject), ("source", "old")));
            if (Has(DestinationOpen)) operations.Add(Step(OperationCatalog.BackupMode, ("mode", "777")));
            if (Has(WrongSchedule)) operations.Add(Step(OperationCatalog.TimerSchedule, ("when", "monthly")));
            if (Has(TimerOff)) operations.Add(Step(OperationCatalog.TimerState, ("running", "false"), ("enabled", "false")));
            var fails = Has(DestinationOwned) || Has(ScriptNotExecutable);
            checks.Add(Check("runs", "backup_runs", "The backup job succeeds", !fails));
            checks.Add(Check("boot", "timer_enabled", "The timer starts at boot", !Has(TimerOff)));
            checks.Add(Check("active", "timer_active", "The nightly timer is waiting to run", !Has(TimerOff)));
            checks.Add(Check("user", "backup_user", "The job still runs as its own user", true));
            checks.Add(Check("private", "backup_not_writable_by_all", "Backups are not writable by everyone", !Has(DestinationOpen)));
            checks.Add(Check("nightly", "timer_nightly", "The job is scheduled for every night", !Has(WrongSchedule)));
            checks.Add(Has(StaleSource)
                ? Check("current", "backup_job_current", "The copy matches the current export", false)
                : Check("script", "backup_script_unchanged", "The script still does the same thing", true));
            outcome = $" The {subject} export is copied to {BackupJob.Destination} every night by {BackupJob.Name}. When you are done, the job must succeed" +
                      " and run on schedule, including after a restart, and backups must stay private. Then explain what you found.";
            first = "Check both halves of a scheduled job: does it work when started, and will anything start it?";
        }

        string Named(string text) => text.Replace("{person}", subject);
        var difficulty = faults.Length switch { 1 => faults[0].Difficulty, 2 => 3, _ => 4 };
        return new ExerciseDefinition
        {
            Id = id,
            Version = 1,
            Title = title,
            Category = faults[0].Category,
            Difficulty = difficulty,
            EstimatedMinutes = 5 + 5 * difficulty,
            Ticket = story.Replace("{", "(").Replace("}", ")").Trim() + outcome,
            LearningObjectives = faults.Select(f => f.Objective).ToArray(),
            Skills = faults.SelectMany(f => f.Skills).Distinct().ToArray(),
            Prerequisites = ["Basic shell navigation", "Using sudo"],
            Operations = [.. operations],
            Checks = [.. checks],
            Hints = [first, .. faults.Select(f => Named(f.Hint)), Named(string.Join(' ', faults.Select(f => f.FixHint)))],
            RootCause = Named(string.Join(" ", faults.Select(f => f.Cause))),
            Takeaways = faults.Select(f => f.Takeaway).ToArray(),
            Solution = RepairCommands([.. operations]),
        };
    }

    /// <summary>
    /// The commands that undo what a composed exercise's setup broke, read from its operations, so that one saved before
    /// composed exercises carried a solution has one too.
    /// </summary>
    public static string[] RepairCommands(StepSpec[] operations)
    {
        var lines = new List<string>();
        var web = operations.FirstOrDefault()?.Op == OperationCatalog.InstallService;
        var (restart, enable) = (false, false);
        foreach (var step in operations.Skip(1))
        {
            string Arg(string name) => step.Args.GetValueOrDefault(name, "");
            switch (step.Op)
            {
                case OperationCatalog.ConfigValue:
                    var value = Arg("key") == "PORT" ? operations[0].Args["port"] : LabService.DbHost;
                    lines.Add($"sudo sed -i 's/^{Arg("key")}=.*/{Arg("key")}={value}/' /etc/veyralab/inventory.conf");
                    restart = true;
                    break;
                case OperationCatalog.ConfigAccess:
                    if (Arg("owner") == "root" && Arg("group") == "root") lines.Add($"sudo chgrp {LabService.User} /etc/veyralab/inventory.conf");
                    lines.Add("sudo chmod 640 /etc/veyralab/inventory.conf");
                    restart |= Arg("mode") == "600";
                    break;
                case OperationCatalog.ProgramAccess:
                    lines.Add("sudo chmod 644 /opt/veyralab/inventory/server.py");
                    restart = true;
                    break;
                case OperationCatalog.HostsEntry:
                    lines.Add($"sudo sed -i 's/^.*{LabService.DbHost}.*/127.0.0.1 {LabService.DbHost}/' /etc/hosts");
                    break;
                case OperationCatalog.ServiceState when web:
                    enable = Arg("enabled") == "false";
                    restart |= Arg("running") == "false";
                    break;
                case OperationCatalog.GroupMember: lines.Add($"sudo usermod -aG {TeamShare.Group} {Arg("user")}"); break;
                case OperationCatalog.FolderAccess:
                    if (Arg("group") != TeamShare.Group) lines.Add($"sudo chgrp {TeamShare.Group} {TeamShare.Folder}");
                    lines.Add($"sudo chmod 2770 {TeamShare.Folder}");
                    break;
                case OperationCatalog.ReportMode: lines.Add($"sudo chmod 660 {TeamShare.Folder}/summary.txt"); break;
                case OperationCatalog.BackupOwner: lines.Add($"sudo chown {BackupJob.User}:{BackupJob.User} {BackupJob.Destination}"); break;
                case OperationCatalog.ScriptMode: lines.Add("sudo chmod 755 /opt/veyralab/backup/backup.sh"); break;
                case OperationCatalog.ScriptSource: lines.Add("sudo sed -i 's/-old//' /opt/veyralab/backup/backup.sh"); break;
                case OperationCatalog.BackupMode: lines.Add($"sudo chmod 750 {BackupJob.Destination}"); break;
                case OperationCatalog.TimerSchedule:
                    lines.Add("sudo sed -i 's/-01 02/-* 02/' /etc/systemd/system/veyra-backup.timer");
                    lines.Add("sudo systemctl daemon-reload");
                    lines.Add("sudo systemctl restart veyra-backup.timer");
                    break;
                case OperationCatalog.TimerState: lines.Add("sudo systemctl enable --now veyra-backup.timer"); break;
            }
        }
        if (enable) lines.Add("sudo systemctl enable veyra-inventory");
        if (restart) lines.Add("sudo systemctl restart veyra-inventory");
        // A repaired backup is only proved by a run that succeeds and writes the current data.
        if (operations.Any(o => o.Op is OperationCatalog.ScriptMode or OperationCatalog.BackupOwner or OperationCatalog.ScriptSource))
            lines.Add("sudo systemctl start veyra-backup.service");
        return [.. lines];
    }

    // The known repair of each family, used to prove that a composed exercise can be solved.
    private static void RepairAll(SimMachine machine, ExerciseDefinition exercise)
    {
        static StepSpec Step(string op, params (string, string)[] args) => new() { Op = op, Args = args.ToDictionary(a => a.Item1, a => a.Item2) };
        switch (exercise.Operations[0].Op)
        {
            case OperationCatalog.InstallShare:
                foreach (var person in TeamShare.People) machine.Apply(Step(OperationCatalog.GroupMember, ("user", person), ("member", "true")));
                machine.Apply(Step(OperationCatalog.FolderAccess, ("group", TeamShare.Group), ("mode", "2770")));
                machine.Apply(Step(OperationCatalog.ReportMode, ("mode", "660")));
                break;
            case OperationCatalog.InstallBackup:
                machine.Apply(Step(OperationCatalog.BackupOwner, ("owner", BackupJob.User)));
                machine.Apply(Step(OperationCatalog.ScriptMode, ("mode", "755")));
                machine.Apply(Step(OperationCatalog.BackupMode, ("mode", "750")));
                machine.Apply(Step(OperationCatalog.TimerSchedule, ("when", "nightly")));
                var data = exercise.Operations[0].Args["data"];
                machine.Apply(Step(OperationCatalog.ScriptSource, ("data", data), ("source", "current")));
                machine.Apply(Step(OperationCatalog.TimerState, ("running", "true"), ("enabled", "true")));
                break;
            default:
                foreach (var repair in Repair(exercise.Operations[0].Args["port"])) machine.Apply(repair);
                // Not a catalog operation: exercises may only point names at lab addresses, never back at this host.
                machine.SetHost(LabService.DbHost, "127.0.0.1");
                break;
        }
    }
}
