using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Learning;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Tests;

public sealed class PlaceJobTests : IDisposable
{
    private readonly string _directory = Directory.CreateTempSubdirectory("veyralabs-jobs-").FullName;

    public void Dispose() => Directory.Delete(_directory, true);

    // Every job in the places list that is done by hand.
    [Theory]
    [InlineData("warehouse-outage", "linux")]
    [InlineData("warehouse-bench", "linux")]
    [InlineData("warehouse-ups", "linux")]
    [InlineData("secops-access", "linux")]
    [InlineData("secops-bay-box", "linux")]
    [InlineData("secops-beacon", "linux")]
    [InlineData("hall-drive", "linux")]
    [InlineData("hall-power", "linux")]
    [InlineData("hall-shift", "linux")]
    [InlineData("new-starter", "windows")]
    [InlineData("win-share-cannot-save", "windows")]
    [InlineData("win-account-blocked", "windows")]
    public void A_solved_job_adds_to_each_of_its_skills_once(string job, string os)
    {
        var store = new Store(Path.Combine(_directory, "db.sqlite"));
        var library = new ExerciseLibrary { Chosen = () => os };
        SkillState[] Now() => Scoring.Skills([], library, lessons: store.LessonRuns());

        PlaceJobs.Solved(store, job);
        var first = Now();
        PlaceJobs.Solved(store, job);

        Assert.NotEmpty(first);
        Assert.All(first, skill => Assert.True(skill.Proficiency > 0, skill.Skill));
        Assert.Equal(first.Select(s => s.Proficiency), Now().Select(s => s.Proficiency));
    }

    [Fact]
    public void A_job_marked_as_a_problem_is_not_counted_here()
    {
        var store = new Store(Path.Combine(_directory, "db.sqlite"));
        PlaceJobs.Solved(store, "web-wrong-address");
        Assert.Empty(store.LessonRuns());
    }
}
