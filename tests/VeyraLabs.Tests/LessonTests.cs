using System.Net.Http.Json;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Learning;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Tests;

public sealed class LessonTests : IDisposable
{
    private readonly AppFactory _app = new();
    private readonly HttpClient _http;

    public LessonTests() => _http = _app.CreateClient(new() { BaseAddress = new Uri("http://localhost") });

    public void Dispose() => _app.Dispose();

    [Fact]
    public void Every_lesson_is_complete_and_points_at_things_that_exist()
    {
        var library = new ExerciseLibrary();
        var lessons = LessonLibrary.All;
        Assert.NotEmpty(lessons);
        Assert.Equal(lessons.Length, lessons.Select(l => l.Id).Distinct().Count());
        var earlier = new HashSet<string>();
        foreach (var lesson in lessons)
        {
            // A lesson only builds on ones before it, so there is always a place to start.
            Assert.All(lesson.After, id => Assert.Contains(id, earlier));
            earlier.Add(lesson.Id);
            Assert.NotEmpty(lesson.Parts);
            Assert.All(lesson.Parts, p => Assert.True(p.Demo is null or "permissions" or "service" or "resolver" or "ports", $"{lesson.Id}: {p.Demo}"));
            Assert.NotEmpty(lesson.Checks);
            Assert.All(lesson.Checks, c => Assert.Equal(4, c.Wrong.Append(c.Answer).Distinct().Count()));
            // These two have no Linux practice that fits yet. Every other lesson must offer something to try.
            if (lesson.Id is not ("linux-cleared-logs" or "linux-missing-evidence")) Assert.NotEmpty(lesson.Practice.Concat(lesson.Investigations));
            Assert.All(lesson.Investigations, id => Assert.NotNull(VeyraLabs.Api.Investigations.InvestigationKind.Find("veyra." + id)));
            Assert.All(lesson.Practice, id => Assert.NotNull(library.Find(id)));
        }
    }

    private async Task<LessonResult> Check(Lesson lesson, bool allRight)
    {
        var choices = lesson.Checks.Select((c, i) => allRight || i > 0 ? c.Answer : c.Wrong[0]).ToArray();
        var response = await _http.PostAsJsonAsync($"/api/lessons/{lesson.Id}/check", new CheckRequest(choices));
        Assert.True(response.IsSuccessStatusCode, await response.Content.ReadAsStringAsync());
        return (await response.Content.ReadFromJsonAsync<LessonResult>())!;
    }

    private async Task<LessonList> List() => (await _http.GetFromJsonAsync<LessonList>("/api/lessons"))!;

    [Fact]
    public async Task Passing_a_check_completes_the_lesson_and_moves_the_suggestion_on()
    {
        var first = LessonLibrary.All[0];
        Assert.Equal(first.Id, (await List()).Next!.Id);
        var sent = await _http.GetStringAsync($"/api/lessons/{first.Id}");
        Assert.DoesNotContain(first.Checks[0].Why, sent); // nothing about the answers before they are given

        var missed = await Check(first, allRight: false);
        Assert.Equal(first.Checks.Length - 1, missed.Right);
        Assert.Equal(missed.Before, missed.After);
        var list = await List();
        Assert.False(list.Lessons[0].Completed);
        Assert.Equal(first.Id, list.Next!.Id);

        var passed = await Check(first, allRight: true);
        // A later go earns half a point, which can be under the 0.1 the score is shown to.
        Assert.True(passed.After >= passed.Before);
        list = await List();
        Assert.True(list.Lessons[0].Completed);
        Assert.NotEqual(first.Id, list.Next!.Id);
    }

    [Fact]
    public void A_first_time_pass_is_worth_more_than_a_later_one_and_is_earned_once()
    {
        var library = new ExerciseLibrary();
        var lesson = LessonLibrary.All[0];
        var total = lesson.Checks.Length;
        LessonRun Run(int right, int minute) => new(lesson.Id, right, total, new DateTimeOffset(2026, 1, 1, 0, minute, 0, TimeSpan.Zero));
        SkillState After(params LessonRun[] runs) => Scoring.Skills([], library, null, runs).Single();
        var points = Scoring.Totals(library).Points;
        double OutOf(double p) => Math.Floor(1000 * p / points + 1e-9) / 10;

        Assert.Equal(OutOf(Scoring.LessonPoints), After(Run(total, 1)).Proficiency);
        Assert.Equal(OutOf(Scoring.LessonPoints), After(Run(total, 1), Run(0, 2), Run(total, 3)).Proficiency);
        Assert.Equal(OutOf(Scoring.LessonPoints / 2.0), After(Run(0, 1), Run(total, 2), Run(total, 3)).Proficiency);
        var state = After(Run(total, 1));
        Assert.Equal(1, state.Read);
        Assert.Equal(0, state.Solved);
    }

    [Fact]
    public async Task A_check_needs_a_shown_choice_for_every_question()
    {
        var lesson = LessonLibrary.All[0];
        var response = await _http.PostAsJsonAsync($"/api/lessons/{lesson.Id}/check", new CheckRequest(["made up"]));
        Assert.False(response.IsSuccessStatusCode);
        Assert.False((await List()).Lessons[0].Tried);
    }
}
