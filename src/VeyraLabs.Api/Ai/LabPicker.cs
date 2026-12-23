using VeyraLabs.Api.Exercises;

namespace VeyraLabs.Api.Ai;

/// <summary>
/// One lab the app could set: either a problem written by hand, or a set of catalog faults to compose.
/// Nothing else exists, so no request can produce a fault without a tested repair and checks.
/// </summary>
public sealed record LabCandidate(string System, int Difficulty, ExerciseDefinition? Problem, Fault[] Faults)
{
    public string Key => Problem?.Id ?? string.Join('+', Faults.Select(f => f.Id));
}

/// <summary>Candidates fit the wish. Apart is set instead when the subjects asked for do not go in one lab.</summary>
public sealed record LabChoice(LabCandidate? Lab, string[] Apart, string Note);

public static class LabPicker
{
    private static readonly Dictionary<string, string[]> FaultTopics = new()
    {
        [FaultCatalog.ConfigUnreadable] = ["services", "permissions"],
        [FaultCatalog.ConfigExposed] = ["permissions", "security"],
        [FaultCatalog.ServiceDisabled] = ["services", "boot"],
        [FaultCatalog.ServiceStopped] = ["services"],
        [FaultCatalog.StaleDatabaseAddress] = ["services", "network"],
        [FaultCatalog.WrongDatabaseName] = ["services", "network"],
        [FaultCatalog.WrongPort] = ["services", "network"],
        [FaultCatalog.ProgramUnreadable] = ["services", "permissions"],
        [FaultCatalog.NotInGroup] = ["shared-folder", "accounts"],
        [FaultCatalog.FolderClosed] = ["shared-folder", "permissions"],
        [FaultCatalog.NoInheritance] = ["shared-folder", "permissions"],
        [FaultCatalog.FolderOpen] = ["shared-folder", "permissions", "security"],
        [FaultCatalog.ReportLocked] = ["shared-folder", "permissions"],
        [FaultCatalog.WrongSchedule] = ["jobs"],
        [FaultCatalog.StaleSource] = ["jobs"],
        [FaultCatalog.DestinationOpen] = ["jobs", "permissions", "security"],
        [FaultCatalog.TimerOff] = ["jobs", "boot"],
        [FaultCatalog.ScriptNotExecutable] = ["jobs", "permissions"],
        [FaultCatalog.DestinationOwned] = ["jobs", "permissions"],
    };

    // Read from a problem's id and skills, so a new problem is found without being listed here.
    private static readonly (string Word, string Topic)[] FromId =
    [
        ("inventory", "services"), ("service", "services"), ("process", "performance"), ("process", "services"),
        ("account", "accounts"), ("password", "accounts"), ("share", "shared-folder"), ("entry", "shared-folder"), ("sudo", "sudo"),
        ("backup", "jobs"), ("silent", "jobs"), ("task", "jobs"), ("maintenance", "jobs"), ("disk", "disk"), ("volume", "disk"), ("inodes", "disk"),
        ("firewall", "firewall"), ("zone", "firewall"), ("dns", "network"), ("database", "network"), ("hosts", "network"),
        ("address", "network"), ("port", "network"), ("remoting", "network"), ("web", "web"), ("proxy", "web"), ("page", "web"),
        ("site", "web"), ("upload", "web"), ("repo", "packages"), ("boot", "boot"), ("reboot", "boot"), ("rival", "boot"),
        ("exposed", "security"), ("open", "security"), ("audit", "security"), ("everything", "security"),
    ];

    private static readonly Dictionary<string, string> FromSkill = new()
    {
        ["selinux"] = "selinux", ["linux-permissions"] = "permissions", ["windows-permissions"] = "permissions", ["permissions"] = "permissions",
        ["networking"] = "network", ["name-resolution"] = "network", ["scheduling"] = "jobs", ["windows-scheduling"] = "jobs",
        ["windows-accounts"] = "accounts", ["windows-shares"] = "shared-folder", ["windows-firewall"] = "firewall", ["firewalld"] = "firewall",
        ["disk-space"] = "disk", ["windows-storage"] = "disk", ["lvm"] = "disk", ["dnf"] = "packages", ["web-server"] = "web", ["windows-web"] = "web",
    };

    private static readonly Lazy<LabCandidate[]> Composed = new(() =>
    {
        var ids = FaultCatalog.All.Select(f => f.Id).ToArray();
        var sets = new List<LabCandidate>();
        void Grow(int from, List<string> chosen)
        {
            for (var i = from; i < ids.Length; i++)
            {
                string[] next = [.. chosen, ids[i]];
                var faults = FaultCatalog.Choose(next);
                if (faults.Length != next.Length) continue; // the catalog refuses the combination
                var level = faults.Length switch { 1 => faults[0].Difficulty, 2 => 3, _ => 4 };
                sets.Add(new(OperatingSystems.Linux, level, null, faults));
                if (faults.Length < FaultCatalog.MaximumFaults) Grow(i + 1, [.. next]);
            }
        }
        Grow(0, []);
        return [.. sets];
    });

    public static string[] TopicsOf(ExerciseDefinition problem)
    {
        var words = problem.Id.Split('-');
        return FromId.Where(f => words.Contains(f.Word)).Select(f => f.Topic)
            .Concat(problem.Skills.Select(s => FromSkill.GetValueOrDefault(s)).OfType<string>())
            .Distinct().ToArray();
    }

    public static string[] TopicsOf(LabCandidate lab) =>
        lab.Problem is { } p ? TopicsOf(p) : lab.Faults.SelectMany(f => FaultTopics[f.Id]).Distinct().ToArray();

    public static LabCandidate[] All(IEnumerable<ExerciseDefinition> problems) =>
        [.. problems.Where(p => !p.Project).Select(p => new LabCandidate(p.Os, p.Difficulty, p, [])), .. Composed.Value];

    /// <summary>
    /// Picks one lab for the wish. <paramref name="seen"/> holds keys to avoid while others remain: labs just shown,
    /// and problems already solved.
    /// </summary>
    public static LabChoice Pick(LabWish wish, string current, LabCandidate[] all, IReadOnlySet<string> seen, Random random)
    {
        string[] topics = wish.Topics.Where(t => LabWishes.Topic(t) is not null).Distinct().Take(LabWishes.MaximumTopics).ToArray();
        bool Covers(LabCandidate c) => topics.All(TopicsOf(c).Contains);

        var note = "";
        var pool = all.Where(Covers).ToArray();
        if (pool.Length == 0) return new(null, topics, "");

        // A named system is kept. Otherwise the one being studied, unless only another has the subject.
        var system = wish.System.Length > 0 ? wish.System : pool.Any(c => c.System == current) ? current : pool[0].System;
        if (pool.All(c => c.System != system))
        {
            var other = pool.Any(c => c.System == current) ? current : pool[0].System;
            note = $"{Name(system)} has no lab on that, so this one is for {Name(other)}.";
            system = other;
        }
        pool = pool.Where(c => c.System == system).ToArray();

        // "Several things wrong" is only met by a lab with several faults, or by a hard problem.
        if (wish.Several && pool.Where(c => c.Faults.Length > 1 || c.Problem is { Difficulty: >= 3 }).ToArray() is { Length: > 0 } many)
        {
            pool = many;
            // A messy day is hard, not the hardest there is, unless that was asked for.
            if (wish.Difficulty == 0 && pool.Where(c => c.Difficulty == 3).ToArray() is { Length: > 0 } hard) pool = hard;
        }

        if (wish.Difficulty > 0)
        {
            // The nearest level there is, leaning harder rather than easier when two are as near.
            var level = pool.Select(c => c.Difficulty).Distinct().OrderBy(d => Math.Abs(d - wish.Difficulty)).ThenByDescending(d => d).First();
            if (level != wish.Difficulty)
                note = $"{note} There is no {Level(wish.Difficulty)} lab on that, so this is the nearest: {Level(level)}.".Trim();
            pool = pool.Where(c => c.Difficulty == level).ToArray();
        }

        // Faults outside the subjects asked for only join a set when nothing closer exists.
        if (topics.Length > 0 && pool.Where(c => c.Problem is not null || c.Faults.All(f => FaultTopics[f.Id].Any(topics.Contains))).ToArray() is { Length: > 0 } close)
            pool = close;

        if (pool.Where(c => !seen.Contains(c.Key)).ToArray() is { Length: > 0 } fresh) pool = fresh;

        // Composed sets outnumber written problems many times over, so the two kinds are drawn from evenly.
        var written = pool.Where(c => c.Problem is not null).ToArray();
        var composed = pool.Where(c => c.Problem is null).ToArray();
        var from = written.Length == 0 ? composed : composed.Length == 0 ? written : random.Next(2) == 0 ? written : composed;
        if (from == composed)
        {
            var family = composed.GroupBy(c => c.Faults[0].Family).ToArray();
            from = family[random.Next(family.Length)].ToArray();
        }
        return new(from[random.Next(from.Length)], [], note);
    }

    private static string Name(string system) => OperatingSystems.Find(system)?.Name ?? system;

    public static string Level(int difficulty) => difficulty switch { 1 => "Foundation", 2 => "Intermediate", 3 => "Advanced", _ => "Expert" };
}
