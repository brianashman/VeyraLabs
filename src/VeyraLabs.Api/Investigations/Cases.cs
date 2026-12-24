using System.Collections.Concurrent;
using System.IO.Compression;
using System.Text.Json;

namespace VeyraLabs.Api.Investigations;

/// <summary>
/// An investigation the app offers. The titles and teasers are ours and deliberately neutral, so they never name the
/// answer, and they are known without Veyra so that history and skills always read.
/// </summary>
public sealed record InvestigationKind(string Id, string Title, string Teaser, int Difficulty, int Minutes, string[] Skills,
    int Employees, int Days, string[]? Intruder = null)
{
    /// <summary>What the machines record, as a Veyra sensor posture. Null is the recommended baseline.</summary>
    public string? Posture { get; init; }

    /// <summary>
    /// The detection rule whose alert the request is about, so the logs open on it. Only for a request that already says
    /// what the rule would: opening on anything else would give part of the answer away.
    /// </summary>
    public string? Opens { get; init; }

    /// <summary>A Linux server's logs. Alert shifts and their rules read Windows records only.</summary>
    [System.Text.Json.Serialization.JsonIgnore]
    public bool Linux => Id.StartsWith("linux-", StringComparison.Ordinal);

    public const string Prefix = "veyra.";
    public const string ShiftPrefix = "soc.";
    public string ExerciseId => Id.StartsWith(ShiftPrefix, StringComparison.Ordinal) ? Id : Prefix + Id;

    /// <summary>
    /// A shift on the alert queue. It is not one of the investigations listed with the problems, but attempts, skills and
    /// history treat it like one.
    /// </summary>
    public static readonly InvestigationKind Shift = new("soc.shift", "Alert queue shift",
        "Alerts from several companies. Decide which are real, and report on those.",
        3, 45, ["log-analysis", "authentication", "incident-response"], 0, 0);

    /// <summary>The three built into Veyra, then one for each folder under Investigations/Scenarios.</summary>
    public static readonly InvestigationKind[] All =
    [
        new("rdp-password-spray", "The slow remote desktop server",
            "The office manager says the remote desktop server felt slow one morning. Did anything unusual happen?",
            2, 30, ["log-analysis", "authentication", "incident-response"], 12, 7,
            ["q-attacker-address", "q-operator-address", "q-compromised-account"]),
        new("stale-mobile-lockouts", "The account that keeps locking",
            "An employee's account keeps getting locked out. The help desk has unlocked it more than once.",
            2, 20, ["log-analysis", "authentication"], 10, 5) { Opens = "repeated-lockouts" },
        new("admin-discovery-troubleshooting", "An alert on the server",
            "A detection rule fired on commands run on the remote desktop server. Does this need an incident response?",
            1, 15, ["log-analysis", "incident-response"], 8, 3) { Opens = "discovery-commands" },
        new("linux-web-server-morning", "A name nobody recognises",
            "A Linux web server has an account nobody remembers asking for. Did anything happen to it?",
            2, 25, ["log-analysis", "authentication", "incident-response"], 0, 3,
            ["q-attacker-address", "q-compromised-account", "q-new-account"]),
        new("linux-file-server-night", "Traffic nobody can explain",
            "A Linux file server has started making connections to the internet. Find out what changed.",
            3, 30, ["log-analysis", "authentication", "incident-response"], 0, 3,
            ["q-attacker-address", "q-compromised-account", "q-service", "q-destination"]),
        new("linux-build-server-failures", "A noisy night on the build server",
            "A late sudo session and a run of failed passwords. Does this need an incident response?",
            1, 20, ["log-analysis", "authentication"], 0, 3),
        new(TwoServers.Id, "A service nobody installed",
            "A file server has a new service, and the web server copies backups to it every night. Did anyone get in?",
            3, 35, ["log-analysis", "authentication", "incident-response"], 0, 3,
            ["q-attacker-address", "q-compromised-account", "q-new-account"]),
        .. Added(),
    ];

    private static IEnumerable<InvestigationKind> Added()
    {
        var assembly = typeof(InvestigationKind).Assembly;
        foreach (var name in assembly.GetManifestResourceNames().Where(n => n.StartsWith("investigation/", StringComparison.Ordinal)).Order(StringComparer.Ordinal))
        {
            using var stream = assembly.GetManifestResourceStream(name)!;
            yield return JsonSerializer.Deserialize(stream, AppJson.Default.InvestigationKind)!;
        }
    }

    public static InvestigationKind? Find(string exerciseId) => exerciseId == Shift.ExerciseId ? Shift : All.FirstOrDefault(k => k.ExerciseId == exerciseId);
}

public sealed record CaseOption(string Id, string Text);

/// <summary>One question with its answer. The answer and explanation never leave the server before submission.</summary>
public sealed record CaseQuestion(string Id, string Prompt, string Type, CaseOption[] Options, string[] Hints,
    string Answer, string Explanation, string[] Evidence);

public sealed record LogField(string Name, string Value);

public sealed record LogEvent(string Id, string Time, string Source, string Host, int EventId, string Summary, LogField[] Fields);

/// <summary>Everything about one generated incident except its logs.</summary>
public sealed record CaseFile(string Briefing, string Organization, string Domain, string TimeZone, string WindowStart, int Days,
    string WhatHappened, string[] Objectives, CaseQuestion[] Questions, string[]? MaliciousRecords = null);

public sealed record GeneratedCase(CaseFile File, LogEvent[] Events);

/// <summary>Where incidents come from. Only the Veyra adapter implements it for real.</summary>
public interface IInvestigationSource
{
    bool Available { get; }
    /// <summary>The same kind and seed give the same incident.</summary>
    GeneratedCase Generate(InvestigationKind kind, int seed, CancellationToken cancel);
    /// <summary>Days of one signal for tuning a detection rule.</summary>
    Soc.TuningDays GenerateDays(string signal, int seed);
}

/// <summary>
/// Keeps each attempt's incident on disk, so a later change to Veyra cannot move the answers under an open attempt and
/// finished ones can be reread without Veyra.
/// </summary>
public sealed class CaseStore(string directory)
{
    private readonly ConcurrentDictionary<string, CaseFile> _files = new();
    // Logs are large, so only the last one looked at stays in memory.
    // A record class, so requests reading it at the same time see a whole one.
    private Cached? _events;
    private sealed record Cached(string Id, LogEvent[] Events);

    private string FilePath(string id) => Path.Combine(directory, id + ".json");
    private string LogPath(string id) => Path.Combine(directory, id + ".logs.json.gz");

    public void Save(string id, GeneratedCase generated)
    {
        Directory.CreateDirectory(directory);
        // Written aside first, so a stop part way cannot leave half a case. The case file goes last: Find looks for it.
        using (var file = System.IO.File.Create(LogPath(id) + ".tmp"))
        using (var zip = new GZipStream(file, CompressionLevel.Fastest))
            JsonSerializer.Serialize(zip, generated.Events, AppJson.Default.LogEventArray);
        System.IO.File.Move(LogPath(id) + ".tmp", LogPath(id), true);
        System.IO.File.WriteAllBytes(FilePath(id) + ".tmp", JsonSerializer.SerializeToUtf8Bytes(generated.File, AppJson.Default.CaseFile));
        System.IO.File.Move(FilePath(id) + ".tmp", FilePath(id), true);
        _files[id] = generated.File;
    }

    public CaseFile? Find(string id)
    {
        if (_files.TryGetValue(id, out var known)) return known;
        if (!System.IO.File.Exists(FilePath(id))) return null;
        return _files[id] = JsonSerializer.Deserialize(System.IO.File.ReadAllBytes(FilePath(id)), AppJson.Default.CaseFile)!;
    }

    private string ShiftPath(string id) => Path.Combine(directory, id + ".shift.json");

    public void SaveShift(string id, Soc.Shift shift)
    {
        Directory.CreateDirectory(directory);
        // Written aside first, so a stop part way cannot lose the work already saved.
        var aside = ShiftPath(id) + ".tmp";
        System.IO.File.WriteAllBytes(aside, JsonSerializer.SerializeToUtf8Bytes(shift, AppJson.Default.Shift));
        System.IO.File.Move(aside, ShiftPath(id), true);
    }

    public Soc.Shift? FindShift(string id) => System.IO.File.Exists(ShiftPath(id))
        ? JsonSerializer.Deserialize(System.IO.File.ReadAllBytes(ShiftPath(id)), AppJson.Default.Shift) : null;

    public LogEvent[] Events(string id)
    {
        if (_events is { } cached && cached.Id == id) return cached.Events;
        if (!System.IO.File.Exists(LogPath(id))) throw new LabException("The logs for this investigation are gone.", 410);
        using var file = System.IO.File.OpenRead(LogPath(id));
        using var zip = new GZipStream(file, CompressionMode.Decompress);
        var events = JsonSerializer.Deserialize(zip, AppJson.Default.LogEventArray)!;
        _events = new(id, events);
        return events;
    }

    /// <summary>Drops what is held in memory, after the files are deleted.</summary>
    public void Forget()
    {
        _files.Clear();
        _events = null;
    }

    /// <summary>Drops an attempt's case, or for a shift every case in it.</summary>
    public void Delete(string id)
    {
        if (FindShift(id) is { } shift)
        {
            foreach (var one in shift.Cases) Delete(one.Id);
            System.IO.File.Delete(ShiftPath(id));
        }
        _files.TryRemove(id, out _);
        if (_events?.Id == id) _events = null;
        if (!Directory.Exists(directory)) return;
        System.IO.File.Delete(FilePath(id));
        System.IO.File.Delete(LogPath(id));
    }
}
