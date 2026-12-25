using System.Net;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;

namespace VeyraLabs.Api.Labs.Vmware;

/// <summary>
/// Registration, identity, isolation, snapshot, preparation and restore for authorized lab VMs.
/// Every change to a VM first re-proves it is the registered machine, not just the same IP address.
/// </summary>
public sealed partial class VmwareLabs(IVmrun vmrun, ISshConnector ssh, Store store, Func<IPAddress, bool> onHostOnlyNetwork)
{
    public LabActivity Activity { get; } = new();
    public TimeSpan PollInterval { get; init; } = TimeSpan.FromSeconds(3);
    public const string Snapshot = "veyralab-baseline";
    /// <summary>A later clean baseline that includes container support. Restores prefer it when it exists.</summary>
    public const string ContainerSnapshot = "veyralab-baseline-containers";
    public const string SavePrefix = "veyralab-save-";
    public const string Marker = "/etc/veyralab/authorized-lab";

    public async Task<string[]> ListSnapshotsAsync(string vmxPath, CancellationToken cancel) =>
        (await vmrun.RunAsync(cancel, "listSnapshots", vmxPath))
        .Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).Skip(1).ToArray();

    public async Task<bool> IsRunningAsync(string vmxPath, CancellationToken cancel) =>
        (await vmrun.RunAsync(cancel, "list")).Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
        .Any(listed => SameFile(listed, vmxPath));

    // One file can be written many ways: with either slash, or with "." in it.
    private static bool SameFile(string a, string b) => string.Equals(Path.GetFullPath(a), Path.GetFullPath(b), StringComparison.OrdinalIgnoreCase);

    public async Task<LabRecord> RegisterAsync(string name, string vmxPath, string host, int port, string user, string keyPath, CancellationToken cancel, string os = OperatingSystems.Linux)
    {
        var guest = Guest(os);
        if (name.Trim().Length is 0 or > 60) throw new LabException("Give the lab a name of up to 60 characters.");
        if (!guest.ValidUser(user)) throw new LabException($"That is not a valid {OperatingSystems.Get(os).Name} user name.");
        if (port is < 1 or > 65535) throw new LabException("Port must be between 1 and 65535.");
        var inspection = RequireSafe(vmxPath, os);
        vmxPath = Path.GetFullPath(vmxPath);
        var address = RequireHostOnly(host);
        if (store.Labs().Any(l => SameFile(l.VmxPath, vmxPath)))
            throw new LabException("This VM is already registered. To register it again, Forget it first.", 409);

        using var connection = await ssh.ConnectAsync(new SshTarget(address, port, user, keyPath, null), cancel);
        var machineId = await guest.ProveIdentityAsync(connection, inspection, cancel);
        var record = new LabRecord(Guid.NewGuid().ToString("n"), name.Trim(), vmxPath, address, port, user, keyPath,
            connection.Fingerprint, machineId, inspection.BiosUuid, DateTimeOffset.UtcNow) { Os = os };
        store.SaveLab(record);
        return record;
    }

    /// <summary>Re-checks isolation and identity, then returns a connection to exactly the registered VM.</summary>
    public async Task<ISshConnection> ConnectVerifiedAsync(LabRecord lab, CancellationToken cancel)
    {
        var inspection = RequireSafe(lab.VmxPath, lab.Os);
        if (inspection.BiosUuid != lab.BiosUuid) throw new LabException("The .vmx file now describes a different virtual machine. Register it again.");
        var connection = await ssh.ConnectAsync(new SshTarget(RequireHostOnly(lab.Host), lab.Port, lab.User, lab.KeyPath, lab.Fingerprint), cancel);
        try
        {
            if (await Guest(lab.Os).ProveIdentityAsync(connection, inspection, cancel) != lab.MachineId)
                throw new LabException("The machine answering at this address is not the registered VM.");
            return connection;
        }
        catch
        {
            connection.Dispose();
            throw;
        }
    }

    public async Task CreateSnapshotAsync(LabRecord lab, bool confirmed, CancellationToken cancel)
    {
        RequireConfirmation(confirmed);
        using var task = Activity.Begin("Checking the VM.");
        if ((await ListSnapshotsAsync(lab.VmxPath, cancel)).Contains(Snapshot))
            throw new LabException($"The snapshot '{Snapshot}' already exists. It is never overwritten.");
        await SnapshotPoweredOffAsync(lab, Snapshot, keepServiceState: false, cancel);
    }

    /// <summary>
    /// Keeps an unfinished problem as a disk snapshot, replacing that problem's earlier save.
    /// Returns whether the practice service was running, which Resume needs.
    /// </summary>
    public async Task<bool> SaveProblemAsync(LabRecord lab, string name, string replaces, bool confirmed, CancellationToken cancel)
    {
        RequireConfirmation(confirmed);
        RequireSaveName(name);
        using var task = Activity.Begin("Checking the VM.");
        var running = await SnapshotPoweredOffAsync(lab, name, keepServiceState: true, cancel);
        if (replaces.Length > 0)
        {
            Activity.Step("Removing the earlier save of this problem.");
            await RemoveSaveAsync(lab, replaces, cancel);
        }
        return running;
    }

    public async Task ResumeProblemAsync(LabRecord lab, string name, bool serviceRunning, bool confirmed, CancellationToken cancel)
    {
        RequireConfirmation(confirmed);
        RequireSaveName(name);
        using var task = Activity.Begin("Loading the saved problem.");
        await RevertAsync(lab, name, cancel);
        using var connection = await ConnectVerifiedAsync(lab, cancel);
        await Guest(lab.Os).SetServiceAsync(connection, serviceRunning, cancel);
    }

    public async Task DeleteSaveAsync(LabRecord lab, string name, bool confirmed, CancellationToken cancel)
    {
        RequireConfirmation(confirmed);
        using var task = Activity.Begin("Deleting the saved copy.");
        await RemoveSaveAsync(lab, name, cancel);
    }

    /// <summary>Only saves made by this app can be deleted. The baseline and your own snapshots never are.</summary>
    private async Task RemoveSaveAsync(LabRecord lab, string name, CancellationToken cancel)
    {
        RequireSaveName(name);
        if ((await ListSnapshotsAsync(lab.VmxPath, cancel)).Contains(name))
            await vmrun.RunAsync(cancel, "deleteSnapshot", lab.VmxPath, name);
    }

    private static void RequireSaveName(string name)
    {
        if (!name.StartsWith(SavePrefix, StringComparison.Ordinal)) throw new LabException("That snapshot is not a saved problem.");
    }

    // A snapshot of a running VM also saves its memory, which is slow and can leave VMware hanging.
    private async Task<bool> SnapshotPoweredOffAsync(LabRecord lab, string name, bool keepServiceState, CancellationToken cancel)
    {
        var running = false;
        using (var connection = await ConnectVerifiedAsync(lab, cancel))
        {
            if (keepServiceState)
                running = await Guest(lab.Os).ServiceRunningAsync(connection, cancel);
            Activity.Step("Shutting the VM down.");
            try { await Guest(lab.Os).ShutDownAsync(connection, cancel); }
            catch (Exception e) when (e is not OperationCanceledException) { } // the connection often drops first
        }
        await WaitForPowerOffAsync(lab, cancel);
        try
        {
            Activity.Step("Saving the snapshot.");
            await vmrun.RunAsync(cancel, "snapshot", lab.VmxPath, name);
        }
        finally
        {
            Activity.Step("Starting the VM again.");
            await vmrun.RunAsync(cancel, "start", lab.VmxPath, "nogui");
            await WaitForGuestAsync(lab, cancel);
            if (keepServiceState)
            {
                using var connection = await ConnectVerifiedAsync(lab, cancel);
                await Guest(lab.Os).SetServiceAsync(connection, running, cancel);
            }
        }
        return running;
    }

    private async Task RevertAsync(LabRecord lab, string name, CancellationToken cancel)
    {
        if (!(await ListSnapshotsAsync(lab.VmxPath, cancel)).Contains(name))
            throw new LabException($"No '{name}' snapshot to restore. Restore the VM manually in VMware.");
        Activity.Step("Reverting the VM to its snapshot.");
        await vmrun.RunAsync(cancel, "revertToSnapshot", lab.VmxPath, name);
        // The snapshot carries its own VM settings; check them before powering on.
        RequireSafe(lab.VmxPath, lab.Os);
        Activity.Step("Starting the VM.");
        await vmrun.RunAsync(cancel, "start", lab.VmxPath, "nogui");
        await WaitForGuestAsync(lab, cancel);
    }

    private async Task WaitForPowerOffAsync(LabRecord lab, CancellationToken cancel)
    {
        for (var i = 0; i < 40; i++)
        {
            if (!await IsRunningAsync(lab.VmxPath, cancel)) return;
            await Task.Delay(PollInterval, cancel);
        }
        throw new LabException("The VM did not shut down. Shut it down in VMware, start it, and try again.");
    }

    private async Task WaitForGuestAsync(LabRecord lab, CancellationToken cancel)
    {
        Activity.Step("Waiting for the VM to finish starting.");
        for (var i = 0; ; i++)
        {
            try
            {
                using var connection = await ConnectVerifiedAsync(lab, cancel);
                return;
            }
            catch (LabException) when (i < 40)
            {
                await Task.Delay(PollInterval, cancel);
            }
        }
    }

    public async Task PrepareAsync(LabRecord lab, ExerciseDefinition exercise, bool confirmed, CancellationToken cancel, Action? changing = null)
    {
        RequireConfirmation(confirmed);
        // Build every script before touching the VM, so an invalid definition changes nothing.
        var scripts = exercise.Operations.Select(OperatingSystems.Get(exercise.Os).Catalog.ToScript).ToArray();
        var guest = Guest(lab.Os);
        using var task = Activity.Begin("Checking the VM and its snapshot.");
        if (!(await ListSnapshotsAsync(lab.VmxPath, cancel)).Contains(Snapshot))
            throw new LabException($"No '{Snapshot}' snapshot. Create a recovery snapshot before preparing an exercise.");
        using var connection = await ConnectVerifiedAsync(lab, cancel);
        changing?.Invoke(); // from here on the VM may differ from its snapshot
        Activity.Step("Setting up the exercise on the VM.");
        foreach (var script in scripts)
        {
            var result = await guest.ApplyAsync(connection, script, cancel);
            if (result.ExitCode != 0) throw new LabException($"The problem could not be set up.{LabException.Said("The VM", result.Error)} Restore the VM, then try again.");
        }
    }

    /// <summary>Reverts to the baseline snapshot using VMware only, so it works even if the guest is broken.</summary>
    public async Task RestoreAsync(LabRecord lab, bool confirmed, CancellationToken cancel)
    {
        RequireConfirmation(confirmed);
        using var task = Activity.Begin("Reverting the VM to its snapshot.");
        var newer = (await ListSnapshotsAsync(lab.VmxPath, cancel)).Contains(ContainerSnapshot);
        await RevertAsync(lab, newer ? ContainerSnapshot : Snapshot, cancel);
    }

    private static VmInspection RequireSafe(string vmxPath, string os)
    {
        var inspection = VmxInspector.Inspect(vmxPath, os);
        var failed = inspection.Findings.Where(f => !f.Passed).Select(f => $"{f.Label}: {f.Detail}").ToArray();
        return failed.Length == 0 ? inspection : throw new LabException("Unsafe VM configuration. " + string.Join(" ", failed));
    }

    private string RequireHostOnly(string host)
    {
        if (!IPAddress.TryParse(host, out var address) || !onHostOnlyNetwork(address))
            throw new LabException("The address must be an IP inside this computer's VMware host-only (VMnet1) network.");
        return address.ToString();
    }

    private static void RequireConfirmation(bool confirmed)
    {
        if (!confirmed) throw new LabException("Changing a real VM needs your explicit approval.");
    }

    /// <summary>The guest commands for a system, if the app can run it on a real VM.</summary>
    public static IGuest Guest(string os) => OperatingSystems.Get(os).Guest
        ?? throw new LabException($"{OperatingSystems.Get(os).Name} cannot run on a real VM yet.", 409);
}

/// <summary>An exercise running on a real VM. Checks go over a freshly verified connection.</summary>
public sealed class VmwareLab(VmwareLabs labs, LabRecord record) : ILab
{
    public async Task<string[]> RunChecksAsync(IReadOnlyList<string> commands, CancellationToken cancel)
    {
        // One verified connection serves the whole set, instead of proving identity again for every check.
        using var connection = await labs.ConnectVerifiedAsync(record, cancel);
        var outputs = new string[commands.Count];
        for (var i = 0; i < commands.Count; i++)
            outputs[i] = (await VmwareLabs.Guest(record.Os).CheckAsync(connection, commands[i], cancel)).Output;
        return outputs;
    }

    public async Task<ITerminalSession> OpenTerminalAsync(int columns, int rows, Action<string> output, Action closed, CancellationToken cancel)
    {
        var connection = await labs.ConnectVerifiedAsync(record, cancel);
        try { return connection.OpenShell(columns, rows, output, closed); }
        catch { connection.Dispose(); throw; }
    }
}
