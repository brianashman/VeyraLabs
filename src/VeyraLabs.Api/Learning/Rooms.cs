using System.Text.Json.Serialization;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Investigations;
using VeyraLabs.Api.Questions;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Api.Learning;

/// <summary>One thing to do in a room. <c>Kind</c> is "lesson", "problem", "project", "investigation" or "questions".</summary>
public sealed record RoomTask(string Kind, string Id, string Title, bool Done, int Count = 0, int Target = 0);
/// <summary><c>Why</c> is set on the one room the learner's own results point at.</summary>
public sealed record Room(string Id, string Skill, int Part, int Parts, int Minutes, RoomTask[] Tasks, string? Why = null)
{
    public int Done => Tasks.Count(t => t.Done);
}

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
[JsonSerializable(typeof(Room))]
[JsonSerializable(typeof(Room[]))]
public sealed partial class RoomJson : JsonSerializerContext;

/// <summary>
/// A room is one topic worked through: read a lesson, use it on a broken server, then answer questions. Rooms are built
/// from the lessons and their practice lists, so they need no model, no files of their own and nothing saved:
/// what is done comes from the learner's history. New content joins them by itself.
/// </summary>
public static class Rooms
{
    public const int LessonsPerRoom = 4;
    public const int QuestionsPerPart = 5;

    public static Room[] Build(ExerciseLibrary library, IReadOnlyList<AttemptRecord> attempts, IEnumerable<LessonRun> runs,
        IEnumerable<QuestionAnswer> answers)
    {
        var solved = attempts.Where(a => a.Resolved).Select(a => a.ExerciseId).ToHashSet();
        var passed = runs.Where(r => r.Passed).Select(r => r.LessonId).ToHashSet();
        var latest = answers.GroupBy(a => a.QuestionId).Select(g => g.MaxBy(a => a.At)!).ToArray();
        var os = library.Os; // read once: it comes from the database
        var bank = QuestionBank.All.Where(q => q.Os == os).GroupBy(q => q.Skill).ToDictionary(g => g.Key, g => g.Count());

        var rooms = new List<Room>();
        foreach (var skill in LessonLibrary.For(os).OrderBy(l => l.Order).GroupBy(l => l.Skill))
        {
            var parts = skill.Chunk(LessonsPerRoom).ToArray();
            var used = new HashSet<string>(); // so one problem is not asked for twice in a topic
            var known = latest.Count(a => a.Skill == skill.Key && a.Correct);
            for (var part = 1; part <= parts.Length; part++)
            {
                var tasks = new List<RoomTask>();
                foreach (var lesson in parts[part - 1])
                {
                    tasks.Add(new("lesson", lesson.Id, lesson.Title, passed.Contains(lesson.Id)));

                    // A solved one counts for this lesson before an unsolved one is asked for.
                    var practice = lesson.Practice.Where(id => !used.Contains(id)).Select(library.Offered).OfType<ExerciseDefinition>()
                        .OrderByDescending(e => solved.Contains(e.Id)).ThenBy(e => e.Difficulty).FirstOrDefault();
                    if (practice is not null)
                    {
                        used.Add(practice.Id);
                        tasks.Add(new(practice.Project ? "project" : "problem", practice.Id, practice.Title, solved.Contains(practice.Id)));
                    }
                    foreach (var kind in lesson.Investigations.Select(i => InvestigationKind.Find(InvestigationKind.Prefix + i)).OfType<InvestigationKind>())
                        if (used.Add(kind.ExerciseId))
                            tasks.Add(new("investigation", kind.ExerciseId, kind.Title, solved.Contains(kind.ExerciseId)));
                }
                var target = Math.Min(QuestionsPerPart * part, bank.GetValueOrDefault(skill.Key));
                if (target > 0)
                    tasks.Add(new("questions", skill.Key, "Questions", known >= target, Math.Min(known, target), target));
                rooms.Add(new($"{skill.Key}-{part}", skill.Key, part, parts.Length, parts[part - 1].Sum(l => l.Minutes), [.. tasks]));
            }
        }
        return Recommend(rooms, library, attempts, latest, solved);
    }

    /// <summary>Puts first the unfinished room on the topic with the most going wrong, else the one begun, else the first.</summary>
    private static Room[] Recommend(List<Room> rooms, ExerciseLibrary library, IReadOnlyList<AttemptRecord> attempts,
        QuestionAnswer[] latest, HashSet<string> solved)
    {
        var failed = attempts.Where(a => a.Status == "completed" && !a.Resolved && !solved.Contains(a.ExerciseId))
            .Select(a => a.ExerciseId).Distinct().Select(library.Offered).OfType<ExerciseDefinition>()
            .SelectMany(e => e.Skills.Take(1)).CountBy(s => s).ToDictionary();
        var missed = latest.Where(a => !a.Correct).CountBy(a => a.Skill).ToDictionary();

        var open = rooms.Where(r => r.Done < r.Tasks.Length).ToArray(); // OrderBy is stable: parts stay in order
        var weak = open.Where(r => failed.ContainsKey(r.Skill) || missed.ContainsKey(r.Skill))
            .OrderByDescending(r => failed.GetValueOrDefault(r.Skill) * 3 + missed.GetValueOrDefault(r.Skill)).FirstOrDefault();
        var pick = weak ?? open.FirstOrDefault(r => r.Done > 0) ?? open.FirstOrDefault();
        if (pick is null) return [.. rooms];

        var why = weak is null
            ? pick.Done > 0 ? "You have started this one." : "A good place to start."
            : failed.ContainsKey(pick.Skill) ? "You have a problem on this topic that is not resolved yet." : "You have missed questions on this topic.";
        rooms.Remove(pick);
        return [pick with { Why = why }, .. rooms];
    }

    public static void MapRooms(this IEndpointRouteBuilder api)
    {
        api.MapGet("/rooms", (Store store, ExerciseLibrary library) =>
            Build(library, store.Attempts(), store.LessonRuns(), store.QuestionAnswers()));
    }
}
