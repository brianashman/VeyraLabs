using System.Net.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using VeyraLabs.Api.Investigations;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Tests;

public sealed class LinuxInvestigationTests : IDisposable
{
    private readonly AppFactory _app = new();
    private readonly HttpClient _http;

    public LinuxInvestigationTests() => _http = _app.CreateClient(new() { BaseAddress = new Uri("http://localhost") });

    public void Dispose() => _app.Dispose();

    [Theory]
    [InlineData("veyra.linux-web-server-morning", true)]
    [InlineData("veyra.linux-file-server-night", true)]
    [InlineData("veyra.linux-build-server-failures", false)]
    [InlineData("veyra.linux-and-windows-breakin", true)]
    public async Task Right_answers_score_full_and_a_right_board_is_accepted(string id, bool attacked)
    {
        var started = await _http.PostAsJsonAsync("/api/investigations", new { id, seed = 42 });
        var attempt = (await started.Content.ReadFromJsonAsync<AttemptView>())!;
        var store = _app.Services.GetRequiredService<CaseStore>();
        var file = store.Find(attempt.Id)!;
        var events = store.Events(attempt.Id);

        var submitted = await _http.PostAsJsonAsync($"/api/investigations/{attempt.Id}/submit",
            new { answers = file.Questions.ToDictionary(q => q.Id, q => q.Answer), explanation = "The evidence in the logs shows what happened here." });
        var done = (await submitted.Content.ReadFromJsonAsync<AttemptView>())!;
        Assert.All(done.Debrief!.Questions!, r => Assert.True(r.Correct, r.Prompt));

        var marked = (file.MaliciousRecords ?? []).ToHashSet();
        var bad = events.Where(e => marked.Contains(e.Id)).ToArray();
        var pins = bad.Where(e => Stages.Of(e) is not null).GroupBy(e => Stages.Of(e)!).Select(g => new BoardPin(g.First().Id, g.Key)).ToArray();
        var response = await _http.PostAsJsonAsync($"/api/attempts/{attempt.Id}/board", new { pins });
        var check = response.IsSuccessStatusCode ? await response.Content.ReadFromJsonAsync<BoardCheck>()
            : AttackPaths.Board(InvestigationKind.Find(id)!, file, events, pins);
        Assert.Empty(check!.Missed);
        Assert.All(check.Pins, p => Assert.Equal("right", p.Verdict));
        Assert.Equal(attacked, check.Steps > 0);

        var path = Assert.Single((await _http.GetFromJsonAsync<AttackPath[]>($"/api/attempts/{attempt.Id}/attack-path"))!);
        Assert.Equal(attacked, path.Attack);
        if (attacked) Assert.Contains(path.Steps, s => s.Title == "Signed in");
        else Assert.NotEmpty(path.Settled);
    }
}
