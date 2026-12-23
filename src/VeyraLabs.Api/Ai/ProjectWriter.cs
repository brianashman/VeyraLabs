using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Api.Ai;

public sealed record ProjectRequest(string? Text);

public sealed record WrittenProject(string Id);

/// <summary>
/// Has the loaded model put a new project together. It picks parts from the built-in projects, their details, a title
/// and a short background. The requirements, checks, hints and reference answer stay the app's own.
/// </summary>
public sealed partial class ProjectWriter(AiClient ai, Store store, ExerciseLibrary library)
{
    public const int MaximumRequest = 500;

    private static readonly Dictionary<string, (string Source, string About)> Parts = new()
    {
        ["shared-folder"] = ("project-team-folder", "a group and a folder its members share (users, groups, permissions)"),
        ["web-page"] = ("project-status-page", "a web page served by a systemd service under its own account (web server, services, networking)"),
        ["nightly-backup"] = ("project-nightly-backup", "a script that backs up a data file, run nightly by a systemd service and timer (scripting, automation, scheduling)"),
    };
    private static readonly string[] Teams = ["design", "finance", "support"];
    private static readonly string[] Data = ["orders", "invoices", "customers"];
    private static readonly string[] Ports = ["8081", "8088", "8090"];

    private static JsonObject OneOf(IEnumerable<string> values) =>
        new() { ["type"] = "string", ["enum"] = new JsonArray(values.Select(v => (JsonNode)v).ToArray()) };

    private static JsonObject Schema() => new()
    {
        ["type"] = "object",
        ["additionalProperties"] = false,
        ["required"] = new JsonArray("reply", "parts", "team", "data", "title", "background"),
        ["properties"] = new JsonObject
        {
            ["reply"] = new JsonObject { ["type"] = "string" },
            ["parts"] = new JsonObject { ["type"] = "array", ["items"] = OneOf(Parts.Keys) },
            ["team"] = OneOf(Teams),
            ["data"] = OneOf(Data),
            ["title"] = new JsonObject { ["type"] = "string" },
            ["background"] = new JsonObject { ["type"] = "string" },
        },
    };

    public async Task<WrittenProject> WriteAsync(ProjectRequest request, CancellationToken cancel)
    {
        if (!OperatingSystems.Get(library.Os).Authoring)
            throw new LabException($"Writing a project is not available for {OperatingSystems.Get(library.Os).Name} yet.", 409);
        var asked = (request.Text ?? "").Trim();
        if (asked.Length > MaximumRequest) throw new LabException($"Describe the project in up to {MaximumRequest} characters.");

        var settings = store.AiSettings();
        var model = await ai.ResolveModelAsync(settings, cancel);
        var capabilities = await ai.CapabilitiesAsync(settings, model, cancel);
        var roomy = settings with { MaxTokens = Math.Max(settings.MaxTokens, 3000), Temperature = Math.Max(settings.Temperature, 0.8) };
        var weakest = Scoring.Skills(store.Attempts(), library, store.QuestionAnswers(), store.LessonRuns()).OrderBy(s => s.Proficiency).Take(2).Select(s => s.Skill).ToArray();
        var earlier = library.Projects.Where(p => library.IsCustom(p.Id)).Select(p => p.Title).TakeLast(8).ToArray();
        ChatMessage[] messages =
        [
            new("system", $"""
                You plan a Linux build project for one learner on one Linux server. A project is one to three of these parts and nothing else:
                {string.Join('\n', Parts.Select(p => $"- {p.Key}: {p.Value.About}"))}

                Reply with one JSON object:
                - parts: the parts you chose, each at most once. One for an easy request, two or three for a harder one.
                - team, data: the team and the data file the project is about.
                - title: under eight words, naming what will be built.
                - background: one or two sentences on who needs this and why. No file names, commands, ports or instructions.
                - reply: only when parts is empty, say plainly what this lab cannot do and what it can.
                If the request needs something the parts do not cover (containers, several machines, Windows, a programming language), leave parts empty.
                {(weakest.Length == 0 ? "" : $"If the learner leaves the choice open, favour their weakest skills: {string.Join(", ", weakest)}.")}
                {(earlier.Length == 0 ? "" : $"Do not repeat these earlier titles or their combination of parts: {string.Join("; ", earlier)}.")}
                """),
            new("user", asked.Length > 0 ? asked : "Choose a project for me."),
        ];
        using var json = await ai.CompleteJsonAsync(roomy, model, messages, "project", Schema(), cancel, think: !capabilities.Thinking);
        var root = json.RootElement;

        var parts = root.TryGetProperty("parts", out var list) && list.ValueKind == JsonValueKind.Array
            ? list.EnumerateArray().Where(e => e.ValueKind == JsonValueKind.String).Select(e => e.GetString()!)
                .Where(Parts.ContainsKey).Distinct().ToArray()
            : [];
        if (parts.Length == 0)
            throw new LabException(Text(root, "reply", 600) is { Length: > 0 } reply ? reply : "The model did not choose anything this lab can check. Ask again.", 422);

        string Pick(string name, string[] allowed) =>
            Text(root, name, 40) is var value && allowed.Contains(value) ? value : allowed[Random.Shared.Next(allowed.Length)];
        var background = string.Join(' ', Sentences().Split(Text(root, "background", 400)).Where(s => s.Length > 0 && !Technical().IsMatch(s)));
        var definition = Compose("made-project-" + Guid.NewGuid().ToString("n")[..10], Text(root, "title", 80), background,
            parts, Pick("team", Teams), Pick("data", Data), Ports[Random.Shared.Next(Ports.Length)]);

        library.AddCustom(definition);
        store.SaveCustomExercise(definition.Id, JsonSerializer.Serialize(definition, DefinitionJson.Default.ExerciseDefinition));
        return new(definition.Id);
    }

    /// <summary>Joins built-in projects into one. Every check in it is one that already works on its own.</summary>
    public ExerciseDefinition Compose(string id, string title, string background, string[] parts, string team, string data, string port)
    {
        var chosen = new Dictionary<string, string[]> { ["team"] = [team], ["data"] = [data], ["port"] = [port] };
        var pieces = Parts.Where(p => parts.Contains(p.Key)).Select(p => library.Find(p.Value.Source)!)
            .Select(d => ExerciseLibrary.Instantiate(d with { Variables = chosen.Where(v => d.Variables.ContainsKey(v.Key)).ToDictionary() }, 0))
            .ToArray();
        var several = pieces.Length > 1;
        // One hint level helps with every part, so a learner stuck on the last part need not buy the others' first.
        var hints = Enumerable.Range(0, pieces.Max(p => p.Hints.Length))
            .Select(level => string.Join(' ', pieces.Where(p => level < p.Hints.Length).Select(p => several ? $"{p.Title}: {p.Hints[level]}" : p.Hints[level])))
            .ToArray();

        return pieces[0] with
        {
            Id = id,
            Version = 1,
            Variables = [],
            Title = title.Length > 0 ? title : string.Join(", then ", pieces.Select(p => p.Title)),
            Category = several ? "Several parts" : pieces[0].Category,
            Difficulty = Math.Min(4, pieces.Max(p => p.Difficulty) + (several ? 1 : 0)),
            EstimatedMinutes = pieces.Sum(p => p.EstimatedMinutes),
            Ticket = string.Join("\n\n", new[] { background }.Concat(pieces.Select(p => p.Ticket)).Where(t => t.Length > 0)),
            LearningObjectives = pieces.SelectMany(p => p.LearningObjectives).Distinct().ToArray(),
            Skills = pieces.SelectMany(p => p.Skills).Distinct().ToArray(),
            Prerequisites = pieces.SelectMany(p => p.Prerequisites).Distinct().ToArray(),
            Deliverables = pieces.SelectMany(p => p.Deliverables).ToArray(),
            Constraints = pieces.SelectMany(p => p.Constraints).Distinct().ToArray(),
            Operations = pieces.SelectMany(p => p.Operations).ToArray(),
            Checks = pieces.SelectMany((p, i) => p.Checks.Select(c => c with { Id = $"{i}-{c.Id}" })).ToArray(),
            Hints = hints,
            RootCause = string.Join("\n\n", pieces.Select(p => p.RootCause)),
            Takeaways = pieces.SelectMany(p => p.Takeaways).Distinct().ToArray(),
        };
    }

    private static string Text(JsonElement root, string name, int limit)
    {
        var value = root.ValueKind == JsonValueKind.Object && root.TryGetProperty(name, out var p) && p.ValueKind == JsonValueKind.String
            ? p.GetString()!.Trim() : "";
        return value.Length > limit ? value[..limit] : value;
    }

    [GeneratedRegex(@"(?<=[.!?])\s+")] private static partial Regex Sentences();

    // The app states every path, port and command itself, so the model's versions could only contradict it.
    [GeneratedRegex(@"/|\bsudo\b|\bport\s+\d|\b\d{4}\b|systemctl|chmod", RegexOptions.IgnoreCase)] private static partial Regex Technical();
}
