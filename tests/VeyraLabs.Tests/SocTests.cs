using System.Net;
using System.Net.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using VeyraLabs.Api;
using VeyraLabs.Api.Investigations;
using VeyraLabs.Api.Services;
using VeyraLabs.Api.Soc;

namespace VeyraLabs.Tests;

public sealed class SocTests : IDisposable
{
    private readonly AppFactory _app = new();
    private readonly HttpClient _http;

    public SocTests() => _http = _app.CreateClient(new() { BaseAddress = new Uri("http://localhost") });

    public void Dispose() => _app.Dispose();

    private async Task<T> Send<T>(HttpMethod method, string url, object body)
    {
        var response = await _http.SendAsync(new HttpRequestMessage(method, url) { Content = JsonContent.Create(body) });
        Assert.True(response.IsSuccessStatusCode, $"{url}: {response.StatusCode} {await response.Content.ReadAsStringAsync()}");
        return (await response.Content.ReadFromJsonAsync<T>())!;
    }

    private Task<T> Post<T>(string url, object body) => Send<T>(HttpMethod.Post, url, body);

    private CaseStore Store => _app.Services.GetRequiredService<CaseStore>();

    /// <summary>The work a learner who got everything right would have saved.</summary>
    private (ShiftWork Work, int Real, int False) Right(Shift shift)
    {
        var decisions = new Dictionary<string, AlertDecision>();
        var work = new Dictionary<string, CaseWork>();
        int real = 0, harmless = 0;
        foreach (var one in shift.Cases)
        {
            var facts = new CaseFacts(InvestigationKind.Find(one.ExerciseId)!, Store.Find(one.Id)!, Store.Events(one.Id),
                [.. shift.Alerts.Where(a => a.CaseId == one.Id)]);
            foreach (var alert in shift.Alerts.Where(a => a.CaseId == one.Id))
            {
                var isReal = facts.Real.Contains(alert);
                if (isReal) real++; else harmless++;
                decisions[alert.Id] = new(isReal ? "escalate" : "close", "Checked the records.");
            }
            if (facts.Real.Length == 0) continue;
            work[one.Id] = new([.. facts.Real.Select(a => new Pin(a.Records[0], "Part of it"))],
                facts.Addresses.FirstOrDefault() ?? "", facts.Accounts.FirstOrDefault() ?? "", facts.Real[0].Host);
        }
        return (new(decisions, work), real, harmless);
    }

    [Theory]
    [InlineData(7)]
    [InlineData(42)]
    [InlineData(1234)]
    public async Task A_shift_mixes_real_and_false_alerts_and_right_work_scores_full(int seed)
    {
        var attempt = await Post<AttemptView>("/api/soc/shifts", new { seed });
        var shift = Store.FindShift(attempt.Id)!;
        // Every installed case raises at least one alert.
        Assert.Equal(Math.Min(5, InvestigationKind.All.Length), shift.Cases.Length);
        var (work, real, harmless) = Right(shift);
        Assert.True(real >= 2, $"seed {seed}: {real} real alerts");
        Assert.True(harmless >= 2, $"seed {seed}: {harmless} false alarms");

        await Send<ShiftView>(HttpMethod.Put, $"/api/soc/shifts/{attempt.Id}", work);
        var done = await Post<AttemptView>($"/api/soc/shifts/{attempt.Id}/submit", new { explanation = "One intrusion to hand over, the rest were harmless." });
        Assert.All(done.Debrief!.Questions!, r => Assert.True(r.Correct, $"seed {seed}: {r.Prompt}: {r.Given} / {r.Answer}"));
        Assert.True(done.Debrief.Card.Resolved);
        Assert.Equal(100, done.Debrief.Card.Score);

        var dashboard = (await _http.GetFromJsonAsync<Dashboard>("/api/dashboard"))!;
        Assert.Contains(dashboard.Skills, s => s.Skill == "incident-response" && s.Proficiency > 0);
    }

    [Fact]
    public async Task Verdicts_stay_on_the_server_and_closing_a_real_threat_is_not_solved()
    {
        var attempt = await Post<AttemptView>("/api/soc/shifts", new { seed = 42 });
        var shift = Store.FindShift(attempt.Id)!;
        var view = await _http.GetStringAsync($"/api/soc/shifts/{attempt.Id}");
        Assert.DoesNotContain("intrusion", view, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("rdp-password-spray", view);

        // One shift at a time, and every alert needs a verdict.
        Assert.Equal(HttpStatusCode.Conflict, (await _http.PostAsJsonAsync("/api/soc/shifts", new { })).StatusCode);
        var early = await _http.PostAsJsonAsync($"/api/soc/shifts/{attempt.Id}/submit", new { explanation = "Nothing here worth handing over." });
        Assert.Equal(HttpStatusCode.Conflict, early.StatusCode);

        var one = shift.Cases[0];
        var page = (await _http.GetFromJsonAsync<LogPage>($"/api/soc/shifts/{attempt.Id}/cases/{one.Id}/logs"))!;
        Assert.NotEmpty(page.Events);
        // Each alert's search finds records of its own.
        foreach (var alert in shift.Alerts)
        {
            var found = (await _http.GetFromJsonAsync<LogPage>(
                $"/api/soc/shifts/{attempt.Id}/cases/{alert.CaseId}/logs?eventId={alert.Search.EventId}&text={Uri.EscapeDataString(alert.Search.Text)}"))!;
            Assert.True(found.Total > 0, $"{alert.Rule}: {alert.Search.Text}");
        }

        var closeAll = new ShiftWork(shift.Alerts.ToDictionary(a => a.Id, _ => new AlertDecision("close", "")), []);
        await Send<ShiftView>(HttpMethod.Put, $"/api/soc/shifts/{attempt.Id}", closeAll);
        var done = await Post<AttemptView>($"/api/soc/shifts/{attempt.Id}/submit", new { explanation = "Closed every alert as harmless." });
        Assert.False(done.Debrief!.Card.Resolved);
        Assert.True(done.Debrief.Card.Score <= Scoring.UnresolvedCap);
        Assert.Contains((await _http.GetFromJsonAsync<AttemptView[]>("/api/attempts"))!, a => a.Title == "Alert queue shift");
    }

    [Fact]
    public async Task Stopping_a_shift_deletes_its_logs()
    {
        var attempt = await Post<AttemptView>("/api/soc/shifts", new { seed = 3 });
        var cases = Store.FindShift(attempt.Id)!.Cases;
        await Post<AttemptView>($"/api/attempts/{attempt.Id}/abandon", new { });
        Assert.Null(Store.FindShift(attempt.Id));
        Assert.All(cases, c => Assert.Null(Store.Find(c.Id)));
        Assert.Null((await _http.GetFromJsonAsync<SocOverview>("/api/soc"))!.OpenAttemptId);
    }
}
