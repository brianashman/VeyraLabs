using System.Net;
using System.Net.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using VeyraLabs.Api;
using VeyraLabs.Api.Investigations;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Tests;

public sealed class InvestigationTests : IDisposable
{
    private readonly AppFactory _app = new();
    private readonly HttpClient _http;

    public InvestigationTests() => _http = _app.CreateClient(new() { BaseAddress = new Uri("http://localhost") });

    public void Dispose() => _app.Dispose();

    private async Task<T> Post<T>(string url, object body)
    {
        var response = await _http.PostAsJsonAsync(url, body);
        Assert.True(response.IsSuccessStatusCode, $"{url}: {response.StatusCode} {await response.Content.ReadAsStringAsync()}");
        return (await response.Content.ReadFromJsonAsync<T>())!;
    }

    [Theory]
    [InlineData("veyra.rdp-password-spray")]
    [InlineData("veyra.stale-mobile-lockouts")]
    [InlineData("veyra.admin-discovery-troubleshooting")]
    [InlineData("veyra.after-hours-maintenance")]
    [InlineData("veyra.intruder-stays")]
    [InlineData("veyra.intrusion-among-admin-work")]
    [InlineData("veyra.spray-that-failed")]
    [InlineData("veyra.stolen-password")]
    [InlineData("veyra.service-under-default-audit")]
    [InlineData("veyra.commands-without-arguments")]
    [InlineData("veyra.tickets-to-crack")]
    [InlineData("veyra.new-domain-admin")]
    public async Task Every_question_is_answerable_from_the_logs_and_correct_answers_score_full(string id)
    {
        foreach (var seed in new[] { 7, 42, 1234 })
        {
            var attempt = await Post<AttemptView>("/api/investigations", new { id, seed });
            var store = _app.Services.GetRequiredService<CaseStore>();
            var file = store.Find(attempt.Id)!;
            var events = store.Events(attempt.Id);

            foreach (var q in file.Questions.Where(q => q.Type is "account" or "ipAddress" or "host" or "text"))
            {
                var needle = q.Type == "host" ? q.Answer.Split('.')[0] : q.Answer;
                Assert.True(events.Any(e => e.Host.Contains(needle, StringComparison.OrdinalIgnoreCase)
                    || e.Fields.Any(f => f.Value.Contains(needle, StringComparison.OrdinalIgnoreCase))), $"{id} seed {seed}: {q.Id} = {q.Answer} is not in the logs");
            }
            foreach (var q in file.Questions.Where(q => q.Type == "recordSelection"))
                Assert.Contains(events, e => e.Id == q.Answer || q.Evidence.Contains(e.Id));
            foreach (var q in file.Questions.Where(q => q.Options.Length > 0))
                Assert.Contains(q.Options, o => o.Id == q.Answer);

            // Nothing about the path is served while the work is open.
            Assert.Equal(HttpStatusCode.Conflict, (await _http.GetAsync($"/api/attempts/{attempt.Id}/attack-path")).StatusCode);

            var done = await Post<AttemptView>($"/api/investigations/{attempt.Id}/submit",
                new { answers = file.Questions.ToDictionary(q => q.Id, q => q.Answer), explanation = "The evidence in the logs shows what happened here." });
            Assert.Equal("completed", done.Status);
            Assert.All(done.Debrief!.Questions!, r => Assert.True(r.Correct, r.Prompt));
            Assert.True(done.Debrief.Card.Resolved);

            var path = Assert.Single((await _http.GetFromJsonAsync<AttackPath[]>($"/api/attempts/{attempt.Id}/attack-path"))!);
            var attacked = InvestigationKind.Find(id)!.Intruder is not null;
            Assert.Equal(attacked, path.Attack);
            if (attacked) Assert.Contains(path.Steps, s => s.Title == "Signed in" || s.Title == "Got no further");
            else
            {
                Assert.Empty(path.Steps);
                Assert.NotEmpty(path.Settled);
            }
        }
    }

    [Fact]
    public async Task Weaker_audit_settings_leave_records_out()
    {
        async Task<LogEvent[]> Events(string id)
        {
            var attempt = await Post<AttemptView>("/api/investigations", new { id, seed = 42 });
            return _app.Services.GetRequiredService<CaseStore>().Events(attempt.Id);
        }

        var defaults = await Events("veyra.service-under-default-audit");
        Assert.DoesNotContain(defaults, e => e.EventId == 4688 || e.Source.Contains("sysmon"));
        Assert.Contains(defaults, e => e.EventId == 7045);

        var namesOnly = await Events("veyra.commands-without-arguments");
        Assert.Contains(namesOnly, e => e.EventId == 4688 && e.Summary.Contains("net.exe"));
        Assert.All(namesOnly, e => Assert.DoesNotContain(e.Fields, f => f.Name == "CommandLine" && f.Value.Length > 0));
        Assert.DoesNotContain(namesOnly, e => e.Source.Contains("sysmon"));
    }

    [Fact]
    public async Task Answers_stay_on_the_server_and_results_reach_skills_and_history()
    {
        var attempt = await Post<AttemptView>("/api/investigations", new { id = "veyra.rdp-password-spray", seed = 42 });
        var file = _app.Services.GetRequiredService<CaseStore>().Find(attempt.Id)!;
        var secret = file.Questions.First(q => q.Type == "ipAddress").Answer;
        Assert.DoesNotContain(secret, await _http.GetStringAsync($"/api/investigations/{attempt.Id}"));
        Assert.DoesNotContain(secret, await _http.GetStringAsync($"/api/attempts/{attempt.Id}"));

        var page = (await _http.GetFromJsonAsync<LogPage>($"/api/investigations/{attempt.Id}/logs?source=windows.security&eventId=4625&groupBy=IpAddress"))!;
        Assert.Contains(page.Groups, g => g.Value == secret);
        Assert.True(page.Events.Length <= InvestigationService.PageSize);
        var remote = (await _http.GetFromJsonAsync<LogPage>($"/api/investigations/{attempt.Id}/logs?text=LogonType%3D10"))!;
        Assert.NotEmpty(remote.Events);
        Assert.All(remote.Events, e => Assert.Contains(e.Fields, f => f.Name == "LogonType"));

        // A hint needs a hypothesis first, as on server problems.
        var question = file.Questions.First(q => q.Hints.Length > 0).Id;
        var early = await _http.PostAsJsonAsync($"/api/investigations/{attempt.Id}/hints", new { questionId = question });
        Assert.Equal(HttpStatusCode.Conflict, early.StatusCode);
        await Post<AttemptView>($"/api/attempts/{attempt.Id}/hypothesis", new { text = "Someone outside is guessing many passwords." });
        var view = await Post<CaseView>($"/api/investigations/{attempt.Id}/hints", new { questionId = question });
        Assert.Single(view.Questions.First(q => q.Id == question).Hints);

        // Server actions do not apply to an investigation.
        var reset = await _http.PostAsJsonAsync($"/api/attempts/{attempt.Id}/reset", new { confirmed = true });
        Assert.Equal(HttpStatusCode.Conflict, reset.StatusCode);

        // It survives a restart of the app.
        _app.Services.GetRequiredService<AttemptService>().CloseOrphans();
        Assert.Equal("active", (await _http.GetFromJsonAsync<AttemptView>($"/api/attempts/{attempt.Id}"))!.Status);

        var done = await Post<AttemptView>($"/api/investigations/{attempt.Id}/submit",
            new { answers = new Dictionary<string, string>(), explanation = "I could not work out what happened from the logs." });
        Assert.False(done.Debrief!.Card.Resolved);
        Assert.Contains("authentication", done.Debrief.Skills);
        var dashboard = (await _http.GetFromJsonAsync<Dashboard>("/api/dashboard"))!;
        Assert.Contains(dashboard.Skills, s => s.Skill == "authentication" && s.Hints == 1);
        Assert.Contains((await _http.GetFromJsonAsync<AttemptView[]>("/api/attempts"))!, a => a.Investigation && a.Title == "The slow remote desktop server");
    }

    [Theory]
    [InlineData("account", "yuki.banerjee", @"RIDGEWAY\Yuki.Banerjee", true)]
    [InlineData("account", "yuki.banerjee", "yuki", false)]
    [InlineData("ipAddress", "198.51.100.14", "::ffff:198.51.100.14", true)]
    [InlineData("ipAddress", "198.51.100.14", "198.51.100.15", false)]
    [InlineData("integer", "23", "23", true)]
    [InlineData("host", "RID-WS-0001.corp.ridgeway.internal", "rid-ws-0001", true)]
    [InlineData("text", "whoami /all", @"""C:\Windows\System32\whoami.exe""  /all", true)]
    [InlineData("text", "whoami /all", "whoami", false)]
    [InlineData("text", @"C:\Windows\System32\cmd.exe /c copy C:\a\b.txt", @"cmd /c copy C:\a\b.txt", true)]
    [InlineData("text", @"C:\Windows\powershell.exe -File .\jobs\sync.ps1", "sync.ps1", false)]
    [InlineData("singleChoice", "b", "a", false)]
    public void Answers_are_compared_by_their_meaning(string type, string answer, string given, bool correct) =>
        Assert.Equal(correct, Grading.Correct(new("q", "?", type, [], [], answer, "", []), given));
}
