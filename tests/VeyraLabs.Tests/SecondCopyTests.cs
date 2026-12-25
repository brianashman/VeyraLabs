using System.Net;
using System.Net.Sockets;
using System.Text;
using VeyraLabs.Api;
using Xunit;

namespace VeyraLabs.Tests;

public class SecondCopyTests
{
    private static int PortOf(TcpListener listener) => ((IPEndPoint)listener.LocalEndpoint).Port;

    private static async Task<(bool Stops, string Said, string? Opened)> Try(int port)
    {
        var said = new StringBuilder();
        string? opened = null;
        var stops = await SecondCopy.StopsHereAsync($"http://127.0.0.1:{port}", line => said.AppendLine(line), url => opened = url);
        return (stops, said.ToString(), opened);
    }

    /// <summary>Answers one request with this body.</summary>
    private static async Task Answer(TcpListener listener, string body)
    {
        using var client = await listener.AcceptTcpClientAsync();
        var stream = client.GetStream();
        _ = await stream.ReadAsync(new byte[4096]);
        await stream.WriteAsync(Encoding.ASCII.GetBytes($"HTTP/1.1 200 OK\r\nContent-Length: {body.Length}\r\nConnection: close\r\n\r\n{body}"));
    }

    [Fact]
    public async Task The_running_copy_is_asked_where_nothing_goes_to_the_internet()
    {
        using var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var asked = Task.Run(async () =>
        {
            using var client = await listener.AcceptTcpClientAsync();
            var stream = client.GetStream();
            var request = new byte[4096];
            var read = await stream.ReadAsync(request);
            const string body = """{"current":"0.5.0"}""";
            await stream.WriteAsync(Encoding.ASCII.GetBytes($"HTTP/1.1 200 OK\r\nContent-Length: {body.Length}\r\nConnection: close\r\n\r\n{body}"));
            return Encoding.ASCII.GetString(request, 0, read);
        });
        await Try(PortOf(listener));
        Assert.StartsWith("GET /api/running ", await asked);
    }

    [Fact]
    public async Task A_free_port_starts_as_usual()
    {
        var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var port = PortOf(listener);
        listener.Stop();
        Assert.False((await Try(port)).Stops);
    }

    [Theory]
    [InlineData("""{"current":"0.4.0"}""", "Veyra Labs 0.4.0 is already running", true)]
    [InlineData("<p>another program", "Another program is using port", false)]
    public async Task A_taken_port_is_explained_and_only_Veyra_Labs_is_opened(string body, string expected, bool opens)
    {
        using var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var answering = Answer(listener, body);
        var (stops, said, opened) = await Try(PortOf(listener));
        await answering;
        Assert.True(stops);
        Assert.Contains(expected, said);
        Assert.Equal(opens, opened is not null);
    }
}
