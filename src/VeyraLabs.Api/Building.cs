using System.Text.Json.Serialization;

using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Investigations;
using VeyraLabs.Api.Learning;
using VeyraLabs.Api.Questions;
using VeyraLabs.Api.Soc;

namespace VeyraLabs.Api;

/// <summary>Whether something has not been started, has been started, or has been done.</summary>
public enum BuildingState
{
    [JsonStringEnumMemberName("new")] New,
    [JsonStringEnumMemberName("begun")] Begun,
    [JsonStringEnumMemberName("done")] Done,
}

/// <summary>One window. <paramref name="To"/> is the page that opens it, and <paramref name="Os"/> the system to switch to first.</summary>
public sealed record BuildingItem(string Title, string Group, int Difficulty, BuildingState State, string To, string? Os);
public sealed record BuildingFloor(string Id, string Name, BuildingItem[] Items);
public sealed record BuildingView(BuildingFloor[] Floors);

/// <summary>
/// The whole app as one building: every piece of content of every system, with how far the learner has got with it.
/// The other lists show only the chosen system, so this one reads the libraries itself.
/// </summary>
public static class Building
{
    public static BuildingView View(Store store, ExerciseLibrary library, QuestionService questions, TuningService tuning)
    {
        var attempts = store.Attempts().ToLookup(a => a.ExerciseId);
        BuildingState Attempted(string id) => attempts[id].Any(a => a.Status == "completed" && a.Resolved) ? BuildingState.Done
            : attempts[id].Any() ? BuildingState.Begun : BuildingState.New;
        string Open(string id, string otherwise) => attempts[id].LastOrDefault(a => a.Status is "active" or "paused") is { } open
            ? $"/attempts/{open.Id}" : otherwise;

        var work = library.Offering.Select(d => ExerciseLibrary.Instantiate(d, 0))
            .OrderBy(d => d.Category, StringComparer.Ordinal).ThenBy(d => d.Difficulty).ThenBy(d => d.Id, StringComparer.Ordinal).ToArray();
        BuildingItem Work(ExerciseDefinition d, string page, string group) => new(d.Title, group, d.Difficulty, Attempted(d.Id),
            Open(d.Id, $"/{page}?start={Uri.EscapeDataString(d.Id)}"), d.Os);

        var runs = store.LessonRuns().ToLookup(r => r.LessonId);
        var lessons = LessonLibrary.All.OrderBy(l => Order(l.Os)).Select(l => new BuildingItem(l.Title, Name(l.Os), l.Difficulty,
            runs[l.Id].Any(r => r.Passed) ? BuildingState.Done : runs[l.Id].Any() ? BuildingState.Begun : BuildingState.New,
            $"/learn/{Uri.EscapeDataString(l.Id)}", l.Os));

        var answers = store.QuestionAnswers().GroupBy(a => a.QuestionId).ToDictionary(g => g.Key, g => g.Last().Correct);
        var held = questions.HeldBack();
        var asked = QuestionBank.All.Concat(store.ModelQuestions()).OrderBy(q => Order(q.Os)).ThenBy(q => q.Skill, StringComparer.Ordinal).ThenBy(q => q.Difficulty)
            .Select(q => new BuildingItem(held(q) ? "Held back while a related problem is open" : q.Prompt, $"{Name(q.Os)}: {q.Skill}", q.Difficulty,
                answers.TryGetValue(q.Id, out var right) ? right ? BuildingState.Done : BuildingState.Begun : BuildingState.New,
                held(q) ? "/problems?view=questions" : $"/problems?view=questions&id={Uri.EscapeDataString(q.Id)}", q.Os));

        var cases = InvestigationKind.All.Select(k => new BuildingItem(k.Title, "Investigations", k.Difficulty, Attempted(k.ExerciseId),
            Open(k.ExerciseId, $"/soc?view=investigations#{k.ExerciseId}"), null));
        var rules = tuning.List().Rules.Select(r => new BuildingItem(r.Rule.Title, "Rule tuning", 0,
            r.Solved.Length >= r.Rule.Goals.Length ? BuildingState.Done : r.Solved.Length > 0 ? BuildingState.Begun : BuildingState.New,
            "/soc?view=tuning", null));

        // The floors from the ground up. A new kind of content is one more line here.
        BuildingFloor[] floors =
        [
            new("lessons", "Lessons", [.. lessons]),
            new("questions", "Questions", [.. asked]),
            .. OperatingSystems.Ids.Select(os => new BuildingFloor($"problems-{os}", $"{Name(os)} problems",
                [.. work.Where(d => d.Os == os && !d.Project).Select(d => Work(d, "problems", d.Category))])),
            new("projects", "Projects", [.. work.Where(d => d.Project).OrderBy(d => Order(d.Os)).Select(d => Work(d, "projects", Name(d.Os)))]),
            new("cases", "Security cases", [.. cases, .. rules]),
        ];
        return new([.. floors.Where(f => f.Items.Length > 0)]);
    }

    private static string Name(string os) => OperatingSystems.Find(os)?.Name ?? os;
    private static int Order(string os) => os == OperatingSystems.Linux ? 0 : os == OperatingSystems.Windows ? 1 : 2;

    public static void MapBuilding(this IEndpointRouteBuilder api) => api.MapGet("/building",
        (Store store, ExerciseLibrary library, QuestionService questions, TuningService tuning) => View(store, library, questions, tuning));
}

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase, UseStringEnumConverter = true)]
[JsonSerializable(typeof(BuildingView))]
public sealed partial class BuildingJson : JsonSerializerContext;
