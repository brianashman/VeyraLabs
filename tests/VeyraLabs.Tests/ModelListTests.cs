using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
using VeyraLabs.Api.Ai;
using VeyraLabs.Api.Data;
using Xunit;

namespace VeyraLabs.Tests;

/// <summary>Timed, so it runs by itself: other tests filling every core would make a quick answer look slow.</summary>
[CollectionDefinition("alone", DisableParallelization = true)]
public sealed class Alone;

[Collection("alone")]
public sealed class ModelListTests : IDisposable
{
    private readonly string _directory = Directory.CreateTempSubdirectory("veyralabs-models-").FullName;

    public void Dispose() => Directory.Delete(_directory, recursive: true);

    /// <summary>Counts what reaches the server, and answers once <see cref="Open"/> completes.</summary>
    private sealed class Server : HttpMessageHandler
    {
        public int Asked;
        public bool Listening;
        public TaskCompletionSource Open = new(TaskCreationOptions.RunContinuationsAsynchronously);

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancel)
        {
            Interlocked.Increment(ref Asked);
            await Open.Task.WaitAsync(cancel);
            if (!Listening) throw new HttpRequestException("refused");
            return new(HttpStatusCode.OK) { Content = new StringContent("""{"models":[{"key":"m","loaded_instances":[{"id":"m"}]}]}""") };
        }
    }

    [Fact]
    public async Task Callers_share_one_question_and_an_absent_server_is_left_alone_for_a_moment()
    {
        var server = new Server();
        var models = new LocalModels(new AiClient(server), new Store(Path.Combine(_directory, "db.sqlite")), null!);
        var together = Enumerable.Range(0, 5).Select(_ => models.ListAsync(CancellationToken.None)).ToArray();
        server.Open.SetResult();
        Assert.All(await Task.WhenAll(together), list => Assert.False(list.Ready));
        Assert.Equal(1, server.Asked);

        server.Listening = true;
        Assert.False((await models.ListAsync(CancellationToken.None)).Ready);
        Assert.Equal(1, server.Asked);

        // Looking at the settings asks again, and a server that answers is asked every time.
        models.Forget();
        Assert.True((await models.ListAsync(CancellationToken.None)).Ready);
        Assert.True((await models.ListAsync(CancellationToken.None)).Ready);
        Assert.Equal(3, server.Asked);
    }

    [Fact]
    public async Task Nothing_listening_on_this_computer_is_known_quickly()
    {
        var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        listener.Stop();
        using var client = new HttpClient(new SocketsHttpHandler { ConnectCallback = LoopbackConnect.ConnectAsync });

        var watch = Stopwatch.StartNew();
        await Assert.ThrowsAsync<HttpRequestException>(() => client.GetStringAsync($"http://127.0.0.1:{port}/", CancellationToken.None));
        // Windows alone takes about two seconds to say so.
        Assert.True(watch.Elapsed < TimeSpan.FromSeconds(1.7), $"took {watch.Elapsed}");
    }
}
