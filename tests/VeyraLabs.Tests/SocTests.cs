using System.Net;
using System.Net.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.AspNetCore.TestHost;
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
    [InlineData("optional", HttpStatusCode.OK)]
    [InlineData("required", HttpStatusCode.BadRequest)]
    public async Task The_handover_note_follows_the_writing_setting(string choice, HttpStatusCode expected)
    {
        await _http.PutAsJsonAsync("/api/preferences", new { writing = choice });
        var attempt = await Post<AttemptView>("/api/soc/shifts", new { seed = 7 });
        var (work, _, _) = Right(Store.FindShift(attempt.Id)!);
        await Send<ShiftView>(HttpMethod.Put, $"/api/soc/shifts/{attempt.Id}", work);

        var response = await _http.PostAsJsonAsync($"/api/soc/shifts/{attempt.Id}/submit", new { explanation = "" });

        Assert.Equal(expected, response.StatusCode);
    }

    [Theory]
    [InlineData(7)]
    [InlineData(42)]
    [InlineData(1234)]
    public async Task A_shift_mixes_real_and_false_alerts_and_right_work_scores_full(int seed)
    {
        var attempt = await Post<AttemptView>("/api/soc/shifts", new { seed });
        var shift = Store.FindShift(attempt.Id)!;
        Assert.Equal(4, shift.Cases.Length);
        var (work, real, harmless) = Right(shift);
        Assert.True(real >= 2, $"seed {seed}: {real} real alerts");
        Assert.True(harmless >= 2, $"seed {seed}: {harmless} false alarms");

        await Send<ShiftView>(HttpMethod.Put, $"/api/soc/shifts/{attempt.Id}", work);
        var done = await Post<AttemptView>($"/api/soc/shifts/{attempt.Id}/submit", new { explanation = "One intrusion to hand over, the rest were harmless." });
        Assert.All(done.Debrief!.Questions!, r => Assert.True(r.Correct, $"seed {seed}: {r.Prompt}: {r.Given} / {r.Answer}"));
        Assert.True(done.Debrief.Card.Resolved);
        Assert.Equal(100, done.Debrief.Card.Score);

        // One path for each company, attacked ones with steps.
        var paths = (await _http.GetFromJsonAsync<AttackPath[]>($"/api/attempts/{attempt.Id}/attack-path"))!;
        Assert.Equal(4, paths.Length);
        Assert.All(paths, p => Assert.Equal(p.Attack, p.Steps.Length > 0));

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

    [Fact]
    public void Every_case_raises_an_alert_and_every_attack_a_real_one()
    {
        var source = _app.Services.GetRequiredService<IInvestigationSource>();
        foreach (var kind in InvestigationKind.All.Where(k => !k.Linux))
            foreach (var seed in new[] { 1, 7, 42, 1234, 9001 })
            {
                var made = source.Generate(kind, seed, CancellationToken.None);
                var raised = DetectionRules.Run("x", made.Events);
                Assert.True(raised.Count > 0, $"{kind.Id} seed {seed} raised nothing");
                var real = new CaseFacts(kind, made.File, made.Events, [.. raised]).Real;
                Assert.True(real.Length > 0 == kind.Intruder is not null,
                    $"{kind.Id} seed {seed}: {real.Length} real of {string.Join(", ", raised.Select(a => a.Rule))}");
            }
    }

    [Theory]
    [InlineData(1, "some", 1)]
    [InlineData(4, "fewer", 1)]
    [InlineData(4, "more", 3)]
    [InlineData(8, "more", 6)]
    public async Task A_shift_is_the_size_and_mix_asked_for(int companies, string mix, int attacked)
    {
        var attempt = await Post<AttemptView>("/api/soc/shifts", new { seed = 5, options = new { companies, mix } });
        var cases = Store.FindShift(attempt.Id)!.Cases;
        Assert.Equal(companies, cases.Length);
        Assert.Equal(attacked, cases.Count(c => InvestigationKind.Find(c.ExerciseId)!.Intruder is not null));
    }

    [Fact]
    public async Task A_short_queue_keeps_every_company_and_unticked_cases_stay_out()
    {
        var skip = new[] { "veyra.rdp-password-spray" };
        var attempt = await Post<AttemptView>("/api/soc/shifts", new { seed = 11, options = new { companies = 3, maxAlerts = 3, skip } });
        var shift = Store.FindShift(attempt.Id)!;
        Assert.Equal(3, shift.Alerts.Length);
        Assert.Equal(3, shift.Alerts.Select(a => a.CaseId).Distinct().Count());
        Assert.DoesNotContain(shift.Cases, c => skip.Contains(c.ExerciseId));
        var (work, real, _) = Right(shift);
        Assert.True(real >= 1);
        await Send<ShiftView>(HttpMethod.Put, $"/api/soc/shifts/{attempt.Id}", work);
        var done = await Post<AttemptView>($"/api/soc/shifts/{attempt.Id}/submit", new { explanation = "A short shift, handed over in full." });
        Assert.Equal(100, done.Debrief!.Card.Score);
    }

    [Fact]
    public async Task Hints_cost_points_and_guidance_can_be_switched_off()
    {
        var attempt = await Post<AttemptView>("/api/soc/shifts", new { seed = 42, options = new { guidance = false } });
        var view = (await _http.GetFromJsonAsync<ShiftView>($"/api/soc/shifts/{attempt.Id}"))!;
        Assert.All(view.Alerts, a => { Assert.Empty(a.Looks); Assert.Null(a.Search); Assert.Empty(a.Hints); });
        var hinted = await Post<ShiftView>($"/api/soc/shifts/{attempt.Id}/hints", new { alertId = "1" });
        Assert.Single(hinted.Alerts.First(a => a.Id == "1").Hints);

        // Saving work keeps the hint that was paid for.
        var (work, _, _) = Right(Store.FindShift(attempt.Id)!);
        var saved = await Send<ShiftView>(HttpMethod.Put, $"/api/soc/shifts/{attempt.Id}", work);
        Assert.Single(saved.Alerts.First(a => a.Id == "1").Hints);
        var done = await Post<AttemptView>($"/api/soc/shifts/{attempt.Id}/submit", new { explanation = "All of it worked out with one hint." });
        Assert.Equal(90, done.Debrief!.Card.Score);
        Assert.StartsWith("Alert 1: ", done.Hints.Single().Text);
    }

    [Theory]
    [InlineData(1, 1.0)]
    [InlineData(101, 0.25)]
    [InlineData(102, 0.5)]
    [InlineData(108, 1.0)]
    public void A_short_shift_counts_for_less(int version, double share) => Assert.Equal(share, Scoring.ShiftShare(version));

    [Fact]
    public async Task The_model_is_never_told_the_answers()
    {
        var model = new FakeModelServer { Reply = """{"companies":2,"mix":"more","hardest":2,"maxAlerts":6,"hints":false,"guidance":true,"story":"Monday, early.","note":"Two companies."}""" };
        using var factory = _app.WithWebHostBuilder(b => b.ConfigureTestServices(x => x.AddSingleton<HttpMessageHandler>(model)));
        var http = factory.CreateClient(new() { BaseAddress = new Uri("http://localhost") });
        async Task<string> Ask(string url, object body)
        {
            var response = await http.PostAsJsonAsync(url, body);
            Assert.True(response.IsSuccessStatusCode, $"{url}: {await response.Content.ReadAsStringAsync()}");
            return await response.Content.ReadAsStringAsync();
        }

        var plan = await (await http.PostAsJsonAsync("/api/soc/plan", new { request = "something short" })).Content.ReadFromJsonAsync<ShiftPlan>();
        Assert.Equal((2, "more", false, "Monday, early."), (plan!.Options.Companies, plan.Options.Mix, plan.Options.Hints, plan.Story));
        // Which cases are attacks is not part of what the model chooses from.
        Assert.DoesNotContain("password", model.Requests[^1].Body, StringComparison.OrdinalIgnoreCase);

        var started = await (await http.PostAsJsonAsync("/api/soc/shifts", new { seed = 42, story = plan.Story })).Content.ReadFromJsonAsync<AttemptView>();
        var store = factory.Services.GetRequiredService<CaseStore>();
        var shift = store.FindShift(started!.Id)!;
        var secrets = shift.Cases.SelectMany(c => new[] { store.Find(c.Id)!.WhatHappened.Split('\n')[0] }).ToArray();
        model.Reply = "Check the source address.";
        var alert = shift.Alerts[0];
        await Ask($"/api/soc/shifts/{started.Id}/alerts/{alert.Id}/explain", new { });
        await Ask("/api/logs/explain", new { attemptId = started.Id, caseId = alert.CaseId, record = alert.Records[0] });
        await Ask($"/api/soc/shifts/{started.Id}/report-check", new { explanation = "Nothing to add yet." });
        foreach (var request in model.Requests)
            Assert.All(secrets, s => Assert.DoesNotContain(s, request.Body));
    }

}
