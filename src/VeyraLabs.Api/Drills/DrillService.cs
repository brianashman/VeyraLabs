using System.Text.Json.Serialization;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Api.Drills;

public sealed record DrillInfo(string Id, string Topic, string Title);
public sealed record DrillFieldView(string Label, string Kind, string[]? Choices);
public sealed record DrillView(string Id, int Seed, string Topic, string Title, string Prompt, string Output, DrillFieldView[] Fields);
public sealed record DrillAnswerRequest(string Id, int Seed, string[] Answers);
public sealed record DrillFieldResult(bool Correct, string Answer);
public sealed record DrillResult(bool Correct, DrillFieldResult[] Fields, string Explanation,
    string Skill = "", double Before = 0, double After = 0);

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
[JsonSerializable(typeof(DrillInfo[]))]
[JsonSerializable(typeof(DrillView))]
[JsonSerializable(typeof(DrillAnswerRequest))]
[JsonSerializable(typeof(DrillResult))]
public sealed partial class DrillJson : JsonSerializerContext;

/// <summary>
/// Generated networking practice. The answers are computed with the question, never by a model. Nothing is stored:
/// the seed rebuilds the drill when it is graded.
/// </summary>
public static class Drills
{
    public static readonly DrillKind[] All = [.. SubnetDrills.All, .. NameDrills.All, .. TrafficDrills.All];

    public static DrillView View(string id, int seed)
    {
        var (kind, drill) = Make(id, seed);
        return new(kind.Id, seed, kind.Topic, kind.Title, drill.Prompt, drill.Output,
            [.. drill.Fields.Select(f => new DrillFieldView(f.Label, f.Kind, f.Choices))]);
    }

    public static DrillResult Grade(DrillAnswerRequest request)
    {
        var (_, drill) = Make(request.Id, request.Seed);
        if (request.Answers is null || request.Answers.Length != drill.Fields.Length) throw new LabException("Answer every part of the drill.");
        var fields = drill.Fields.Select((f, i) => new DrillFieldResult(Matches(f, request.Answers[i] ?? ""), f.Answer)).ToArray();
        return new(fields.All(f => f.Correct), fields, drill.Explanation);
    }

    public static DrillResult Grade(DrillAnswerRequest request, Store store, ExerciseLibrary library)
    {
        var (kind, drill) = Make(request.Id, request.Seed);
        var graded = Grade(request);
        const string skill = "networking";
        double Proficiency() => Scoring.Skills(store.Attempts(), library, store.QuestionAnswers(), store.LessonRuns())
            .FirstOrDefault(s => s.Skill == skill)?.Proficiency ?? 0;
        var before = Proficiency();
        store.AddQuestionAnswer(new(
            $"drill.{kind.Id}.{request.Seed}", skill, 2, graded.Correct, DateTimeOffset.UtcNow,
            drill.Prompt,
            string.Join(", ", request.Answers.Select(a => (a ?? "").Trim())),
            string.Join(", ", drill.Fields.Select(f => f.Answer)),
            "drill"));
        return graded with { Skill = skill, Before = before, After = Proficiency() };
    }

    /// <summary>Exact, apart from what does not change the value: spaces, letter case, a final dot, a leading slash.</summary>
    public static bool Matches(DrillField field, string given)
    {
        var (want, got) = (field.Answer.Trim(), given.Trim());
        switch (field.Kind)
        {
            case "number":
                return long.TryParse(got.TrimStart('/').Replace(",", ""), out var a) && long.TryParse(want.TrimStart('/'), out var b) && a == b;
            case "ipv4":
                // IPAddress.TryParse would also take "10.1" for 10.0.0.1, so all four parts are required.
                var parts = got.Split('.');
                return parts.Length == 4 && parts.All(p => byte.TryParse(p, out _)) && string.Join('.', parts.Select(byte.Parse)) == want;
            default:
                return string.Equals(got.TrimEnd('.'), want.TrimEnd('.'), StringComparison.OrdinalIgnoreCase);
        }
    }

    private static (DrillKind, Drill) Make(string id, int seed)
    {
        var kind = All.FirstOrDefault(k => k.Id == id) ?? throw new LabException("There is no drill of that kind.", 404);
        return (kind, kind.Make(new Random(seed)));
    }

    public static void MapDrills(this IEndpointRouteBuilder api)
    {
        api.MapGet("/drills", () => All.Select(k => new DrillInfo(k.Id, k.Topic, k.Title)).ToArray());
        api.MapGet("/drills/{id}", (string id, int? seed) => View(id, seed ?? Random.Shared.Next(1, int.MaxValue)));
        api.MapPost("/drills/answer", (DrillAnswerRequest r, Store store, ExerciseLibrary library) => Grade(r, store, library));
    }
}
