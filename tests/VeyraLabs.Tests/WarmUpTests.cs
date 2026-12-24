using VeyraLabs.Api.Ai;

namespace VeyraLabs.Tests;

public sealed class WarmUpTests
{
    [Fact]
    public async Task A_loaded_local_model_is_asked_for_one_token()
    {
        var server = new FakeAskServer();
        var requests = new Recorder(server);
        await new AiClient(requests).WarmUpAsync(new AiSettings());
        Assert.Contains(requests.Posts, body => body.Contains("\"max_tokens\":1", StringComparison.Ordinal));
    }

    [Theory]
    [InlineData(false, "http://localhost:1234/v1")]
    [InlineData(true, "https://models.example.com/v1")]
    public async Task Nothing_is_sent_without_a_loaded_model_or_to_another_computer(bool loaded, string endpoint)
    {
        var requests = new Recorder(new FakeAskServer { Loaded = loaded });
        await new AiClient(requests).WarmUpAsync(new AiSettings(endpoint));
        Assert.Empty(requests.Posts);
    }

    private sealed class Recorder(HttpMessageHandler inner) : DelegatingHandler(inner)
    {
        public List<string> Posts { get; } = [];

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancel)
        {
            if (request.Method == HttpMethod.Post) Posts.Add(await request.Content!.ReadAsStringAsync(cancel));
            return await base.SendAsync(request, cancel);
        }
    }
}
