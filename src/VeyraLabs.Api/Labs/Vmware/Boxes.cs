using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;

namespace VeyraLabs.Api.Labs.Vmware;

/// <summary>
/// One container per problem inside a lab VM. A box has its own files, services and network, so several
/// problems can be open at once and none of them changes the VM itself. See deploy/lab-box.sh.
/// </summary>
public sealed partial class VmwareLabs
{
    private static readonly string BoxScript = ReadBoxScript();

    public static string BoxName(string attemptId) => "box-" + attemptId[..12];

    /// <summary>Whether this VM can run boxes, which needs the systemd-container package inside it.</summary>
    public async Task<bool> SupportsBoxesAsync(LabRecord lab, CancellationToken cancel)
    {
        using var connection = await ConnectVerifiedAsync(lab, cancel);
        return (await connection.RunAsync("command -v systemd-nspawn && command -v rsync", cancel)).ExitCode == 0;
    }

    /// <summary>Creates a fresh box and sets the exercise up in it.</summary>
    public async Task DeployBoxAsync(LabRecord lab, string box, ExerciseDefinition exercise, CancellationToken cancel)
    {
        var scripts = exercise.Operations.Select(OperationCatalog.ToScript).ToArray();
        await StartIfOffAsync(lab, cancel);
        using var task = Activity.Begin("Checking the VM.");
        using var connection = await ConnectVerifiedAsync(lab, cancel);
        Activity.Step("Creating a container for this problem.");
        await BoxAsync(connection, "remove", box, cancel);
        await BoxAsync(connection, "up", box, cancel);
        Activity.Step("Setting up the exercise in its container.");
        // One trip into the container for all of them: each trip costs about a quarter of a second.
        // Not "( ... ) || exit": bash ignores "set -e" inside anything followed by ||, and a failed step would pass unseen.
        var all = string.Concat(scripts.Select(s => $"(\n{s}\n) </dev/null\nstatus=$?; [ $status = 0 ] || exit $status\n"));
        var result = await connection.RunAsync(InBox(box), cancel, all);
        if (result.ExitCode != 0) throw new LabException($"Preparation failed: {result.Error.Trim()}");
    }

    public async Task RemoveBoxAsync(LabRecord lab, string box, CancellationToken cancel)
    {
        await StartIfOffAsync(lab, cancel);
        using var task = Activity.Begin("Removing the problem's container.");
        using var connection = await ConnectVerifiedAsync(lab, cancel);
        await BoxAsync(connection, "remove", box, cancel);
    }

    /// <summary>Connects to the VM with the box running, starting it again if the VM or the box was restarted.</summary>
    internal async Task<ISshConnection> ConnectBoxAsync(LabRecord lab, string box, CancellationToken cancel)
    {
        await StartIfOffAsync(lab, cancel);
        var connection = await ConnectVerifiedAsync(lab, cancel);
        try
        {
            await BoxAsync(connection, "up", box, cancel);
            return connection;
        }
        catch
        {
            connection.Dispose();
            throw;
        }
    }

    public static string InBox(string box) => $"sudo -n systemd-run --quiet --collect --machine={box} --pipe --wait /bin/bash -s";

    private static async Task BoxAsync(ISshConnection connection, string verb, string box, CancellationToken cancel)
    {
        var result = await connection.RunAsync($"sudo -n bash -s -- {verb} {box}", cancel, BoxScript);
        if (result.ExitCode != 0) throw new LabException($"The problem's container could not be changed: {result.Error.Trim()}");
    }

    /// <summary>Containers need the VM on, so it is started when someone works on one while it is off.</summary>
    public async Task StartIfOffAsync(LabRecord lab, CancellationToken cancel)
    {
        if (await IsRunningAsync(lab.VmxPath, cancel)) return;
        RequireSafe(lab.VmxPath);
        using var task = Activity.Begin("Starting the VM.");
        await vmrun.RunAsync(cancel, "start", lab.VmxPath, "nogui");
        await WaitForGuestAsync(lab, cancel);
    }

    private static string ReadBoxScript()
    {
        using var reader = new StreamReader(typeof(VmwareLabs).Assembly.GetManifestResourceStream("lab-box.sh")!);
        return reader.ReadToEnd().ReplaceLineEndings("\n");
    }
}

/// <summary>An exercise running in its own container on a real VM.</summary>
public sealed class BoxLab(VmwareLabs labs, LabRecord record, string box) : ILab
{
    public async Task<string[]> RunChecksAsync(IReadOnlyList<string> commands, CancellationToken cancel)
    {
        using var connection = await labs.ConnectBoxAsync(record, box, cancel);
        return await BatchedChecks.RunAsync(connection, VmwareLabs.InBox(box), commands, cancel);
    }

    public async Task<ITerminalSession> OpenTerminalAsync(int columns, int rows, Action<string> output, Action closed, CancellationToken cancel)
    {
        var connection = await labs.ConnectBoxAsync(record, box, cancel);
        try
        {
            var shell = connection.OpenShell(columns, rows, output, closed);
            // Hands the VM's shell over to a login inside the box; leaving the box ends the session.
            shell.Write($"clear; exec sudo -n machinectl --quiet shell veyralab@{box}\n");
            return shell;
        }
        catch { connection.Dispose(); throw; }
    }
}
