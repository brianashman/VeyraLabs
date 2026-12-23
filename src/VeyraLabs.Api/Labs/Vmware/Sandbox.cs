using VeyraLabs.Api.Data;

namespace VeyraLabs.Api.Labs.Vmware;

/// <summary>
/// Free experimenting on a lab VM, outside any problem. Where the VM can run containers this happens in a
/// scratch container of its own, so open problems are untouched. Otherwise it is the VM itself, and only
/// while no problem holds it. Starting and shutting down are always the learner's own action.
/// </summary>
public sealed partial class VmwareLabs
{
    public static string SandboxName(string labId) => "box-play" + labId[..8];

    private bool HoldsProblem(LabRecord lab) =>
        store.Attempts().Any(a => a.LabId == lab.Id && a.Box.Length == 0 && (a.Status == "active" || a.NeedsRestore));

    private async Task RequireRunningAsync(LabRecord lab, CancellationToken cancel)
    {
        if (!await IsRunningAsync(lab.VmxPath, cancel)) throw new LabException($"{lab.Name} is off. Start it first.", 409);
    }

    public async Task StartVmAsync(LabRecord lab, bool confirmed, CancellationToken cancel)
    {
        RequireConfirmation(confirmed);
        using var task = Activity.Begin("Starting the VM.");
        if (await IsRunningAsync(lab.VmxPath, cancel)) return;
        RequireSafe(lab.VmxPath, lab.Os);
        await vmrun.RunAsync(cancel, "start", lab.VmxPath, "nogui");
        await WaitForGuestAsync(lab, cancel);
    }

    public async Task ShutDownVmAsync(LabRecord lab, bool confirmed, CancellationToken cancel)
    {
        RequireConfirmation(confirmed);
        using var task = Activity.Begin("Shutting the VM down.");
        if (!await IsRunningAsync(lab.VmxPath, cancel)) return;
        using (var connection = await ConnectVerifiedAsync(lab, cancel))
        {
            try { await connection.RunAsync("sudo -n systemctl poweroff", cancel); }
            catch (Exception e) when (e is not OperationCanceledException) { } // the connection often drops first
        }
        await WaitForPowerOffAsync(lab, cancel);
    }

    /// <summary>Whether a free terminal would be a scratch container, and why it cannot be opened now, if it cannot.</summary>
    public async Task<(bool Container, string Blocker)> SandboxAsync(LabRecord lab, CancellationToken cancel)
    {
        await RequireRunningAsync(lab, cancel);
        var container = await SupportsBoxesAsync(lab, cancel);
        var blocker = !container && HoldsProblem(lab)
            ? "A problem is set up on this VM itself, and experimenting would disturb it. Stop or finish it, and restore the VM, first."
            : "";
        return (container, blocker);
    }

    /// <summary>Throws the scratch container away. The next terminal starts from a clean one.</summary>
    public async Task ResetSandboxAsync(LabRecord lab, bool confirmed, CancellationToken cancel)
    {
        RequireConfirmation(confirmed);
        await RequireRunningAsync(lab, cancel);
        using var task = Activity.Begin("Resetting the scratch container.");
        using var connection = await ConnectVerifiedAsync(lab, cancel);
        await BoxAsync(connection, "remove", SandboxName(lab.Id), cancel);
    }

    internal async Task<ITerminalSession> OpenSandboxTerminalAsync(LabRecord lab, int columns, int rows,
        Action<string> output, Action closed, CancellationToken cancel)
    {
        var (container, blocker) = await SandboxAsync(lab, cancel);
        if (blocker.Length > 0) throw new LabException(blocker, 409);
        ILab target = container ? new BoxLab(this, lab, SandboxName(lab.Id)) : new VmwareLab(this, lab);
        return await target.OpenTerminalAsync(columns, rows, output, closed, cancel);
    }
}

/// <summary>A terminal on a lab VM that belongs to no problem, so there is nothing to check.</summary>
public sealed class SandboxLab(VmwareLabs labs, LabRecord record) : ILab
{
    public Task<string[]> RunChecksAsync(IReadOnlyList<string> commands, CancellationToken cancel) =>
        throw new LabException("There is nothing to check outside a problem.");

    public Task<ITerminalSession> OpenTerminalAsync(int columns, int rows, Action<string> output, Action closed, CancellationToken cancel) =>
        labs.OpenSandboxTerminalAsync(record, columns, rows, output, closed, cancel);
}
