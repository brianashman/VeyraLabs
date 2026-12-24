using System.Net;
using System.Text;
using VeyraLabs.Api.Ai;
using VeyraLabs.Api.Data;

namespace VeyraLabs.Tests;

public sealed class ServerTests
{
    /// <summary>Answers by path. A path it does not know is a 404, and no entry at all means nothing is listening.</summary>
    private sealed class Server(Func<HttpRequestMessage, (int Status, string Body)?> answer) : HttpMessageHandler
    {
        public List<(string Url, string Body, string? Auth)> Requests { get; } = [];

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancel)
        {
            var body = request.Content is null ? "" : await request.Content.ReadAsStringAsync(cancel);
            lock (Requests) Requests.Add((request.RequestUri!.ToString(), body, request.Headers.Authorization?.ToString()));
            var (status, text) = answer(request) ?? throw new HttpRequestException("refused");
            return new((HttpStatusCode)status) { RequestMessage = request, Content = new StringContent(text, Encoding.UTF8) };
        }
    }

    // As Unsloth answers: no list of LM Studio's kind, and each model marked loaded or not.
    private static Server Unsloth(bool loaded, string chat = "") => new(request => request.RequestUri!.AbsolutePath switch
    {
        "/v1/models" => (200, """{"data":[{"id":"on-disk","loaded":false},{"id":"in-memory","loaded":""" + (loaded ? "true" : "false") + "}]}"),
        "/v1/chat/completions" => (200, chat),
        "/api/v1/models" => (200, "<!doctype html><title>Unsloth</title>"),
        _ => (404, ""),
    });

    private static readonly AiSettings Settings = new("http://localhost:8888/v1", ApiKey: "sk-unsloth-abc");

    [Fact]
    public async Task Only_a_model_marked_loaded_is_used()
    {
        var server = Unsloth(loaded: true);
        var ai = new AiClient(server);
        Assert.Equal("in-memory", await ai.ResolveModelAsync(Settings, default));
        await Assert.ThrowsAsync<VeyraLabs.Api.LabException>(() => ai.ResolveModelAsync(Settings with { Model = "on-disk" }, default));
        await Assert.ThrowsAsync<VeyraLabs.Api.LabException>(async () =>
        {
            await foreach (var _ in ai.StreamAsync(Settings, "on-disk", [new("user", "hi")], default)) { }
        });
        Assert.DoesNotContain(server.Requests, r => r.Url.EndsWith("/completions"));

        var none = await ServerCheck.RunAsync(new AiClient(Unsloth(loaded: false)), Settings, default);
        Assert.Equal((false, "no-model"), (none.Ok, none.Problem));
    }

    [Fact]
    public async Task Thinking_is_left_out_of_the_answer_and_switched_off_where_asked()
    {
        static string Piece(string delta, string finish = "null") => "data: {\"choices\":[{\"delta\":" + delta + ",\"finish_reason\":" + finish + "}]}\n\n";
        var server = Unsloth(true, Piece("""{"content":"","reasoning_content":"secret plan"}""") + Piece("""{"content":"Use stat."}""") + "data: [DONE]\n\n");
        var words = "";
        await foreach (var piece in new AiClient(server).StreamAsync(Settings, "in-memory", [new("user", "hi")], default, think: false)) words += piece;
        Assert.Equal("Use stat.", words);
        Assert.Contains("\"enable_thinking\":false", server.Requests[^1].Body);

        var spent = Unsloth(true, Piece("""{"content":"","reasoning_content":"on and on"}""", "\"length\"") + "data: [DONE]\n\n");
        var error = await Assert.ThrowsAsync<VeyraLabs.Api.LabException>(async () =>
        {
            await foreach (var _ in new AiClient(spent).StreamAsync(Settings, "in-memory", [new("user", "hi")], default)) { }
        });
        Assert.Contains("thinking", error.Message);
    }

    [Fact]
    public async Task A_failed_test_says_what_is_wrong_without_quoting_the_key()
    {
        static async Task<ServerReport> Check(int? status, string body) =>
            await ServerCheck.RunAsync(new AiClient(new Server(_ => status is { } s ? (s, body) : null)), Settings, default);

        Assert.Equal("unreachable", (await Check(null, "")).Problem);
        Assert.Equal("key", (await Check(401, "Invalid key sk-unsloth-abc")).Problem);
        Assert.Equal("not-ai", (await Check(200, "<html>")).Problem);
        var other = await Check(500, "bad sk-unsloth-abc here");
        Assert.Equal("not-ai", other.Problem);
        Assert.DoesNotContain("sk-unsloth-abc", other.Message);
    }

    [Fact]
    public async Task Looking_for_servers_sends_no_key()
    {
        var server = new Server(request => request.RequestUri!.Port switch
        {
            1234 => (200, """{"data":[{"id":"m"}]}"""),
            8888 => (401, ""),
            _ => null,
        });
        var found = await ServerCheck.FindAsync(new AiClient(server), default);
        Assert.Equal([("LM Studio", false), ("Unsloth", true)], found.Select(f => (f.Name, f.NeedsKey)));
        Assert.All(server.Requests, r => Assert.Null(r.Auth));
    }

    [Fact]
    public void The_key_is_sealed_on_disk_and_a_bare_address_gets_its_path()
    {
        var folder = Directory.CreateTempSubdirectory("veyralabs-key-").FullName;
        var store = new Store(Path.Combine(folder, "test.db"));
        store.SaveAiSettings(Settings);
        Assert.Equal("sk-unsloth-abc", store.AiSettings().ApiKey);
        if (OperatingSystem.IsWindows()) Assert.DoesNotContain("sk-unsloth-abc", KeyVault.Seal(Settings.ApiKey));
        // A key an older version wrote as it was is still read.
        Assert.Equal("sk-old", KeyVault.Open("sk-old"));
        Assert.DoesNotContain("sk-unsloth-abc", Settings.ToString());
        Assert.Equal("http://localhost:8888/v1", new AiSettings("http://localhost:8888/").Validated().Endpoint);
    }
}
