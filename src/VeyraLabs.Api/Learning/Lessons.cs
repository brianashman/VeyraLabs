using VeyraLabs.Api.Investigations;
using System.Text.Json;
using System.Text.Json.Serialization;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Api.Learning;

/// <summary>A command in a guided walk-through, what it prints and what to notice.</summary>
public sealed record WalkStep(string Command, string Output, string Note);
/// <summary>One idea of a lesson. <c>Demo</c> names an interactive model in the web app.</summary>
public sealed record LessonPart(string Title, string[] Text, WalkStep[]? Walk = null, string? Demo = null);
public sealed record LessonCheck(string Id, string Prompt, string Answer, string[] Wrong, string Why);

/// <summary>A lesson as written by hand, so what it teaches and its answer key never come from a model.</summary>
public sealed record Lesson(string Id, int Order, string Title, string Skill, int Difficulty, int Minutes, string Summary,
    string[] After, LessonPart[] Parts, LessonCheck[] Checks, string[] Practice)
{
    /// <summary>Investigations that use what the lesson teaches, by folder name.</summary>
    public string[] Investigations { get; init; } = [];
    public string Os { get; init; } = OperatingSystems.Linux;
}

/// <summary>One go at a lesson's knowledge check.</summary>
public sealed record LessonRun(string LessonId, int Right, int Total, DateTimeOffset At)
{
    public bool Passed => Right == Total;
}

public sealed record LessonSummary(string Id, string Title, string Skill, int Difficulty, int Minutes, string Summary,
    bool Completed, bool Tried, string[] Practice);
public sealed record NextLesson(string Id, string Title, string Reason);
public sealed record LessonList(LessonSummary[] Lessons, NextLesson? Next);
public sealed record CheckQuestion(string Id, string Prompt, string[] Options);
public sealed record Practice(string Id, string Title, int Difficulty, bool Project, bool Solved, bool Investigation = false);
public sealed record LessonLink(string Id, string Title);
public sealed record LessonView(string Id, string Title, string Skill, int Difficulty, int Minutes, string Summary,
    LessonPart[] Parts, CheckQuestion[] Checks, Practice[] Practice, LessonLink[] After, LessonLink? Following,
    bool Completed, int Points, string Source);
public sealed record CheckRequest(string[] Choices);
public sealed record CheckedAnswer(bool Correct, string Answer, string Why);
public sealed record LessonResult(int Right, int Total, CheckedAnswer[] Answers, string Skill, double Before, double After);

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
[JsonSerializable(typeof(Lesson))]
[JsonSerializable(typeof(LessonList))]
[JsonSerializable(typeof(LessonView))]
[JsonSerializable(typeof(CheckRequest))]
[JsonSerializable(typeof(LessonResult))]
public sealed partial class LessonJson : JsonSerializerContext;

public static class LessonLibrary
{
    /// <summary>Every lesson, in teaching order. A mistake in a file stops the app, so tests read them all.</summary>
    public static readonly Lesson[] All = Load();

    public static Lesson? Find(string id) => All.FirstOrDefault(l => l.Id == id);

    public static Lesson[] For(string os) => All.Where(l => l.Os == os).ToArray();

    private static Lesson[] Load()
    {
        var assembly = typeof(LessonLibrary).Assembly;
        return assembly.GetManifestResourceNames().Where(n => n.EndsWith(".lesson.json", StringComparison.Ordinal))
            .Select(name =>
            {
                using var stream = assembly.GetManifestResourceStream(name)!;
                try { return JsonSerializer.Deserialize(stream, LessonJson.Default.Lesson)!; }
                catch (JsonException e)
                {
                    // "...Learning.Content.addresses.lesson.json" back to the file an author opens.
                    var file = name[..^".lesson.json".Length].Split('.')[^1] + ".lesson.json";
                    throw new InvalidDataException($"src/VeyraLabs.Api/Learning/Content/{file} line {e.LineNumber + 1}: {e.Message}", e);
                }
            })
            .Concat(Mine.MyContent.Lessons()).OrderBy(l => l.Order).ToArray();
    }
}

/// <summary>Lessons, their knowledge checks and what to read next. Nothing here needs a model.</summary>
public sealed class LessonService(Store store, ExerciseLibrary library)
{
    private static Lesson Get(string id) => LessonLibrary.Find(id) ?? throw new LabException("There is no lesson of that name.", 404);

    public LessonList List()
    {
        var runs = store.LessonRuns().ToLookup(r => r.LessonId);
        var lessons = LessonLibrary.For(library.Os).Select(l => new LessonSummary(l.Id, l.Title, l.Skill, l.Difficulty, l.Minutes, l.Summary,
            runs[l.Id].Any(r => r.Passed), runs[l.Id].Any(), l.Practice)).ToArray();
        return new(lessons, Next(lessons));
    }

    /// <summary>What the learner's own results call for comes first, then the teaching order.</summary>
    private NextLesson? Next(LessonSummary[] lessons)
    {
        var open = lessons.Where(l => !l.Completed).ToArray();
        if (open.Length == 0) return null;
        NextLesson Pick(LessonSummary l, string reason) => new(l.Id, l.Title, reason);

        var done = lessons.Where(l => l.Completed).Select(l => l.Id).ToHashSet();
        bool Ready(LessonSummary l) => Get(l.Id).After.All(done.Contains);

        if (open.FirstOrDefault(l => l.Tried) is { } again) return Pick(again, "You started its check and have not passed it yet.");

        // The newest problem still unresolved points at what to read before trying again.
        var attempts = store.Attempts().Where(a => a.Status == "completed").ToList();
        var solved = attempts.Where(a => a.Resolved).Select(a => a.ExerciseId).ToHashSet();
        if (attempts.LastOrDefault(a => !a.Resolved && !solved.Contains(a.ExerciseId)) is { } failed
            && open.Where(l => l.Practice.Contains(failed.ExerciseId)).OrderByDescending(Ready).FirstOrDefault() is { } before
            && library.Offered(failed.ExerciseId) is { } exercise)
            return Pick(before, $"It covers ground behind \"{exercise.Title}\", which you have not resolved yet.");

        var missed = store.QuestionAnswers().GroupBy(a => a.QuestionId).Select(g => g.Last()).Where(a => !a.Correct)
            .GroupBy(a => a.Skill).OrderByDescending(g => g.Count()).Select(g => g.Key).ToArray();
        foreach (var skill in missed)
            if (open.Where(l => l.Skill == skill).OrderByDescending(Ready).FirstOrDefault() is { } weak)
                return Pick(weak, "You have missed questions on this topic.");

        var first = open.FirstOrDefault(Ready) ?? open[0];
        return Pick(first, done.Count == 0 ? "A good place to start." : "The next one in order.");
    }

    public LessonView View(string id)
    {
        var lesson = Get(id);
        var solved = store.Attempts().Where(a => a.Resolved).Select(a => a.ExerciseId).ToHashSet();
        var practice = lesson.Practice.Select(library.Offered).OfType<ExerciseDefinition>()
            .Select(e => new Practice(e.Id, e.Title, e.Difficulty, e.Project, solved.Contains(e.Id)))
            .Concat(lesson.Investigations.Select(i => InvestigationKind.Find(InvestigationKind.Prefix + i)).OfType<InvestigationKind>()
                .Select(k => new Practice(k.ExerciseId, k.Title, k.Difficulty, false, solved.Contains(k.ExerciseId), Investigation: true)))
            .ToArray();
        var checks = lesson.Checks.Select(c => new CheckQuestion(c.Id, c.Prompt,
            c.Wrong.Append(c.Answer).OrderBy(_ => Random.Shared.Next()).ToArray())).ToArray();
        var course = LessonLibrary.For(lesson.Os);
        var index = Array.IndexOf(course, lesson);
        return new(lesson.Id, lesson.Title, lesson.Skill, lesson.Difficulty, lesson.Minutes, lesson.Summary, lesson.Parts, checks, practice,
            lesson.After.Select(a => new LessonLink(a, Get(a).Title)).ToArray(),
            index + 1 < course.Length ? new(course[index + 1].Id, course[index + 1].Title) : null,
            store.LessonRuns().Any(r => r.LessonId == id && r.Passed), Scoring.LessonPoints, Sources.Lesson(lesson.Id));
    }

    public LessonResult Check(string id, CheckRequest request)
    {
        var lesson = Get(id);
        if (request.Choices is null || request.Choices.Length != lesson.Checks.Length
            || lesson.Checks.Zip(request.Choices).Any(p => p.Second != p.First.Answer && !p.First.Wrong.Contains(p.Second)))
            throw new LabException("Answer every question with one of the choices shown.");
        var answers = lesson.Checks.Zip(request.Choices).Select(p => new CheckedAnswer(p.Second == p.First.Answer, p.First.Answer, p.First.Why)).ToArray();

        double Proficiency() => Scoring.Skills(store.Attempts(), library, store.QuestionAnswers(), store.LessonRuns())
            .FirstOrDefault(s => s.Skill == lesson.Skill)?.Proficiency ?? 0;
        var before = Proficiency();
        var right = answers.Count(a => a.Correct);
        store.AddLessonRun(new(id, right, answers.Length, DateTimeOffset.UtcNow));
        return new(right, answers.Length, answers, lesson.Skill, before, Proficiency());
    }

    /// <summary>The lesson as plain text, for the lab partner to teach from. The check's answers are left out.</summary>
    public static string Text(Lesson lesson) => string.Join("\n\n", lesson.Parts.Select(p =>
        $"{p.Title}\n{string.Join('\n', p.Text)}" +
        string.Concat((p.Walk ?? []).Select(w => $"\n$ {w.Command}\n{w.Output}"))).Prepend($"{lesson.Title}: {lesson.Summary}"));
}

public static class LessonApi
{
    public static void MapLessons(this IEndpointRouteBuilder api)
    {
        api.MapGet("/lessons", (LessonService lessons) => lessons.List());
        api.MapGet("/lessons/{id}", (string id, LessonService lessons) => lessons.View(id));
        api.MapPost("/lessons/{id}/check", (string id, CheckRequest r, LessonService lessons) => lessons.Check(id, r));
    }
}
