using System.Net;
using System.Net.Sockets;

namespace VeyraLabs.Api.Ai;

/// <summary>
/// Connects to every address of a name at once and keeps the first that answers. "localhost" is both ::1 and
/// 127.0.0.1, and LM Studio listens on only one: trying them in turn costs about two seconds on Windows, because a
/// refused connection is retried before it is reported. On this computer a server that is running is connected to at
/// once, however slow it is to answer, so those retries are cut short.
/// </summary>
public static class LoopbackConnect
{
    private static readonly TimeSpan LocalLimit = TimeSpan.FromMilliseconds(500);

    public static async ValueTask<Stream> ConnectAsync(SocketsHttpConnectionContext context, CancellationToken cancel)
    {
        var host = context.DnsEndPoint.Host;
        var addresses = IPAddress.TryParse(host, out var literal) ? [literal] : await Dns.GetHostAddressesAsync(host, cancel);
        using var others = CancellationTokenSource.CreateLinkedTokenSource(cancel);
        if (addresses.All(IPAddress.IsLoopback)) others.CancelAfter(LocalLimit);
        var attempts = addresses.Select(a => OpenAsync(a, context.DnsEndPoint.Port, others.Token)).ToList();
        Exception? failure = null;
        while (attempts.Count > 0)
        {
            var done = await Task.WhenAny(attempts);
            attempts.Remove(done);
            if (done.IsCompletedSuccessfully)
            {
                await others.CancelAsync();
                // One that connected in the same moment is closed again.
                foreach (var late in attempts)
                    _ = late.ContinueWith(t => t.Result.Dispose(), CancellationToken.None, TaskContinuationOptions.OnlyOnRanToCompletion, TaskScheduler.Default);
                return new NetworkStream(done.Result, ownsSocket: true);
            }
            failure = done.Exception?.InnerException ?? failure;
        }
        cancel.ThrowIfCancellationRequested();
        if (others.IsCancellationRequested) throw new SocketException((int)SocketError.ConnectionRefused);
        throw failure ?? new SocketException((int)SocketError.HostNotFound);
    }

    private static async Task<Socket> OpenAsync(IPAddress address, int port, CancellationToken cancel)
    {
        var socket = new Socket(address.AddressFamily, SocketType.Stream, ProtocolType.Tcp) { NoDelay = true };
        try
        {
            await socket.ConnectAsync(address, port, cancel);
            return socket;
        }
        catch
        {
            socket.Dispose();
            throw;
        }
    }
}
