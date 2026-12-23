using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using VeyraLabs.Api;
using VeyraLabs.Api.Ai;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Tests;

public sealed class WalkthroughTests : IDisposable
{
    private readonly FakeAskServer _model = new() { Loaded = false };
    private readonly AppFactory _app = new();
    private readonly HttpClient _http;
    private readonly IServiceProvider _services;

    public WalkthroughTests()
    {
        var app = _app.WithWebHostBuilder(b => b.ConfigureTestServices(s => s.AddSingleton<HttpMessageHandler>(_model)));
        _http = app.CreateClient(new() { BaseAddress = new Uri("http://localhost") });
        _services = app.Services;
    }

    public void Dispose() => _app.Dispose();

    private async Task<T> Read<T>(HttpResponseMessage response)
    {
        Assert.True(response.IsSuccessStatusCode, await response.Content.ReadAsStringAsync());
        return (await response.Content.ReadFromJsonAsync<T>(new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web)))!;
    }

    private async Task<string> Start()
    {
        var id = new ExerciseLibrary().BuiltIn.First(p => p.Os == "linux").Id;
        return (await Read<AttemptView>(await _http.PostAsJsonAsync("/api/attempts", new { exerciseId = id, seed = 5 }))).Id;
    }

    private async Task OpenTerminal(string id)
    {
        var attempts = _services.GetRequiredService<AttemptService>();
        await _services.GetRequiredService<TerminalRegistry>()
            .OpenAsync("test-" + id, attempts.Terminal(id), 100, 30, CancellationToken.None, attemptId: id);
    }

    [Fact]
    public async Task A_walked_problem_is_checked_but_earns_nothing_and_is_not_solved()
    {
        var id = await Start();
        var walk = await Read<WalkView>(await _http.PostAsync($"/api/attempts/{id}/walk", null));
        Assert.True(walk.Started);
        // Only the next command is shown, not the rest of the fix.
        Assert.Single(walk.Steps);

        var early = await _http.PostAsJsonAsync($"/api/attempts/{id}/walk/run", new { step = 0 });
        Assert.Equal(HttpStatusCode.Conflict, early.StatusCode);
        await OpenTerminal(id);
        for (var step = 0; step < walk.Total; step++)
            walk = await Read<WalkView>(await _http.PostAsJsonAsync($"/api/attempts/{id}/walk/run", new { step }));
        Assert.Equal(walk.Total, walk.Done);
        Assert.Contains(walk.Steps, s => s.Output.Length > 0);
        Assert.All(walk.Steps, s => Assert.False(s.Output.Contains('\x1b')));
        Assert.NotNull(walk.Next);

        var said = await Read<WalkSay>(await _http.PostAsJsonAsync($"/api/attempts/{id}/walk/say", new { step = 0, after = false }));
        Assert.Equal(("", walk.Steps[0].Why), (said.By, said.Text));

        var finished = await Read<AttemptView>(await _http.PostAsJsonAsync($"/api/attempts/{id}/submit", new { text = "" }));
        Assert.Equal("walked", finished.Status);
        Assert.All(finished.Debrief!.Card.Checks, c => Assert.True(c.Passed, c.Label));
        Assert.Equal(0, finished.Debrief.Card.Xp);
        var listed = await Read<ExerciseSummary[]>(await _http.GetAsync("/api/exercises"));
        Assert.DoesNotContain(listed, e => e.Solved);
    }

    [Fact]
    public async Task Without_a_walkthrough_nothing_can_be_played_and_an_explanation_is_still_required()
    {
        var id = await Start();
        await OpenTerminal(id);
        Assert.Equal(HttpStatusCode.Conflict, (await _http.PostAsJsonAsync($"/api/attempts/{id}/walk/run", new { step = 0 })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _http.PostAsJsonAsync($"/api/attempts/{id}/submit", new { text = "" })).StatusCode);
    }

    [Fact]
    public void Model_text_naming_another_command_or_an_unseen_mode_is_not_used()
    {
        var step = new WalkStep("look", "sudo ls -ld /srv/reports", "why", "reading");
        Assert.True(Walkthroughs.Usable("The folder is drwxr-x--- so the group cannot write.", step, "drwxr-x--- 2 root reports /srv/reports"));
        Assert.False(Walkthroughs.Usable("The folder is mode 2770 and looks right to us.", step, "drwxr-x--- 2 root reports /srv/reports"));
        Assert.False(Walkthroughs.Usable("Next we should run chmod on the folder to fix it.", step, null));
    }
}
