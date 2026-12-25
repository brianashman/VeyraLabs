using System.Net;
using System.Net.Sockets;
using System.Text.Json;

namespace VeyraLabs.Api;

/// <summary>
/// Opening the program while it is already running is an easy thing to do. It is noticed before anything is read or
/// written, said in a sentence, and the running one is opened, where the server would otherwise fail with a page of
/// stack trace.
/// </summary>
public static class SecondCopy
{
    /// <summary>True when the address is taken, after saying by what. Only addresses on this computer are looked at.</summary>
    public static async Task<bool> StopsHereAsync(string urls, Action<string> say, Action<string>? open)
    {
        if (!Uri.TryCreate(urls.Split(';')[0], UriKind.Absolute, out var url) || url.Host is not ("localhost" or "127.0.0.1") || Free(url.Port))
            return false;
        var address = url.GetLeftPart(UriPartial.Authority);
        if (await RunningVersionAsync(address) is not { } version)
        {
            say($"Another program is using port {url.Port}, so Veyra Labs cannot start there.");
            say($"Close that program, or start Veyra Labs on another port: add --urls=http://localhost:{(url.Port < 65535 ? url.Port + 1 : 5181)}");
            return true;
        }
        say($"Veyra Labs {version} is already running at {address}.");
        say("To start this one instead, close the other one's window first.");
        open?.Invoke(address);
        return true;
    }

    private static bool Free(int port)
    {
        foreach (var address in new[] { IPAddress.Loopback, IPAddress.IPv6Loopback })
        {
            using var listener = new TcpListener(address, port);
            try
            {
                listener.Start();
            }
            catch (SocketException e) when (e.SocketErrorCode is SocketError.AddressAlreadyInUse or SocketError.AccessDenied)
            {
                return false;
            }
            catch (SocketException)
            {
                // No IPv6 here, for one.
            }
        }
        return true;
    }

    /// <summary>The version of the Veyra Labs that answers there, or null when something else does, or nothing.</summary>
    private static async Task<string?> RunningVersionAsync(string address)
    {
        using var client = new HttpClient(new SocketsHttpHandler { UseProxy = false }) { Timeout = TimeSpan.FromSeconds(3) };
        // Copies from before /api/running only have the second, which may first ask GitHub.
        foreach (var path in new[] { "/api/running", "/api/updates" })
        {
            try
            {
                using var answer = JsonDocument.Parse(await client.GetStringAsync(address + path));
                if (answer.RootElement.ValueKind == JsonValueKind.Object && answer.RootElement.TryGetProperty("current", out var current))
                    return current.GetString();
            }
            catch (Exception e) when (e is HttpRequestException or OperationCanceledException or JsonException or InvalidOperationException)
            {
                // Try the other, or say that something else is there.
            }
        }
        return null;
    }
}
