using System.Net;
using System.Net.Sockets;
using VeyraLabs.Api.Ai;
using Xunit;

namespace VeyraLabs.Tests;

public sealed class LoopbackConnectTests
{
    [Theory]
    [InlineData("127.0.0.1")]
    [InlineData("::1")]
    public async Task Localhost_reaches_a_server_on_either_address(string address)
    {
        var listener = new TcpListener(IPAddress.Parse(address), 0);
        listener.Start();
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        var accept = listener.AcceptSocketAsync();
        using var client = new HttpClient(new SocketsHttpHandler { ConnectCallback = LoopbackConnect.ConnectAsync });
        var request = client.GetStringAsync($"http://localhost:{port}/", CancellationToken.None);
        using var server = await accept.WaitAsync(TimeSpan.FromSeconds(10), CancellationToken.None);
        await server.ReceiveAsync(new byte[1024], SocketFlags.None, CancellationToken.None);
        await server.SendAsync("HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok"u8.ToArray(), SocketFlags.None, CancellationToken.None);
        Assert.Equal("ok", await request);
        listener.Stop();
    }
}
