using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Tests;

/// <summary>What the Today page offers someone coming back.</summary>
public sealed class TodayTests
{
    private static readonly ExerciseLibrary Library = new();

    private static AttemptRecord Attempt(string exercise, string status, bool resolved = false, int daysAgo = 0) => new()
    {
        Id = Guid.NewGuid().ToString("n"), ExerciseId = exercise, ExerciseVersion = 1, Seed = 1, Status = status, Resolved = resolved,
        StartedAt = DateTimeOffset.UtcNow.AddDays(-daysAgo), EndedAt = status == "active" ? null : DateTimeOffset.UtcNow.AddDays(-daysAgo),
    };

    [Fact]
    public void Due_questions_are_the_short_thing_and_a_project_the_long_one()
    {
        var time = LearningPath.ForTime([], Library, [], due: 4);

        Assert.Equal("review", time.Short!.Kind);
        Assert.True(Library.Find(time.Long!.Id)!.Project);
        Assert.True(time.Long.Minutes >= 30);
    }

    [Fact]
    public void With_nothing_due_the_short_thing_is_short_and_not_the_next_step_again()
    {
        var time = LearningPath.ForTime([], Library, [], due: 0);

        Assert.True(time.Short!.Minutes <= 15);
        Assert.NotEqual(LearningPath.Next([], Library, [])!.Step.Id, time.Short.Id);
    }

    [Fact]
    public void What_is_already_open_or_solved_is_not_offered_again()
    {
        var first = LearningPath.ForTime([], Library, [], due: 0).Long!.Id;

        Assert.NotEqual(first, LearningPath.ForTime([Attempt(first, "active")], Library, [], 0).Long!.Id);
        Assert.NotEqual(first, LearningPath.ForTime([Attempt(first, "completed", resolved: true)], Library, [], 0).Long!.Id);
    }

    // A break does not take anything away, unlike a streak.
    [Fact]
    public void Days_practiced_are_counted_however_far_apart()
    {
        AttemptRecord[] attempts = [Attempt("backup-not-running", "completed", true, daysAgo: 20), Attempt("backup-not-running", "completed", true, daysAgo: 6)];

        var dashboard = Scoring.Dashboard([.. attempts], Library, DateTimeOffset.UtcNow);

        Assert.Equal((0, 2), (dashboard.StreakDays, dashboard.DaysPracticed));
    }
}
