using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Learning;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Tests;

public class LearningPathTests
{
    private static AttemptRecord Attempt(string exerciseId, bool resolved) => new()
    {
        Id = Guid.NewGuid().ToString("n"), ExerciseId = exerciseId, ExerciseVersion = 1, Seed = 1, Status = "completed",
        StartedAt = DateTimeOffset.UtcNow, EndedAt = DateTimeOffset.UtcNow, Resolved = resolved,
    };

    private static LessonRun Passed(string lesson) => new(lesson, 4, 4, DateTimeOffset.UtcNow);

    [Theory]
    [InlineData("linux")]
    [InlineData("windows")]
    public void A_beginner_is_walked_through_every_lesson_and_problem_of_a_system(string os)
    {
        var library = new ExerciseLibrary { Chosen = () => os };
        List<AttemptRecord> attempts = [];
        List<LessonRun> runs = [];

        Assert.Equal("lesson", LearningPath.Next(attempts, library, runs)!.Step.Kind);

        // Following the advice every time must reach the end, and never offer something already done.
        var seen = new HashSet<(string, string)>();
        while (LearningPath.Next(attempts, library, runs) is { } next)
        {
            Assert.True(seen.Add((next.Step.Kind, next.Step.Id)), $"{next.Step.Id} was offered twice");
            Assert.NotEmpty(next.Step.Why);
            if (next.Step.Kind == "lesson") runs.Add(Passed(next.Step.Id));
            else attempts.Add(Attempt(next.Step.Id, resolved: true));
        }

        Assert.All(LessonLibrary.For(os), l => Assert.Contains(("lesson", l.Id), seen));
        Assert.All(library.All, e => Assert.Contains(("problem", e.Id), seen));
    }

    [Fact]
    public void A_failed_problem_comes_back_behind_its_unread_lesson()
    {
        var library = new ExerciseLibrary();
        var lesson = LessonLibrary.For("linux").First(l => l.Practice.Any(id => library.Find(id) is { Project: false }));
        var problem = lesson.Practice.First(id => library.Find(id) is { Project: false });

        var unread = LearningPath.Next([Attempt(problem, resolved: false)], library, [])!;
        Assert.Equal("lesson", unread.Step.Kind);
        Assert.Equal(problem, unread.Instead!.Id);

        var passed = LessonLibrary.For("linux").Where(l => l.Practice.Contains(problem)).Select(l => Passed(l.Id));
        Assert.Equal(problem, LearningPath.Next([Attempt(problem, resolved: false)], library, passed)!.Step.Id);
    }

    [Fact]
    public void Every_listed_problem_says_which_skills_it_uses()
    {
        var library = new ExerciseLibrary();
        Assert.All(library.All, e => Assert.NotEmpty(Families.Skills(e)));
        Assert.All(new ExerciseLibrary { Chosen = () => "windows" }.All, e => Assert.NotEmpty(Families.Skills(e)));
    }
}
