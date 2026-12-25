using System.Security.Cryptography;
using System.Text;
using Renci.SshNet;
using Renci.SshNet.Common;

namespace VeyraLabs.Api.Labs.Vmware;

public sealed record SshTarget(string Host, int Port, string User, string KeyPath, string? Fingerprint);

public sealed record SshResult(int ExitCode, string Output, string Error);

public interface ISshConnection : IDisposable
{
    /// <summary>SHA-256 of the server's host key, as ssh-keygen prints it.</summary>
    string Fingerprint { get; }
    Task<SshResult> RunAsync(string command, CancellationToken cancel, string? input = null);
    ITerminalSession OpenShell(int columns, int rows, Action<string> output, Action closed);
}

public interface ISshConnector
{
    Task<ISshConnection> ConnectAsync(SshTarget target, CancellationToken cancel);
}

public sealed class SshConnector : ISshConnector
{
    public async Task<ISshConnection> ConnectAsync(SshTarget target, CancellationToken cancel)
    {
        if (!File.Exists(target.KeyPath)) throw new LabException("The SSH key for this VM is missing, so it cannot be reached. Create the lab key in Settings.");
        PrivateKeyFile key;
        try { key = new PrivateKeyFile(target.KeyPath); }
        catch (SshException) { throw new LabException("The SSH key could not be read. Use a key with no passphrase."); }

        var info = new Renci.SshNet.ConnectionInfo(target.Host, target.Port, target.User, new PrivateKeyAuthenticationMethod(target.User, key))
        {
            Timeout = TimeSpan.FromSeconds(10),
        };
        var client = new SshClient(info) { KeepAliveInterval = TimeSpan.FromSeconds(30) };
        var seen = "";
        client.HostKeyReceived += (_, e) =>
        {
            seen = "SHA256:" + Convert.ToBase64String(SHA256.HashData(e.HostKey)).TrimEnd('=');
            e.CanTrust = target.Fingerprint is null || target.Fingerprint == seen;
        };
        try
        {
            await client.ConnectAsync(cancel);
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            client.Dispose();
            if (target.Fingerprint is not null && seen.Length > 0 && seen != target.Fingerprint)
                throw new LabException("The VM's SSH host key changed since it was registered. Connection refused. Register the VM again if you rebuilt it.");
            var hint = e is SshAuthenticationException
                ? " The VM did not accept the lab key for that user. The setup script creates the user \"veyralab\": use that name, and check the script finished."
                : "";
            if (hint.Length == 0) hint = $"{LabException.Said("SSH", e.Message)} Check that the VM is on and the address is right.";
            throw new LabException($"Could not connect to the VM at {target.Host}:{target.Port}.{hint}");
        }
        return new Connection(client, seen);
    }

    private sealed class Connection(SshClient client, string fingerprint) : ISshConnection
    {
        public string Fingerprint => fingerprint;

        public async Task<SshResult> RunAsync(string command, CancellationToken cancel, string? input = null)
        {
            using var run = client.CreateCommand(command);
            using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancel);
            limit.CancelAfter(TimeSpan.FromMinutes(2));
            try
            {
                var task = run.ExecuteAsync(limit.Token);
                if (input is not null)
                {
                    await using var stdin = run.CreateInputStream();
                    await stdin.WriteAsync(Encoding.UTF8.GetBytes(input), limit.Token);
                }
                await task;
            }
            catch (OperationCanceledException) when (!cancel.IsCancellationRequested)
            {
                throw new LabException("The VM did not finish the command within two minutes.", 504);
            }
            return new SshResult(run.ExitStatus ?? -1, run.Result, run.Error);
        }

        public ITerminalSession OpenShell(int columns, int rows, Action<string> output, Action closed)
        {
            var stream = client.CreateShellStream("xterm-256color", (uint)columns, (uint)rows, 0, 0, 4096);
            return new Shell(client, stream, output, closed);
        }

        public void Dispose() => client.Dispose();
    }

    /// <summary>Owns its connection: closing the terminal closes the SSH session.</summary>
    private sealed class Shell : ITerminalSession
    {
        private readonly SshClient _client;
        private readonly ShellStream _stream;
        private readonly CancellationTokenSource _stop = new();

        public Shell(SshClient client, ShellStream stream, Action<string> output, Action closed)
        {
            (_client, _stream) = (client, stream);
            _ = Task.Run(async () =>
            {
                var buffer = new byte[4096];
                var chars = new char[8192];
                var decoder = Encoding.UTF8.GetDecoder(); // keeps split multi-byte characters intact
                try
                {
                    int read;
                    while ((read = await _stream.ReadAsync(buffer, _stop.Token)) > 0)
                    {
                        var count = decoder.GetChars(buffer, 0, read, chars, 0);
                        output(new string(chars, 0, count));
                    }
                }
                catch (Exception e) when (e is OperationCanceledException or ObjectDisposedException or SshException or IOException) { }
                if (!_stop.IsCancellationRequested) closed();
            });
        }

        public void Write(string data)
        {
            var bytes = Encoding.UTF8.GetBytes(data);
            _stream.Write(bytes, 0, bytes.Length);
            _stream.Flush();
        }

        public void Resize(int columns, int rows) => _stream.ChangeWindowSize((uint)columns, (uint)rows, 0, 0);

        public void Dispose()
        {
            if (_stop.IsCancellationRequested) return;
            _stop.Cancel();
            _stream.Dispose();
            _client.Dispose();
        }
    }
}
