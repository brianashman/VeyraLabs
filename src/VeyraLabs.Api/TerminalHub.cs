using System.Collections.Concurrent;
using System.Text;
using System.Text.RegularExpressions;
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
    private readonly ConcurrentDictionary<string, (ITerminalSession Session, ChannelWriter<string?> Output, string? LabId, string AttemptId, Screen Screen)> _sessions = new();

    /// <summary>What a session is showing, watched so that a command typed for the learner can be read back.</summary>
    private sealed class Screen
    {
        public volatile bool Editing;
        public StringBuilder? Capture;
    }

    /// <summary>Whether a live terminal is on this VM.</summary>
    public bool InUse(string labId) => _sessions.Values.Any(s => s.LabId == labId);

    public async Task OpenAsync(string connectionId, ILab lab, int columns, int rows, CancellationToken cancel, string? labId = null,
        string attemptId = "")
    {
        Close(connectionId);
        var channel = Channel.CreateUnbounded<string?>(new UnboundedChannelOptions { SingleReader = true });
        var screen = new Screen();
        var session = await lab.OpenTerminalAsync(columns, rows, text =>
        {
            // The editor takes the whole screen with these, and gives it back.
            if (text.Contains("\x1b[?1049h", StringComparison.Ordinal)) screen.Editing = true;
            if (text.Contains("\x1b[?1049l", StringComparison.Ordinal)) screen.Editing = false;
            screen.Capture?.Append(text);
            channel.Writer.TryWrite(text);
        }, () => channel.Writer.TryWrite(null), cancel);
        _sessions[connectionId] = (session, channel.Writer, labId, attemptId, screen);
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
        // The page can leave while a VM's shell is still opening, and then nothing else would ever close it.
        if (cancel.IsCancellationRequested) Close(connectionId);
    }

    /// <summary>
    /// Types a command into the learner's open simulated terminal, replacing whatever was half typed, and returns what it
    /// printed. The simulated shell answers before Write returns, which a real one would not.
    /// </summary>
    public string Type(string attemptId, string command)
    {
        var found = _sessions.Values.LastOrDefault(s => s.AttemptId == attemptId);
        if (found.Session is not Veyra.Labs.Simulated.SimTerminal terminal)
            throw new LabException("The terminal is not connected. Wait for it, or reconnect it, then run the step.", 409);
        if (found.Screen.Editing) throw new LabException("An editor is open in the terminal. Close it (Ctrl+X), then run the step.", 409);
        terminal.Write("\x05\x15" + command);
        var printed = new StringBuilder();
        found.Screen.Capture = printed;
        try { terminal.Write("\r"); }
        finally { found.Screen.Capture = null; }
        var text = printed.ToString();
        // What follows the output is the next prompt.
        if (text.LastIndexOf("\x1b[1;32m", StringComparison.Ordinal) is var prompt and >= 0) text = text[..prompt];
        return Regex.Replace(text, "\x1b\\[[0-9;?]*[A-Za-z]", "").Replace("\r", "").Trim('\n');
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

    /// <summary>Sets what a simulated server calls itself, before its terminal opens. A real one keeps its own name.</summary>
    public void Rename(string attemptId, string name)
    {
        if (attemptId.StartsWith("lab:", StringComparison.Ordinal) || !Regex.IsMatch(name, @"\A[a-z][a-z0-9-]{0,30}\z")) return;
        try
        {
            if (attempts.Terminal(attemptId) is Veyra.Labs.Simulated.SimulatedLab lab) lab.Machine.Rename(name);
        }
        catch (LabException e) { throw new HubException(e.Message); }
    }

    public async Task Open(string attemptId, int columns, int rows)
    {
        try
        {
            // "lab:<id>" is a free terminal on a VM, outside any problem.
            var free = attemptId.StartsWith("lab:", StringComparison.Ordinal);
            var target = free ? new SandboxLab(labs, VmApi.Find(store, attemptId[4..])) : attempts.Terminal(attemptId);
            var labId = free ? attemptId[4..] : store.FindAttempt(attemptId)?.LabId;
            await terminals.OpenAsync(Context.ConnectionId, target,
                Clamp(columns, 20, 500), Clamp(rows, 5, 200), Context.ConnectionAborted, labId, free ? "" : attemptId);
            // Read once for each terminal, not on every key.
            if (terminals.Get(Context.ConnectionId) is Veyra.Labs.Simulated.SimTerminal simulated)
            {
                var suggest = store.TerminalSuggestions();
                simulated.Suggest = () => suggest;
            }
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
