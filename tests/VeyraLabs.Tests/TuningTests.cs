using System.Net.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using VeyraLabs.Api.Investigations;
using VeyraLabs.Api.Soc;

namespace VeyraLabs.Tests;

public sealed class TuningTests : IDisposable
{
    private readonly AppFactory _app = new();
    private readonly HttpClient _http;

    public TuningTests() => _http = _app.CreateClient(new() { BaseAddress = new Uri("http://localhost") });

    public void Dispose() => _app.Dispose();

    private static IEnumerable<Dictionary<string, string>> Every(TuningRule rule)
    {
        IEnumerable<Dictionary<string, string>> all = [new()];
        foreach (var setting in rule.Settings)
            all = all.SelectMany(values => setting.Choices.Select(c => new Dictionary<string, string>(values) { [setting.Id] = c.Value })).ToArray();
        return all;
    }

    [Theory]
    [InlineData("failed-logons")]
    [InlineData("discovery-commands")]
    [InlineData("regular-lookups")]
    public void Every_goal_can_be_met_on_any_days_and_the_starting_settings_meet_none(string id)
    {
        var rule = TuningRules.Find(id);
        var source = _app.Services.GetRequiredService<IInvestigationSource>();
        // One setting of each that passes on the first days should pass on all of them, so no learner depends on luck.
        var working = new Dictionary<string, List<Dictionary<string, string>>>();
        foreach (var seed in Enumerable.Range(1, 25))
        {
            var days = source.GenerateDays(id, seed);
            var (episodes, _, falseAlarms) = TuningRules.Judge(rule, TuningRules.Checked(rule, null), days);
            Assert.Empty(TuningRules.Passed(rule, episodes, falseAlarms));
            foreach (var goal in rule.Goals)
            {
                bool Meets(Dictionary<string, string> values)
                {
                    var (made, _, falses) = TuningRules.Judge(rule, values, days);
                    return TuningRules.Passed(rule, made, falses).Contains(goal.Id);
                }
                var left = (working.TryGetValue(goal.Id, out var known) ? known : Every(rule)).Where(Meets).ToList();
                Assert.True(left.Count > 0, $"{id} {goal.Id}: nothing passes every seed up to {seed}");
                working[goal.Id] = left;
            }
        }
    }

    [Theory]
    [InlineData("failed-logons")]
    [InlineData("discovery-commands")]
    [InlineData("regular-lookups")]
    public void The_same_seed_gives_the_same_days_and_their_records_make_sense(string id)
    {
        var source = _app.Services.GetRequiredService<IInvestigationSource>();
        var days = source.GenerateDays(id, 7);
        Assert.Equal(days.Events.Select(e => e.Time + e.Summary), source.GenerateDays(id, 7).Events.Select(e => e.Time + e.Summary));
        Assert.Equal(days.Events.Length, days.Events.Select(e => e.Id).Distinct().Count());
        Assert.Equal(days.Events.Select(e => e.Time).Order(StringComparer.Ordinal), days.Events.Select(e => e.Time));
        var known = days.Events.Select(e => e.Id).ToHashSet();
        Assert.All(days.Episodes, e => Assert.All(e.Records, r => Assert.Contains(r, known)));
        Assert.True(days.Episodes.Count(e => e.Attack) >= 3);
        Assert.All(days.Events, e => Assert.InRange(DateTimeOffset.Parse(e.Time), DateTimeOffset.Parse(days.WindowStart), DateTimeOffset.Parse(days.WindowStart).AddDays(days.Days)));
    }

    [Fact]
    public async Task A_passing_rule_is_explained_and_remembered()
    {
        async Task<TuningResult> Run(Dictionary<string, string>? values)
        {
            var response = await _http.PostAsJsonAsync("/api/soc/tuning/failed-logons/run", new RunTuning(values, 7));
            response.EnsureSuccessStatusCode();
            return (await response.Content.ReadFromJsonAsync<TuningResult>())!;
        }

        var before = await Run(null);
        Assert.Empty(before.Passed);
        Assert.Empty(before.Explanation);

        var after = await Run(new() { ["count"] = "12", ["measure"] = "failures", ["window"] = "60", ["from"] = "any", ["success"] = "no" });
        Assert.Contains("all", after.Passed);
        Assert.Equal(after.Attacks, after.Caught);
        Assert.NotEmpty(after.Explanation);
        var list = (await _http.GetFromJsonAsync<TuningList>("/api/soc/tuning"))!;
        Assert.Contains("all", list.Rules.Single(r => r.Rule.Id == "failed-logons").Solved);

        var refused = await _http.PostAsJsonAsync("/api/soc/tuning/failed-logons/run", new RunTuning(new() { ["count"] = "7" }, 7));
        Assert.False(refused.IsSuccessStatusCode);
    }
}
