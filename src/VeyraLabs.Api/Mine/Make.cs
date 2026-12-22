using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Questions;

namespace VeyraLabs.Api.Mine;

/// <summary>Ways to break the practice server. Type "Do." to see them. Start with one of the Install methods.</summary>
public static class Do
{
    // The inventory web service. Ports are 8000 to 9999.
    public static StepSpec InstallService(int port) => Step(OperationCatalog.InstallService, ("port", $"{port}"));
    /// <summary>owner and group: root or veyrasvc. mode: 600, 640, 644 or 400.</summary>
    public static StepSpec ConfigAccess(string owner, string group, string mode) => Step(OperationCatalog.ConfigAccess, ("owner", owner), ("group", group), ("mode", mode));
    public static StepSpec ServiceState(bool running, bool enabled) => Step(OperationCatalog.ServiceState, ("running", Text(running)), ("enabled", Text(enabled)));
    /// <summary>name ends in .veyra.internal. address starts with 10.66.</summary>
    public static StepSpec HostsEntry(string name, string address) => Step(OperationCatalog.HostsEntry, ("name", name), ("address", address));
    public static StepSpec ServicePort(int port) => Step(OperationCatalog.ConfigValue, ("key", "PORT"), ("value", $"{port}"));
    public static StepSpec DatabaseHost(string name) => Step(OperationCatalog.ConfigValue, ("key", "DB_HOST"), ("value", name));
    /// <summary>mode: 600 or 644.</summary>
    public static StepSpec ProgramAccess(string mode) => Step(OperationCatalog.ProgramAccess, ("mode", mode));

    // The team folder /srv/reports. People are maria, sam and priya.
    public static StepSpec InstallSharedFolder() => Step(OperationCatalog.InstallShare);
    public static StepSpec GroupMember(string user, bool member) => Step(OperationCatalog.GroupMember, ("user", user), ("member", Text(member)));
    /// <summary>group: root or reports. mode: 700, 750, 770, 2770 or 2777.</summary>
    public static StepSpec FolderAccess(string group, string mode) => Step(OperationCatalog.FolderAccess, ("group", group), ("mode", mode));
    /// <summary>mode: 640 or 660.</summary>
    public static StepSpec ReportMode(string mode) => Step(OperationCatalog.ReportMode, ("mode", mode));

    // The nightly backup job. data is orders, invoices or customers.
    public static StepSpec InstallBackup(string data) => Step(OperationCatalog.InstallBackup, ("data", data));
    public static StepSpec TimerState(bool running, bool enabled) => Step(OperationCatalog.TimerState, ("running", Text(running)), ("enabled", Text(enabled)));
    /// <summary>when: nightly or monthly.</summary>
    public static StepSpec TimerSchedule(string when) => Step(OperationCatalog.TimerSchedule, ("when", when));
    /// <summary>mode: 644 or 755.</summary>
    public static StepSpec ScriptMode(string mode) => Step(OperationCatalog.ScriptMode, ("mode", mode));
    /// <summary>source: current or old.</summary>
    public static StepSpec ScriptSource(string data, string source) => Step(OperationCatalog.ScriptSource, ("data", data), ("source", source));
    /// <summary>owner: root or backupsvc.</summary>
    public static StepSpec BackupOwner(string owner) => Step(OperationCatalog.BackupOwner, ("owner", owner));
    /// <summary>mode: 750 or 777.</summary>
    public static StepSpec BackupMode(string mode) => Step(OperationCatalog.BackupMode, ("mode", mode));

    // The lab account "labuser", a member of the group "labops". Install it first, then break one thing.
    public static StepSpec InstallLabUser() => Step(OperationCatalog.InstallLabUser, ("user", LabUser.Name), ("group", LabUser.Group));
    public static StepSpec LabUserLocked(bool locked) => Step(OperationCatalog.SetUserLocked, ("user", LabUser.Name), ("locked", Text(locked)));
    public static StepSpec LabUserExpired(bool expired) => Step(OperationCatalog.SetUserExpired, ("user", LabUser.Name), ("expired", Text(expired)));
    /// <summary>false gives the account /usr/sbin/nologin as its shell.</summary>
    public static StepSpec LabUserCanLogIn(bool canLogIn) => Step(OperationCatalog.SetUserShell, ("user", LabUser.Name), ("shell", canLogIn ? LabUser.BashShell : LabUser.NoLoginShell));
    public static StepSpec LabUserInGroup(bool member) => Step(OperationCatalog.SetLabUserGroup, ("user", LabUser.Name), ("group", LabUser.Group), ("member", Text(member)));

    private static string Text(bool value) => value ? "true" : "false";

    private static StepSpec Step(string op, params (string Name, string Value)[] args) =>
        new() { Op = op, Args = args.ToDictionary(a => a.Name, a => a.Value) };
}

/// <summary>
/// What must be true for the problem to be solved. Type "Expect." to see them. The label is what the learner
/// reads. Add .Keep() to something that already works and must not be broken by the fix.
/// </summary>
public static class Expect
{
    public static CheckSpec ServiceRunning(string label) => Check("service_active", label);
    public static CheckSpec ServiceStartsAtBoot(string label) => Check("service_enabled", label);
    public static CheckSpec ServiceAnswers(int port, string label) => Check("http_health", label, ("port", $"{port}"));
    public static CheckSpec ServiceUserUnchanged(string label) => Check("service_user", label);
    public static CheckSpec ConfigPrivate(string label) => Check("config_private", label);
    public static CheckSpec ProgramUnchanged(string label) => Check("program_unchanged", label);
    public static CheckSpec DatabaseNameResolves(string label) => Check("name_resolves_locally", label);

    public static CheckSpec CanRead(string user, string label) => Check("user_can_read", label, ("user", user));
    public static CheckSpec CanAddFiles(string user, string label) => Check("user_can_write", label, ("user", user));
    public static CheckSpec CanEditReport(string user, string label) => Check("report_editable", label, ("user", user));
    public static CheckSpec FolderPrivate(string label) => Check("folder_private", label);
    public static CheckSpec FolderSharesGroup(string label) => Check("folder_setgid", label);

    public static CheckSpec TimerActive(string label) => Check("timer_active", label);
    public static CheckSpec TimerEnabled(string label) => Check("timer_enabled", label);
    public static CheckSpec TimerNightly(string label) => Check("timer_nightly", label);
    public static CheckSpec BackupRuns(string label) => Check("backup_runs", label);
    public static CheckSpec BackupCurrent(string data, string label) => Check("backup_current", label, ("data", data));
    public static CheckSpec BackupScriptUnchanged(string data, string label) => Check("backup_script_unchanged", label, ("data", data));
    public static CheckSpec BackupUserUnchanged(string label) => Check("backup_user", label);
    public static CheckSpec BackupNotWritableByAll(string label) => Check("backup_not_writable_by_all", label);

    public static CheckSpec LabUserUnlocked(string label) => Check("user_unlocked", label);
    public static CheckSpec LabUserNotExpired(string label) => Check("user_not_expired", label);
    public static CheckSpec LabUserHasBash(string label) => Check("user_shell_bash", label);
    public static CheckSpec LabUserInGroup(string label) => Check("lab_user_in_group", label);

    public static CheckSpec Keep(this CheckSpec check) => check with { Collateral = true };

    private static CheckSpec Check(string type, string label, params (string Name, string Value)[] args) => new()
    {
        // Unique within a problem, so the same check can be made for two people.
        Id = string.Join('-', args.Select(a => a.Value).Prepend(type)),
        Type = type,
        Label = label,
        Args = args.ToDictionary(a => a.Name, a => a.Value),
    };
}

/// <summary>Multiple-choice questions.</summary>
public static class Ask
{
    /// <summary>skill is an id such as linux-permissions or networking. difficulty is 1 to 3.</summary>
    public static Question Question(string id, string skill, int difficulty, string prompt, string answer,
        string[] wrong, string hint, string explanation) =>
        new("mine." + id, skill, difficulty, prompt, answer, wrong, explanation, [], Hint: hint);
}
