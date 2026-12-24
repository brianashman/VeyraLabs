using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using VeyraLabs.Api.Ai;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Tests;

/// <summary>LM Studio's model description plus one canned chat answer.</summary>
public sealed class FakeStudioServer : HttpMessageHandler
{
    public List<(string Path, string Body)> Requests { get; } = [];
    public bool Vision = true;
    public bool Describes = true;
    public string Reply = "";
    /// <summary>Runs while the model is "thinking".</summary>
    public Func<Task>? Meanwhile;

    public void Answer(string reply, string title, string ticket, params string[] faults) =>
        Reply = JsonSerializer.Serialize(new { reply, faults, title, ticket });

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancel)
    {
        var path = request.RequestUri!.AbsolutePath;
        Requests.Add((path, request.Content is null ? "" : await request.Content.ReadAsStringAsync(cancel)));
        if (path == "/api/v1/models")
            return Describes
                ? Json(JsonSerializer.Serialize(new
                {
                    models = new[] { new { key = "tiny-model", max_context_length = 8000,
                        capabilities = new { vision = Vision, reasoning = new { allowed_options = new[] { "off", "on" } } } } },
                }))
                : new(HttpStatusCode.NotFound);
        if (path.StartsWith("/api/")) return new(HttpStatusCode.NotFound);
        if (path.EndsWith("/models")) return Json("""{"data":[{"id":"tiny-model"}]}""");
        if (Meanwhile is { } happens) await happens();
        return Json(JsonSerializer.Serialize(new { choices = new[] { new { message = new { content = Reply } } } }));
    }

    private static HttpResponseMessage Json(string text) => new(HttpStatusCode.OK) { Content = new StringContent(text, Encoding.UTF8, "application/json") };
}

public sealed class StudioTests : IDisposable
{
    private const string Picture = "data:image/png;base64,iVBORw0KGgo=";
    private readonly FakeStudioServer _model = new();
    private readonly AppFactory _app = new();
    private readonly HttpClient _http;

    public StudioTests() => _http = Client(_app);

    private HttpClient Client(AppFactory app) => app
        .WithWebHostBuilder(b => b.ConfigureTestServices(s => s.AddSingleton<HttpMessageHandler>(_model)))
        .CreateClient(new() { BaseAddress = new Uri("http://localhost") });

    public void Dispose() => _app.Dispose();

    private async Task<SessionView> Session() =>
        (await (await _http.PostAsJsonAsync("/api/studio/sessions", new { })).Content.ReadFromJsonAsync<SessionView>())!;

    private Task<HttpResponseMessage> Send(string id, string text, string? image = null, bool think = true) =>
        _http.PostAsJsonAsync($"/api/studio/sessions/{id}/messages", new { text, image, think });

    [Fact]
    public async Task A_chat_deleted_while_the_model_is_answering_stays_deleted()
    {
        var session = await Session();
        _model.Answer("No idea yet.", "", "");
        _model.Meanwhile = () => _http.DeleteAsync($"/api/studio/sessions/{session.Id}");

        Assert.Equal(HttpStatusCode.NotFound, (await Send(session.Id, "something about printers")).StatusCode);

        Assert.Equal("[]", await _http.GetStringAsync("/api/studio/sessions"));
    }

    [Fact]
    public async Task Every_combination_of_faults_is_playable()
    {
        var ids = FaultCatalog.All.Select(f => f.Id).ToArray();
        var combinations = Enumerable.Range(1, (1 << ids.Length) - 1)
            .Select(mask => ids.Where((_, i) => (mask & (1 << i)) != 0).ToArray())
            .Where(set => set.Length <= FaultCatalog.MaximumFaults && FaultCatalog.Choose(set).Length == set.Length)
            .ToArray();
        Assert.True(combinations.Length > 60);
        foreach (var set in combinations)
        {
            try { await FaultCatalog.RequirePlayableAsync(FaultCatalog.Compose("x", "Title", "Something is wrong.", FaultCatalog.Choose(set))); }
            catch (InvalidDataException e) { Assert.Fail($"{string.Join('+', set)}: {e.Message}"); }
        }
    }

    [Fact]
    public async Task A_described_exercise_is_drafted_published_and_kept_after_a_restart()
    {
        _model.Answer("Done.", "Orders stopped loading", "Staff say orders stopped loading. Check http://10.0.0.5:81/x now.", "wrong-port", "bogus");
        var session = await Session();
        var drafted = (await (await Send(session.Id, "something about networking")).Content.ReadFromJsonAsync<SessionView>())!;
        var draft = drafted.Messages[^1].Draft!;
        Assert.Equal("Orders stopped loading", drafted.Title);
        Assert.StartsWith("Staff say orders stopped loading. The database runs on this server under the name db.veyra.internal. When you are done, http://127.0.0.1:", draft.Ticket);
        Assert.DoesNotContain("10.0.0.5", draft.Ticket);
        Assert.Equal(["Listening on the wrong port"], draft.Faults);
        Assert.Equal("", draft.ExerciseId);
        Assert.DoesNotContain("made-", await _http.GetStringAsync("/api/exercises"));

        var published = (await (await _http.PostAsync($"/api/studio/sessions/{session.Id}/messages/{drafted.Messages[^1].Seq}/publish", null))
            .Content.ReadFromJsonAsync<SessionView>())!;
        var id = published.Messages[^1].Draft!.ExerciseId;
        Assert.StartsWith("made-", id);

        var started = await (await _http.PostAsJsonAsync("/api/attempts", new { exerciseId = id, seed = 3 })).Content.ReadFromJsonAsync<AttemptView>();
        Assert.Equal("active", started!.Status);

        var again = Client(_app); // a second host over the same data folder stands in for a restart
        var list = await again.GetFromJsonAsync<ExerciseSummary[]>("/api/exercises");
        Assert.True(list!.Single(e => e.Id == id).Custom);

        Assert.Equal(HttpStatusCode.NoContent, (await again.DeleteAsync($"/api/exercises/{id}")).StatusCode);
        Assert.DoesNotContain(await again.GetFromJsonAsync<ExerciseSummary[]>("/api/exercises") ?? [], e => e.Id == id);
        Assert.Equal("Orders stopped loading", (await again.GetFromJsonAsync<AttemptView>($"/api/attempts/{started.Id}"))!.Title);
    }

    [Fact]
    public async Task A_draft_never_repeats_a_reply_or_ticket_that_gives_the_answer_away()
    {
        _model.Answer("It was never set to come up by itself.", "Disabled service", "The service is disabled.", "service-disabled");
        var session = await Session();
        var result = (await (await Send(session.Id, "boot problem")).Content.ReadFromJsonAsync<SessionView>())!;
        var message = result.Messages[^1];
        Assert.StartsWith("Here is a draft with one fault", message.Content);
        Assert.DoesNotContain("disabled", message.Content + message.Draft!.Title + message.Draft.Ticket, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Pictures_and_thinking_depend_on_what_the_model_reports()
    {
        _model.Answer("Sorry, this lab has no Windows.", "", "");
        var session = await Session();
        Assert.True((await Send(session.Id, "like this", Picture, think: false)).IsSuccessStatusCode);
        var chat = _model.Requests.Last(r => r.Path.EndsWith("/completions")).Body;
        Assert.Contains("image_url", chat);
        Assert.Contains("\"reasoning_effort\":\"none\"", chat);

        _model.Vision = false;
        var completions = _model.Requests.Count(r => r.Path.EndsWith("/completions"));
        Assert.Equal(HttpStatusCode.BadRequest, (await Send(session.Id, "and this", Picture)).StatusCode);
        Assert.Equal(completions, _model.Requests.Count(r => r.Path.EndsWith("/completions")));
        // An earlier picture is not replayed to a model that cannot see it.
        Assert.True((await Send(session.Id, "without")).IsSuccessStatusCode);
        Assert.DoesNotContain("image_url", _model.Requests.Last(r => r.Path.EndsWith("/completions")).Body);

        _model.Describes = false;
        var unknown = await _http.GetFromJsonAsync<ModelCapabilities>("/api/ai/capabilities");
        Assert.Equal((false, false, false), (unknown!.Known, unknown.Vision, unknown.Thinking));
        Assert.Equal(HttpStatusCode.BadRequest, (await Send(session.Id, "like this", Picture)).StatusCode);
    }

    [Fact]
    public async Task Any_problem_can_be_deleted_and_restored_even_after_a_restart()
    {
        foreach (var id in new[] { "inventory-offline", "veyra.rdp-password-spray" })
            Assert.Equal(HttpStatusCode.NoContent, (await _http.DeleteAsync($"/api/exercises/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _http.DeleteAsync("/api/exercises/nothing")).StatusCode);

        var again = Client(_app);
        Assert.DoesNotContain(await again.GetFromJsonAsync<ExerciseSummary[]>("/api/exercises") ?? [], e => e.Id == "inventory-offline");
        var removed = await again.GetFromJsonAsync<RemovedProblem[]>("/api/exercises/removed");
        Assert.Equal(["inventory-offline", "veyra.rdp-password-spray"], removed!.Select(r => r.Id).Order());
        Assert.NotEqual("inventory-offline", (await again.GetFromJsonAsync<Dashboard>("/api/dashboard"))!.Next?.ExerciseId);

        foreach (var problem in removed!) await again.PostAsync($"/api/exercises/{problem.Id}/restore", null);
        Assert.Empty(await again.GetFromJsonAsync<RemovedProblem[]>("/api/exercises/removed") ?? []);
        Assert.Contains(await again.GetFromJsonAsync<ExerciseSummary[]>("/api/exercises") ?? [], e => e.Id == "inventory-offline");
    }

    [Fact]
    public async Task A_problem_can_be_written_by_hand_and_sessions_renamed_and_deleted()
    {
        var clash = new { title = "Clash", faults = new[] { "config-unreadable", "config-exposed" } };
        Assert.Equal(HttpStatusCode.BadRequest, (await _http.PostAsJsonAsync("/api/exercises", clash)).StatusCode);
        var mine = new { title = "My own ticket", ticket = "", faults = new[] { "service-disabled" } };
        Assert.Equal(HttpStatusCode.NoContent, (await _http.PostAsJsonAsync("/api/exercises", mine)).StatusCode);
        Assert.True((await _http.GetFromJsonAsync<ExerciseSummary[]>("/api/exercises"))!.Single(e => e.Title == "My own ticket").Custom);

        var first = await Session();
        Assert.NotEqual(first.Id, (await Session()).Id);
        await _http.PutAsJsonAsync($"/api/studio/sessions/{first.Id}", new { title = "Reboot practice" });
        _model.Answer("", "Another title", "Something is off.", "service-stopped");
        var sent = await (await Send(first.Id, "anything")).Content.ReadFromJsonAsync<SessionView>();
        Assert.Equal("Reboot practice", sent!.Title);

        Assert.Equal(HttpStatusCode.NoContent, (await _http.DeleteAsync("/api/studio/sessions")).StatusCode);
        Assert.Equal("[]", await _http.GetStringAsync("/api/studio/sessions"));
    }
}
