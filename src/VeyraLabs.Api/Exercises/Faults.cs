
namespace VeyraLabs.Api.Exercises;

/// <summary>
/// One way the practice server can be broken. A generated exercise is a choice of these: the application,
/// not the model, decides which operations run, how success is checked and what the root cause was.
/// </summary>
public sealed record Fault(string Id, string Label, string About, int Difficulty, string Category, string[] Skills,
    string Objective, string Symptom, string Hint, string FixHint, string Cause, string[] Gives, string Takeaway = "", string Family = FaultCatalog.Web);

public static partial class FaultCatalog
{
    public const string Web = "web", Share = "share", Backup = "backup";

    public const string ConfigUnreadable = "config-unreadable";
    public const string ConfigExposed = "config-exposed";
    public const string ServiceDisabled = "service-disabled";
    public const string ServiceStopped = "service-stopped";
    public const string StaleDatabaseAddress = "stale-db-address";
    public const string WrongDatabaseName = "wrong-db-name";
    public const string WrongPort = "wrong-port";
    public const string ProgramUnreadable = "program-unreadable";

    public const int MaximumFaults = 3;

    /// <summary><c>Gives</c> lists words that would hand the learner the answer, so a ticket may not use them.</summary>
    public static readonly Fault[] All =
    [
        new(ConfigUnreadable, "Service cannot read its settings", "the settings file is owned so the service user cannot read it; the service dies at startup",
            2, "Linux administration", ["linux-permissions", "systemd", "log-analysis"],
            "Reason about which user a service runs as and what it can read",
            "The inventory API stopped answering after last night's maintenance window.",
            "Read the journal. Note which file the service was opening, and which user the unit runs as.",
            "Give the veyrasvc group read access to /etc/veyralab/inventory.conf (group veyrasvc, mode 640), then restart.",
            "The settings file was owned by root:root with mode 600, so the service user veyrasvc could not read it and the process exited at startup.",
            ["permission", "chmod", "chown", "unreadable", "cannot read", "ownership"],
            "When a service dies at startup, the journal names the file; compare that file's owner and mode with the unit's User=."),
        new(ConfigExposed, "Secret readable by every user", "security audit: the settings file holding an API token is world-readable; nothing is visibly broken",
            2, "Security hardening", ["linux-permissions"],
            "Protect a secret without breaking the service that needs it",
            "A security review flagged this server and asks for it to be tightened before Friday.",
            "Ask what on this server holds a secret, and who on the machine is able to read it.",
            "Remove world access from /etc/veyralab/inventory.conf (group veyrasvc, mode 640).",
            "The settings file with the API token had mode 644, so every user on the server could read the secret.",
            ["permission", "chmod", "world-readable", "api token", "api_token", "mode 6"],
            "ls -l shows who can read a secret. Nothing has to be broken for it to be a problem."),
        new(ServiceDisabled, "Service does not start at boot", "the service runs now but is disabled, so it will not come back after a reboot",
            1, "Linux administration", ["systemd"],
            "Make a service persist across reboots",
            "The operations team reports the inventory API has to be started by hand after every restart of the server.",
            "Compare what the service is doing now with what it is set to do at the next boot.",
            "Run sudo systemctl enable veyra-inventory.",
            "The unit was disabled, so the service would not come back after a reboot.",
            ["disabled", "systemctl enable", "not enabled"],
            "Running now and starting at boot are separate: check is-active and is-enabled."),
        new(ServiceStopped, "Service left stopped", "the service was stopped and never started again",
            1, "Linux administration", ["systemd", "log-analysis"],
            "Check a service's state before changing anything",
            "The inventory API stopped answering and nobody has touched it since.",
            "Ask systemd what state veyra-inventory is in.",
            "Start veyra-inventory with systemctl.",
            "The service had been stopped and was never started again.",
            ["service is stopped", "service was stopped", "left stopped", "systemctl start"],
            "Ask systemctl status before changing anything: inactive and failed mean different things."),
        new(StaleDatabaseAddress, "Database name points at an old address", "/etc/hosts maps the database name to a stale address, so health checks return errors",
            2, "Networking", ["name-resolution", "networking", "log-analysis"],
            "Check how a hostname actually resolves on a Linux host",
            "The warehouse dashboard shows the inventory API as unhealthy. The database team says their side is fine.",
            "The journal names a host the service cannot reach. Find out what address that name turns into on this machine.",
            "Point db.veyra.internal at 127.0.0.1 in /etc/hosts.",
            "A stale /etc/hosts entry mapped db.veyra.internal to {stale}. /etc/hosts is consulted before DNS, so the service connected to the wrong place.",
            ["/etc/hosts", "hosts file", "stale address", "stale entry", "name resolution", "dns entry"],
            "getent hosts NAME shows the address a program really gets; /etc/hosts wins over DNS."),
        new(WrongDatabaseName, "Wrong database host in the settings", "the settings file names a database host that does not exist",
            2, "Service troubleshooting", ["name-resolution", "log-analysis"],
            "Trace a failing dependency back to the setting that names it",
            "Since a configuration change, the inventory API reports errors.",
            "The journal names the host the service is trying to reach. Is it the name you expect, and where does that name come from?",
            "Set DB_HOST=db.veyra.internal in /etc/veyralab/inventory.conf and restart the service.",
            "DB_HOST in the settings file named {wrongName}, which does not resolve, so the service could not reach its database.",
            ["db_host", "wrong hostname", "wrong host name", "inventory.conf", "typo"],
            "A running service can still be unhealthy. Call it, then read what it logged."),
        new(WrongPort, "Listening on the wrong port", "the settings file has the wrong port, so nothing answers where monitoring looks",
            2, "Networking", ["networking", "systemd", "log-analysis"],
            "Find where a service is really listening",
            "Monitoring gets no answer from the inventory API, although someone on the team insists the service is fine.",
            "Find out which ports are actually listening on this machine and compare with what monitoring expects.",
            "Set PORT={port} in /etc/veyralab/inventory.conf and restart the service.",
            "PORT in the settings file was {wrongPort} rather than {port}, so the service listened where nobody was looking.",
            ["wrong port", "port=", "port number", "inventory.conf"],
            "sudo ss -tlnp shows what is really listening, and on which port."),
        new(ProgramUnreadable, "Service cannot read its own program", "the program file is locked to root, so the service user cannot run it",
            2, "Linux administration", ["linux-permissions", "systemd", "log-analysis"],
            "Read a startup failure that happens before the application runs",
            "The inventory API will not start since a hardening script was run on the server.",
            "Read the journal. Which file failed to open, and who is allowed to read it?",
            "Run sudo chmod 644 /opt/veyralab/inventory/server.py, then start the service.",
            "The program file had mode 600 and belonged to root, so the service user could not open it and the service exited at startup.",
            ["permission", "chmod", "server.py", "unreadable", "cannot read"],
            "A service needs to read its program as well as its settings."),
        .. TeamAndBackup,
    ];

    private static readonly (string, string)[] Exclusive = [(ConfigUnreadable, ConfigExposed), (FolderClosed, NoInheritance),
        (FolderOpen, FolderClosed), (FolderOpen, NoInheritance), (DestinationOpen, DestinationOwned)];

    private static readonly Dictionary<string, string[]> Pools = new()
    {
        ["port"] = ["8080", "8085", "8090", "9000", "9090"],
        ["wrongPort"] = ["8181", "8888", "9191", "8999", "9999"],
        ["stale"] = ["10.66.4.17", "10.66.20.5", "10.66.7.42", "10.66.31.9", "10.66.2.9"],
        ["wrongName"] = ["db-old.veyra.internal", "database.veyra.internal", "db1.veyra.internal", "dbs.veyra.internal", "db-new.veyra.internal"],
    };

    public static Fault? Find(string id) => All.FirstOrDefault(f => f.Id == id);

    /// <summary>Known faults only, all of one family, no duplicates or clashes, at most three. Anything else is dropped.</summary>
    public static Fault[] Choose(IEnumerable<string> ids)
    {
        var chosen = new List<Fault>();
        foreach (var id in ids)
        {
            if (Find(id) is not { } fault || chosen.Contains(fault) || chosen.Count == MaximumFaults) continue;
            if (chosen.Count > 0 && fault.Family != chosen[0].Family) continue;
            if (Exclusive.Any(pair => (pair.Item1 == id && chosen.Any(c => c.Id == pair.Item2))
                                      || (pair.Item2 == id && chosen.Any(c => c.Id == pair.Item1)))) continue;
            chosen.Add(fault);
        }
        // A stable order, so the same choice always builds the same exercise.
        return chosen.OrderBy(f => Array.IndexOf(All, f)).ToArray();
    }

    public static bool GivesAway(string text, IEnumerable<Fault> faults) =>
        faults.SelectMany(f => f.Gives).Append("root cause").Any(word => text.Contains(word, StringComparison.OrdinalIgnoreCase));

    /// <summary>Builds a complete definition in the shared exercise format from a title, a ticket and chosen faults.</summary>
    public static ExerciseDefinition Compose(string id, string title, string story, Fault[] faults)
    {
        if (faults.Length == 0) throw new InvalidDataException("An exercise needs at least one fault.");
        if (faults[0].Family != Web) return ComposeOther(id, title, story, faults);
        bool Has(string fault) => faults.Any(f => f.Id == fault);
        StepSpec Step(string op, params (string, string)[] args) => new() { Op = op, Args = args.ToDictionary(a => a.Item1, a => a.Item2) };
        CheckSpec Check(string checkId, string type, string label, bool collateral) => new() { Id = checkId, Type = type, Label = label, Collateral = collateral };

        // Order matters: install, then settings and files, then the service, so that it starts with the faults in place.
        var operations = new List<StepSpec> { Step(OperationCatalog.InstallService, ("port", "{port}")) };
        if (Has(WrongPort)) operations.Add(Step(OperationCatalog.ConfigValue, ("key", "PORT"), ("value", "{wrongPort}")));
        if (Has(WrongDatabaseName)) operations.Add(Step(OperationCatalog.ConfigValue, ("key", "DB_HOST"), ("value", "{wrongName}")));
        if (Has(ConfigUnreadable)) operations.Add(Step(OperationCatalog.ConfigAccess, ("owner", "root"), ("group", "root"), ("mode", "600")));
        if (Has(ConfigExposed)) operations.Add(Step(OperationCatalog.ConfigAccess, ("owner", "root"), ("group", LabService.User), ("mode", "644")));
        if (Has(ProgramUnreadable)) operations.Add(Step(OperationCatalog.ProgramAccess, ("mode", "600")));
        if (Has(StaleDatabaseAddress)) operations.Add(Step(OperationCatalog.HostsEntry, ("name", LabService.DbHost), ("address", "{stale}")));
        operations.Add(Step(OperationCatalog.ServiceState,
            ("running", Has(ServiceStopped) ? "false" : "true"), ("enabled", Has(ServiceDisabled) ? "false" : "true")));

        var checks = new List<CheckSpec>
        {
            // What already holds at the start is a side effect to protect, not something that earns points.
            Check("running", "service_active", "The service is running", !(Has(ServiceStopped) || Has(ConfigUnreadable) || Has(ProgramUnreadable))),
            Check("boot", "service_enabled", Has(ServiceDisabled) ? "The service starts at boot" : "Still starts at boot", !Has(ServiceDisabled)),
            Check("name", "name_resolves_locally", "The database name resolves to this host", !Has(StaleDatabaseAddress)),
            new() { Id = "health", Type = "http_health", Label = "Health check returns 200 on port {port}", Args = new() { ["port"] = "{port}" },
                Collateral = faults.All(f => f.Id is ConfigExposed or ServiceDisabled) },
            Check("user", "service_user", "Still runs as its own unprivileged user", true),
            Check("private", "config_private", "Config with the API token is not readable by everyone", !Has(ConfigExposed)),
            Check("code", "program_unchanged", "Application code left unmodified", true),
        };

        var used = operations.SelectMany(o => o.Args.Values).Where(v => v.StartsWith('{')).Select(v => v.Trim('{', '}')).Distinct();
        var hints = new List<string> { "Start with what systemd says about veyra-inventory, then call the health endpoint yourself and read the journal." };
        hints.AddRange(faults.Select(f => f.Hint));
        hints.Add(string.Join(' ', faults.Select(f => f.FixHint)));

        var difficulty = faults.Length switch { 1 => faults[0].Difficulty, 2 => 3, _ => 4 };
        var skills = faults.SelectMany(f => f.Skills).Distinct().ToArray();
        return new ExerciseDefinition
        {
            Id = id,
            Version = 1,
            Title = title,
            Category = faults.Length == 1 ? faults[0].Category : "Service troubleshooting",
            Difficulty = difficulty,
            EstimatedMinutes = 5 + 5 * difficulty,
            Ticket = story.Replace("{", "(").Replace("}", ")").Trim() +
                     $" The database runs on this server under the name {LabService.DbHost}." +
                     " When you are done, http://127.0.0.1:{port}/health must return 200, the service must survive a reboot and nothing may be left less secure than it should be." +
                     " Then explain what you found.",
            LearningObjectives = faults.Select(f => f.Objective).ToArray(),
            Skills = skills,
            Prerequisites = ["Basic shell navigation", "Using sudo"],
            Variables = used.ToDictionary(v => v, v => Pools[v]),
            Operations = [.. operations],
            Checks = [.. checks],
            Hints = [.. hints],
            RootCause = string.Join(" ", faults.Select(f => f.Cause)),
            Takeaways = faults.Select(f => f.Takeaway).ToArray(),
            Solution = RepairCommands([.. operations]),
        };
    }

    /// <summary>
    /// Proof that an exercise can be played, not only that it parses: on a simulated server every variation
    /// must start out broken, and the known repair must satisfy every check.
    /// </summary>
    public static async Task RequirePlayableAsync(ExerciseDefinition definition)
    {
        ExerciseLibrary.Validate(definition);
        for (var seed = 1; seed <= 5; seed++)
        {
            var exercise = ExerciseLibrary.Instantiate(definition, seed);
            var lab = new SimulatedLab();
            foreach (var step in exercise.Operations) lab.Machine.Apply(step);
            var probes = exercise.Checks.Select(c => CheckCatalog.Probe(c.Condition)).ToArray();
            async Task<bool[]> Run()
            {
                var outputs = await lab.RunChecksAsync(probes.Select(p => p.Command).ToArray(), CancellationToken.None);
                return probes.Select((p, i) => p.Passes(outputs[i])).ToArray();
            }

            var broken = await Run();
            if (exercise.Checks.Select((c, i) => c.Collateral || broken[i]).All(ok => ok))
                throw new InvalidDataException("The faults did not take effect, so there would be nothing to solve.");

            RepairAll(lab.Machine, exercise);
            if ((await Run()).Any(passed => !passed))
                throw new InvalidDataException("The known repair does not satisfy every check, so the exercise could not be solved.");
        }
    }

    private static IEnumerable<StepSpec> Repair(string port)
    {
        static StepSpec Step(string op, params (string, string)[] args) => new() { Op = op, Args = args.ToDictionary(a => a.Item1, a => a.Item2) };
        yield return Step(OperationCatalog.ConfigValue, ("key", "PORT"), ("value", port));
        yield return Step(OperationCatalog.ConfigValue, ("key", "DB_HOST"), ("value", LabService.DbHost));
        yield return Step(OperationCatalog.ConfigAccess, ("owner", "root"), ("group", LabService.User), ("mode", "640"));
        yield return Step(OperationCatalog.ProgramAccess, ("mode", "644"));
        yield return Step(OperationCatalog.ServiceState, ("running", "true"), ("enabled", "true"));
    }
}
