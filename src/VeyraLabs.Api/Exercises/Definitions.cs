using System.Collections.Concurrent;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

using VeyraLabs.Api.Learning;

namespace VeyraLabs.Api.Exercises;

/// <summary>
/// The shared exercise format. Built-in, seeded and (later) AI-generated exercises all use it.
/// It carries no scripts: operations and checks name entries in the approved catalogs.
/// </summary>
public sealed record ExerciseDefinition
{
    public required string Id { get; init; }
    /// <summary>The operating system it is for. See OperatingSystems.</summary>
    public string Os { get; init; } = OperatingSystems.Linux;
    public required int Version { get; init; }
    public required string Title { get; init; }
    public required string Category { get; init; }
    public required int Difficulty { get; init; }
    public required string Ticket { get; init; }
    public required string[] LearningObjectives { get; init; }
    public required string[] Skills { get; init; }
    public string[] Prerequisites { get; init; } = [];
    public int EstimatedMinutes { get; init; } = 15;
    /// <summary>For faults a container cannot hold (boot, kernel, disks): the whole VM is used instead.</summary>
    public bool WholeVm { get; init; }
    /// <summary>Also runs on the built-in simulated server, though its operating system mostly does not.</summary>
    public bool Simulated { get; init; }
    /// <summary>A project: the learner builds something, and its checks are the requirements, shown from the start.</summary>
    public bool Project { get; init; }
    public string[] Deliverables { get; init; } = [];
    public string[] Constraints { get; init; } = [];
    /// <summary>Parameter name to the values a seed may pick from.</summary>
    public Dictionary<string, string[]> Variables { get; init; } = [];
    public required StepSpec[] Operations { get; init; }
    public required CheckSpec[] Checks { get; init; }
    public required string[] Hints { get; init; }
    public required string RootCause { get; init; }
    /// <summary>What is worth remembering, shown only after submission.</summary>
    public string[] Takeaways { get; init; } = [];
    /// <summary>A file in Exercises/Bases that supplies what problems of a kind share. See ExerciseBases.</summary>
    public string? Extends { get; init; }
    /// <summary>Commands that solve it, so one test can prove every problem starts broken and can be fixed.</summary>
    public string[] Solution { get; init; } = [];
    /// <summary>One sentence naming what was wrong, asked back later. Needed only for a fault the question bank does not know.</summary>
    public string Cause { get; init; } = "";
    /// <summary>The sound ways to fix it, shown after submitting. Only for problems that really have more than one.</summary>
    public Approach[] Approaches { get; init; } = [];
}

/// <summary>One way to fix a problem and when to prefer it. Its solution, if any, is tested like the main one.</summary>
public sealed record Approach(string How, string When, string[]? Solution = null);

public sealed record CheckSpec
{
    public required string Id { get; init; }
    public required string Type { get; init; }
    public required string Label { get; init; }
    public Dictionary<string, string> Args { get; init; } = [];
    /// <summary>A side-effect check: failing it means the learner introduced a new problem.</summary>
    public bool Collateral { get; init; }
    /// <summary>The fact to test. Whether it counts, and what it is called, is the exercise's business.</summary>
    [JsonIgnore]
    public ConditionSpec Condition => new() { Type = Type, Args = Args };
}

[JsonSerializable(typeof(ExerciseDefinition))]
[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase, ReadCommentHandling = JsonCommentHandling.Skip)]
public sealed partial class DefinitionJson : JsonSerializerContext;

public sealed partial class ExerciseLibrary
{
    private readonly ConcurrentDictionary<string, ExerciseDefinition> _byId = [];
    // Exercises the learner deleted: kept so that history still reads, but no longer offered.
    private readonly ConcurrentDictionary<string, bool> _hidden = [];
    private readonly ConcurrentDictionary<string, bool> _custom = [];

    public ExerciseLibrary() : this(ReadEmbedded())
    {
        foreach (var def in Mine.MyContent.Problems())
        {
            Validate(def);
            if (!_byId.TryAdd(def.Id, def)) throw new InvalidDataException($"Exercise '{def.Id}' is defined twice.");
        }
    }

    public ExerciseLibrary(IEnumerable<string> documents)
    {
        foreach (var json in documents)
        {
            var def = Read(json);
            Validate(def);
            if (!_byId.TryAdd(def.Id, def)) throw new InvalidDataException($"Exercise '{def.Id}' is defined twice.");
        }
    }

    private static ExerciseDefinition Read(string json)
    {
        var id = IdLine().Match(json) is { Success: true } found ? found.Groups[1].Value : "?";
        try
        {
            return JsonSerializer.Deserialize(ExerciseBases.Expand(json), DefinitionJson.Default.ExerciseDefinition)
                   ?? throw new InvalidDataException("Empty exercise definition.");
        }
        catch (JsonException e)
        {
            // A problem's file is named after its id. A line number counts in the file only without "extends".
            var line = e.LineNumber is { } at && !json.Contains("\"extends\"") ? $" line {at + 1}" : "";
            throw new InvalidDataException($"src/VeyraLabs.Api/Exercises/Content/{id}.exercise.json{line}: {e.Message}", e);
        }
    }

    [GeneratedRegex("\"id\"\\s*:\\s*\"([^\"]+)\"")]
    private static partial Regex IdLine();

    /// <summary>The system chosen in the app. Content of other systems stays, for history, but is not offered.</summary>
    public Func<string> Chosen { get; set; } = () => OperatingSystems.Linux;

    /// <summary>The chosen system, or Linux while the chosen one has nothing to show.</summary>
    public string Os => Chosen() is var id && HasContent(id) ? id : OperatingSystems.Linux;

    public bool HasContent(string os) => OperatingSystems.Find(os) is not null
        && (_byId.Values.Any(d => d.Os == os && !_hidden.ContainsKey(d.Id)) || LessonLibrary.All.Any(l => l.Os == os));

    /// <summary>The problems on offer. Projects are listed apart.</summary>
    public IReadOnlyCollection<ExerciseDefinition> All => Listed(project: false);

    public IReadOnlyCollection<ExerciseDefinition> Projects => Listed(project: true);

    /// <summary>Every problem that came with the app and is still offered, for every system.</summary>
    public ExerciseDefinition[] BuiltIn => _byId.Values.Where(d => !d.Project && !_hidden.ContainsKey(d.Id) && !_custom.ContainsKey(d.Id))
        .OrderBy(d => d.Id, StringComparer.Ordinal).ToArray();

    private ExerciseDefinition[] Listed(bool project)
    {
        var os = Os;
        return _byId.Values.Where(d => d.Project == project && d.Os == os && !_hidden.ContainsKey(d.Id))
            .OrderBy(d => d.Difficulty).ThenBy(d => d.Id).ToArray();
    }

    public bool IsCustom(string id) => _custom.ContainsKey(id);

    /// <summary>Every problem and project on offer, of every system.</summary>
    public ExerciseDefinition[] Offering => _byId.Values.Where(d => !_hidden.ContainsKey(d.Id)).ToArray();

    public ExerciseDefinition[] Removed => _byId.Values.Where(d => _hidden.ContainsKey(d.Id)).OrderBy(d => d.Title).ToArray();

    /// <summary>The exercise, unless the learner deleted it. Use this wherever it would be suggested.</summary>
    public ExerciseDefinition? Offered(string id) => _hidden.ContainsKey(id) ? null : Find(id);

    /// <summary>Adds an exercise made in the studio. It passes the same catalog checks as a built-in one.</summary>
    public void AddCustom(ExerciseDefinition def, bool hidden = false)
    {
        Validate(def);
        _byId[def.Id] = def;
        _custom[def.Id] = true;
        SetHidden(def.Id, hidden);
    }

    /// <summary>Drops a made exercise whose stored copy is deleted.</summary>
    public void Forget(string id)
    {
        if (!_custom.TryRemove(id, out _)) return;
        _byId.TryRemove(id, out _);
        _hidden.TryRemove(id, out _);
    }

    public void SetHidden(string id, bool hidden)
    {
        if (hidden) _hidden[id] = true;
        else _hidden.TryRemove(id, out _);
    }

    public ExerciseDefinition? Find(string? id) => id is null ? null : _byId.GetValueOrDefault(id);

    /// <summary>Picks variable values from the seed and substitutes {name} everywhere the learner or lab sees it.</summary>
    public static ExerciseDefinition Instantiate(ExerciseDefinition def, int seed)
    {
        var values = new Dictionary<string, string>();
        var state = (uint)seed;
        foreach (var (name, options) in def.Variables.OrderBy(v => v.Key, StringComparer.Ordinal))
        {
            // Own generator so a seed means the same thing on every runtime version.
            state = unchecked(state * 1664525u + 1013904223u);
            values[name] = options[(int)((state >> 16) % (uint)options.Length)];
        }

        string Fill(string text) => Placeholder().Replace(text, m => values.GetValueOrDefault(m.Groups[1].Value, m.Value));
        Dictionary<string, string> FillArgs(Dictionary<string, string> args) => args.ToDictionary(a => a.Key, a => Fill(a.Value));

        return def with
        {
            Ticket = Fill(def.Ticket),
            RootCause = Fill(def.RootCause),
            Hints = def.Hints.Select(Fill).ToArray(),
            Solution = def.Solution.Select(Fill).ToArray(),
            Approaches = def.Approaches.Select(a => new Approach(Fill(a.How), Fill(a.When), a.Solution?.Select(Fill).ToArray())).ToArray(),
            Deliverables = def.Deliverables.Select(Fill).ToArray(),
            Constraints = def.Constraints.Select(Fill).ToArray(),
            Operations = def.Operations.Select(o => o with { Args = FillArgs(o.Args) }).ToArray(),
            Checks = def.Checks.Select(c => c with { Label = Fill(c.Label), Args = FillArgs(c.Args) }).ToArray(),
        };
    }

    /// <summary>Rejects definitions that use anything outside the approved catalogs, for every variable value.</summary>
    public static void Validate(ExerciseDefinition def)
    {
        void Require(bool ok, string message)
        {
            if (!ok) throw new InvalidDataException($"Exercise '{def.Id}': {message}");
        }

        Require(def.Difficulty is >= 1 and <= 4, "difficulty must be 1 to 4.");
        Require(def.Operations.Length > 0, "needs at least one operation.");
        Require(def.Checks.Any(c => !c.Collateral), "needs at least one success condition.");
        Require(def.Hints.Length > 0, "needs a hint ladder.");
        Require(def.Skills.Length > 0, "needs at least one skill.");
        Require(!def.Project || def.Deliverables.Length > 0, "a project needs deliverables.");
        Require(def.Variables.Values.All(v => v.Length > 0), "a variable has no values.");

        var catalog = OperatingSystems.Find(def.Os)?.Catalog;
        Require(catalog is not null, $"the app does not support the system '{def.Os}'.");

        // Substitute each variable value in turn so an unsafe value cannot hide behind an unlucky seed.
        var width = def.Variables.Count == 0 ? 1 : def.Variables.Values.Max(v => v.Length);
        for (var i = 0; i < width; i++)
        {
            var pick = def.Variables.ToDictionary(v => v.Key, v => new[] { v.Value[i % v.Value.Length] });
            var concrete = Instantiate(def with { Variables = pick }, 0);
            foreach (var step in concrete.Operations) catalog!.ValidateOperation(step);
            foreach (var check in concrete.Checks) catalog!.Probe(check.Condition);
        }
    }

    private static IEnumerable<string> ReadEmbedded()
    {
        var assembly = typeof(ExerciseLibrary).Assembly;
        foreach (var name in assembly.GetManifestResourceNames().Where(n => n.EndsWith(".exercise.json", StringComparison.Ordinal)).Order())
        {
            using var reader = new StreamReader(assembly.GetManifestResourceStream(name)!);
            yield return reader.ReadToEnd();
        }
    }

    [GeneratedRegex(@"\{([a-zA-Z][a-zA-Z0-9]*)\}")]
    private static partial Regex Placeholder();
}
