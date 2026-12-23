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

/// <summary>LM Studio with one model, loaded or not, that answers each question by the name of its schema.</summary>
public sealed class FakeAskServer : HttpMessageHandler
{
    public bool Loaded = true;
    public string Wish = """{"system":"unsaid","subjects":[],"level":"unsaid","several":false,"supported":true}""";
    public string Ticket = """{"title":"Orders are not being saved","ticket":"Our people cannot get at what they need this morning."}""";

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancel)
    {
        var path = request.RequestUri!.AbsolutePath;
        var instances = Loaded ? """[{"id":"tiny"}]""" : "[]";
        if (path == "/api/v1/models")
            return Json($$"""{"models":[{"type":"llm","key":"tiny","display_name":"Tiny","loaded_instances":{{instances}}}]}""");
        var body = await request.Content!.ReadAsStringAsync(cancel);
        var answer = body.Contains("Classify the request") ? Wish : Ticket;
        return Json(JsonSerializer.Serialize(new { choices = new[] { new { message = new { content = answer } } } }));
    }

    private static HttpResponseMessage Json(string text) => new(HttpStatusCode.OK) { Content = new StringContent(text, Encoding.UTF8, "application/json") };
}

public sealed class LabDeskTests : IDisposable
{
    private readonly FakeAskServer _model = new();
    private readonly AppFactory _app = new();
    private readonly HttpClient _http;

    public LabDeskTests() => _http = _app
        .WithWebHostBuilder(b => b.ConfigureTestServices(s => s.AddSingleton<HttpMessageHandler>(_model)))
        .CreateClient(new() { BaseAddress = new Uri("http://localhost") });

    public void Dispose() => _app.Dispose();

    private async Task<AskEvent[]> Ask(string text, bool useModel = true)
    {
        var response = await _http.PostAsJsonAsync("/api/ask", new { text, useModel });
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadAsStringAsync()).Split('\n', StringSplitOptions.RemoveEmptyEntries)
            .Select(line => JsonSerializer.Deserialize(line, AskJson.Default.AskEvent)!).ToArray();
    }

    private static LabCandidate[] Everything() => LabPicker.All(new ExerciseLibrary().BuiltIn);

    [Fact]
    public void Every_written_problem_can_be_asked_for()
    {
        var unlisted = new ExerciseLibrary().BuiltIn.Where(p => LabPicker.TopicsOf(p).Length == 0).Select(p => p.Id);
        Assert.Empty(unlisted);
        Assert.All(LabWishes.Topics, t => Assert.Contains(Everything(), c => LabPicker.TopicsOf(c).Contains(t.Id)));
    }

    [Fact]
    public async Task Every_written_linux_problem_passes_the_proof_shown_before_it_is_offered()
    {
        foreach (var problem in new ExerciseLibrary().BuiltIn.Where(p => p.Os == "linux"))
        {
            try { await LabDesk.RequireSolvableAsync(problem, 4242); }
            catch (InvalidDataException e) { Assert.Fail($"{problem.Id}: {e.Message}"); }
        }
    }

    [Theory]
    [InlineData("a hard SELinux problem", "rocky", "selinux", 3)]
    [InlineData("very hard windows lab about services", "windows", "services", 4)]
    [InlineData("an easy one about backups", "", "jobs", 1)]
    [InlineData("shared folder that a user cannot open", "", "shared-folder", 0)]
    public void The_app_reads_plain_requests_itself(string text, string system, string topic, int level)
    {
        var wish = LabWishes.FromWords(text);
        Assert.Equal(system, wish.System);
        Assert.Equal([topic], wish.Topics);
        Assert.Equal(level, wish.Difficulty);
    }

    [Fact]
    public void Picks_keep_to_the_subject_system_and_level_and_never_combine_what_the_catalog_refuses()
    {
        var all = Everything();
        var random = new Random(1);
        foreach (var topic in LabWishes.Topics)
        foreach (var system in new[] { "", "linux", "windows", "rocky" })
        foreach (var level in new[] { 0, 1, 2, 3, 4 })
        foreach (var several in new[] { false, true })
        {
            var choice = LabPicker.Pick(new(system, [topic.Id], level, several, false), "linux", all, new HashSet<string>(), random);
            var lab = Assert.IsType<LabCandidate>(choice.Lab);
            Assert.Contains(topic.Id, LabPicker.TopicsOf(lab));
            if (system.Length > 0 && lab.System != system) Assert.NotEmpty(choice.Note);
            if (level > 0 && lab.Difficulty != level) Assert.NotEmpty(choice.Note);
            if (lab.Problem is null) Assert.Equal(lab.Faults, FaultCatalog.Choose(lab.Faults.Select(f => f.Id)));
        }
    }

    [Fact]
    public void Subjects_that_share_no_lab_are_refused_by_the_app()
    {
        var choice = LabPicker.Pick(new("", ["selinux", "jobs"], 0, false, false), "linux", Everything(), new HashSet<string>(), new Random(1));
        Assert.Null(choice.Lab);
        Assert.Equal(["selinux", "jobs"], choice.Apart);
    }

    [Fact]
    public async Task A_composed_lab_is_proved_shown_without_its_cause_and_saved_only_when_started()
    {
        _model.Wish = """{"system":"linux","subjects":["shared-folder"],"level":"hard","several":true,"supported":true}""";
        var events = await Ask("my team cannot work, make it hard");
        Assert.Equal("read", events[0].Step);
        var done = events[^1];
        Assert.Equal("ready", done.Step);
        var lab = done.Lab!;
        Assert.DoesNotContain("made-", await _http.GetStringAsync("/api/exercises"));

        (await _http.PostAsJsonAsync($"/api/ask/{lab.ExerciseId}/keep", new { })).EnsureSuccessStatusCode();
        if (lab.ExerciseId.StartsWith("made-", StringComparison.Ordinal))
            Assert.Contains(lab.ExerciseId, await _http.GetStringAsync("/api/exercises"));
        var started = await _http.PostAsJsonAsync("/api/attempts", new { exerciseId = lab.ExerciseId, confirmed = false, seed = lab.Seed });
        started.EnsureSuccessStatusCode();
        var attempt = (await started.Content.ReadFromJsonAsync<AttemptView>())!;
        Assert.Equal(lab.Ticket, attempt.Ticket);
    }

    [Theory]
    [InlineData("The customer export is missing.", "customers")]
    [InlineData("Nobody can find the invoice export.", "invoices")]
    public void The_ticket_and_the_lab_name_the_same_data(string story, string data) =>
        Assert.Equal(data, FaultCatalog.Subject(FaultCatalog.Choose([FaultCatalog.TimerOff]), "A title", story));

    [Fact]
    public async Task With_no_model_loaded_it_says_so_and_picks_only_when_told_to()
    {
        _model.Loaded = false;
        var events = await Ask("a hard SELinux problem");
        Assert.Equal("no-model", Assert.Single(events).Step);

        var picked = (await Ask("a hard SELinux problem", useModel: false))[^1];
        Assert.Equal("ready", picked.Step);
        Assert.Equal("", picked.Reading!.By);
        Assert.Equal("rocky", picked.Lab!.System);
        Assert.False(picked.Lab.Simulated);
    }

    [Fact]
    public async Task A_useless_answer_from_the_model_falls_back_to_the_words()
    {
        _model.Wish = "I would love to help!";
        var done = (await Ask("an easy one about backups"))[^1];
        Assert.Equal("ready", done.Step);
        Assert.Equal("", done.Reading!.By);
        Assert.NotEmpty(done.Note);
    }

    [Fact]
    public async Task What_no_lab_holds_is_refused_with_other_choices()
    {
        var done = (await Ask("a broken kubernetes cluster"))[^1];
        Assert.Equal("refused", done.Step);
        Assert.NotEmpty(done.Choices!);
    }
}
