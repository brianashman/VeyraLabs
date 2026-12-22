using System.Collections.Concurrent;
using System.Threading.Channels;
using Microsoft.AspNetCore.SignalR;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Labs;
using VeyraLabs.Api.Labs.Vmware;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Api;

/// <summary>Owns live terminals, one per browser connection, and sends their output in order.</summary>
public sealed class TerminalRegistry(IHubContext<TerminalHub> hub)
{
    private readonly ConcurrentDictionary<string, (ITerminalSession Session, ChannelWriter<string?> Output, string? LabId)> _sessions = new();

    /// <summary>Whether a live terminal is on this VM.</summary>
    public bool InUse(string labId) => _sessions.Values.Any(s => s.LabId == labId);

    public async Task OpenAsync(string connectionId, ILab lab, int columns, int rows, CancellationToken cancel, string? labId = null)
    {
        Close(connectionId);
        var channel = Channel.CreateUnbounded<string?>(new UnboundedChannelOptions { SingleReader = true });
        var session = await lab.OpenTerminalAsync(columns, rows,
            text => channel.Writer.TryWrite(text), () => channel.Writer.TryWrite(null), cancel);
        _sessions[connectionId] = (session, channel.Writer, labId);
        _ = Task.Run(async () =>
        {
            await foreach (var text in channel.Reader.ReadAllAsync())
            {
                if (text is null)
                {
                    // An ended shell no longer keeps its VM in use.
                    if (_sessions.TryGetValue(connectionId, out var ended) && ended.Session == session)
                        _sessions.TryUpdate(connectionId, ended with { LabId = null }, ended);
                    await hub.Clients.Client(connectionId).SendAsync("closed");
                }
                else await hub.Clients.Client(connectionId).SendAsync("output", text);
            }
        });
    }

    public ITerminalSession? Get(string connectionId) => _sessions.TryGetValue(connectionId, out var s) ? s.Session : null;

    public void Close(string connectionId)
    {
        if (!_sessions.TryRemove(connectionId, out var s)) return;
        s.Session.Dispose();
        s.Output.TryComplete();
    }
}

public sealed class TerminalHub(TerminalRegistry terminals, AttemptService attempts, Store store, VmwareLabs labs) : Hub
{
    private static int Clamp(int value, int low, int high) => Math.Clamp(value, low, high);

    public async Task Open(string attemptId, int columns, int rows)
    {
        try
        {
            // "lab:<id>" is a free terminal on a VM, outside any problem.
            var free = attemptId.StartsWith("lab:", StringComparison.Ordinal);
            var target = free ? new SandboxLab(labs, VmApi.Find(store, attemptId[4..])) : attempts.Terminal(attemptId);
            var labId = free ? attemptId[4..] : store.FindAttempt(attemptId)?.LabId;
            await terminals.OpenAsync(Context.ConnectionId, target,
                Clamp(columns, 20, 500), Clamp(rows, 5, 200), Context.ConnectionAborted, labId);
        }
        catch (LabException e) { throw new HubException(e.Message); }
    }

    public void Input(string data) => terminals.Get(Context.ConnectionId)?.Write(data);

    public void Resize(int columns, int rows) => terminals.Get(Context.ConnectionId)?.Resize(Clamp(columns, 20, 500), Clamp(rows, 5, 200));

    public override Task OnDisconnectedAsync(Exception? exception)
    {
        terminals.Close(Context.ConnectionId);
        return base.OnDisconnectedAsync(exception);
    }
}
