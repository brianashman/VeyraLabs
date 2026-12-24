using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Learning;

namespace VeyraLabs.Api.Services;

/// <summary>One thing to do, and why it is the one. <c>Kind</c> is "lesson", "problem" or "review" (the due questions).</summary>
public sealed record PathStep(string Kind, string Id, string Title, string Why, int Minutes = 0);

/// <summary>Something for a short sit-down and something for a long one. Either may be missing.</summary>
public sealed record TimeChoices(PathStep? Short, PathStep? Long);

/// <summary><c>Instead</c> is offered beside a lesson, for someone who would rather try first.</summary>
public sealed record NextStep(PathStep Step, PathStep? Instead);

/// <summary>
/// The beginner's path for the chosen system: read a lesson, solve one of its problems, go on to the next lesson,
/// then work through whatever is left. Built from the lessons and their practice lists, so new content joins it by itself.
/// </summary>
public static class LearningPath
{
    private const int ShortMinutes = 15, LongMinutes = 30;

    /// <summary>
    /// What fits the time there is. Questions that are due come first in the short one, as they are what is being
    /// forgotten. Nothing open or already offered as the next step is offered twice.
    /// </summary>
    public static TimeChoices ForTime(IReadOnlyList<AttemptRecord> attempts, ExerciseLibrary library, IEnumerable<LessonRun> runs, int due)
    {
        var solved = attempts.Where(a => a.Status == "completed" && a.Resolved).Select(a => a.ExerciseId).ToHashSet();
        var taken = attempts.Where(a => a.Status is "active" or "paused" or "preparing").Select(a => a.ExerciseId).ToHashSet();
        // With something open, the page leads with that and the next step is not shown.
        if (taken.Count == 0 && Next(attempts, library, runs)?.Step is { } main) taken.Add(main.Id);
        bool Free(ExerciseDefinition e) => !solved.Contains(e.Id) && !taken.Contains(e.Id);

        PathStep? quick = null;
        if (due > 0)
            quick = new("review", "", "Go over your review questions",
                due == 1 ? "1 question is due, before it slips." : $"{due} questions are due, including any you got wrong. One short set is enough.", 5);
        if (quick is null)
        {
            var passed = runs.Where(r => r.Passed).Select(r => r.LessonId).ToHashSet();
            if (LessonLibrary.For(library.Os).OrderBy(l => l.Difficulty).FirstOrDefault(l => !passed.Contains(l.Id) && !taken.Contains(l.Id)
                    && l.Minutes <= ShortMinutes && l.After.All(passed.Contains)) is { } lesson)
                quick = new("lesson", lesson.Id, lesson.Title, "A short lesson with a check at the end.", lesson.Minutes);
        }
        if (quick is null && library.All.Where(e => Free(e) && e.EstimatedMinutes <= ShortMinutes).OrderBy(e => e.Difficulty).FirstOrDefault() is { } small)
            quick = new("problem", small.Id, small.Title, "A problem small enough to finish in one go.", small.EstimatedMinutes);

        var project = library.Projects.Where(Free).OrderBy(e => e.EstimatedMinutes < LongMinutes).ThenBy(e => e.Difficulty).FirstOrDefault();
        var large = project ?? library.All.Where(Free).OrderByDescending(e => e.EstimatedMinutes).ThenBy(e => e.Difficulty).FirstOrDefault();
        return new(quick, large is null ? null : new("problem", large.Id, large.Title,
            project is null ? "The longest problem you have not solved." : "A project: build something from a blank server.", large.EstimatedMinutes));
    }
    public static NextStep? Next(IReadOnlyList<AttemptRecord> attempts, ExerciseLibrary library, IEnumerable<LessonRun> runs)
    {
        var completed = attempts.Where(a => a.Status == "completed").ToArray();
        var solved = completed.Where(a => a.Resolved).Select(a => a.ExerciseId).ToHashSet();
        var problems = library.All.OrderBy(e => e.Difficulty).ToArray(); // a stable sort: the teaching order within a level
        var lessons = LessonLibrary.For(library.Os).OrderBy(l => l.Difficulty).ToArray();
        var checks = runs.ToArray();
        var passed = checks.Where(r => r.Passed).Select(r => r.LessonId).ToHashSet();
        var tried = checks.Select(r => r.LessonId).ToHashSet();

        PathStep Read(Lesson l, string why) => new("lesson", l.Id, l.Title, why);
        PathStep Solve(ExerciseDefinition e, string why) => new("problem", e.Id, e.Title, why);
        ExerciseDefinition[] Practice(Lesson l) => [.. problems.Where(e => l.Practice.Contains(e.Id))];

        // Something tried and not solved comes first, with the lesson behind it if that is still unread.
        var stuck = completed.LastOrDefault(a => !a.Resolved && !solved.Contains(a.ExerciseId));
        if (stuck is not null && problems.FirstOrDefault(e => e.Id == stuck.ExerciseId) is { } again)
        {
            var retry = Solve(again, "You have not resolved this one yet. A new attempt gets different details.");
            return lessons.FirstOrDefault(l => !passed.Contains(l.Id) && l.Practice.Contains(again.Id)) is { } behind
                ? new(Read(behind, $"It covers the ground behind \"{again.Title}\", which you have not resolved yet."), retry)
                : new(retry, null);
        }

        // Prerequisites are honoured by taking the first lesson that is ready.
        // A lesson stays open until it is passed and one of its problems is solved.
        var open = lessons.Where(l => !passed.Contains(l.Id)
            || (Practice(l) is { Length: > 0 } practise && !practise.Any(e => solved.Contains(e.Id)))).ToArray();
        if ((open.FirstOrDefault(l => l.After.All(passed.Contains)) ?? open.FirstOrDefault()) is { } lesson)
        {
            var practice = Practice(lesson).FirstOrDefault(e => !solved.Contains(e.Id));
            if (passed.Contains(lesson.Id))
                return new(Solve(practice!, $"You passed \"{lesson.Title}\". Now use it on a broken server."), null);
            var why = tried.Contains(lesson.Id) ? "You started its check and have not passed it yet."
                : passed.Count == 0 && solved.Count == 0 ? $"Start here. It takes about {lesson.Minutes} minutes and explains what the first problems ask of you."
                : practice is null ? "The next lesson on the path."
                : "The next lesson on the path. Its problems follow.";
            return new(Read(lesson, why), practice is null ? null : Solve(practice, "Or try a problem that uses it first."));
        }

        return problems.FirstOrDefault(e => !solved.Contains(e.Id)) is { } left
            ? new(Solve(left, "You have been through every lesson. This problem is the next one you have not solved."), null)
            : null;
    }
}
