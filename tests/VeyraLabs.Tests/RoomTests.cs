using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Learning;
using VeyraLabs.Api.Questions;

namespace VeyraLabs.Tests;

public class RoomTests
{
    private static AttemptRecord Attempt(string exerciseId, bool resolved) => new()
    {
        Id = Guid.NewGuid().ToString("n"), ExerciseId = exerciseId, ExerciseVersion = 1, Seed = 1, Status = "completed",
        StartedAt = DateTimeOffset.UtcNow, EndedAt = DateTimeOffset.UtcNow, Resolved = resolved,
    };

    [Theory]
    [InlineData("linux")]
    [InlineData("windows")]
    [InlineData("rocky")]
    public void Rooms_hold_every_lesson_once_and_can_all_be_finished(string os)
    {
        var library = new ExerciseLibrary { Chosen = () => os };
        var rooms = Rooms.Build(library, [], [], []);

        var lessons = rooms.SelectMany(r => r.Tasks).Where(t => t.Kind == "lesson").Select(t => t.Id).ToArray();
        Assert.Equal(LessonLibrary.For(os).Select(l => l.Id).Order(), lessons.Order());
        Assert.Equal(rooms.Length, rooms.Select(r => r.Id).Distinct().Count());
        if (rooms.Length == 0) return;
        Assert.Single(rooms, r => r.Why is not null);

        var tasks = rooms.SelectMany(r => r.Tasks).ToArray();
        var done = Rooms.Build(library,
            tasks.Where(t => t.Kind is "problem" or "project" or "investigation").Select(t => Attempt(t.Id, true)).ToList(),
            lessons.Select(id => new LessonRun(id, 4, 4, DateTimeOffset.UtcNow)),
            QuestionBank.All.Where(q => q.Os == os).Select(q => new QuestionAnswer(q.Id, q.Skill, q.Difficulty, true, DateTimeOffset.UtcNow, q.Prompt, "", "", "")));
        Assert.All(done, r => Assert.Equal(r.Tasks.Length, r.Done));
        Assert.DoesNotContain(done, r => r.Why is not null);
    }

    [Fact]
    public void The_room_on_a_failed_problem_comes_first()
    {
        var library = new ExerciseLibrary { Chosen = () => "linux" };
        var fresh = Rooms.Build(library, [], [], []);
        var other = fresh.Last(r => r.Tasks.Any(t => t.Kind == "problem" && library.Offered(t.Id)!.Skills[0] == r.Skill));
        var problem = other.Tasks.First(t => t.Kind == "problem" && library.Offered(t.Id)!.Skills[0] == other.Skill);

        var after = Rooms.Build(library, [Attempt(problem.Id, false)], [], []);

        Assert.Equal(other.Skill, after[0].Skill);
        Assert.Contains("not resolved", after[0].Why);
    }
}
