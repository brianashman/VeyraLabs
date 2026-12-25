using System.Text;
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
        return await Guest(lab.Os).SupportsBoxesAsync(connection, cancel);
    }

    /// <summary>Creates a fresh box and sets the exercise up in it.</summary>
    public async Task DeployBoxAsync(LabRecord lab, string box, ExerciseDefinition exercise, CancellationToken cancel)
    {
        var scripts = exercise.Operations.Select(OperatingSystems.Get(exercise.Os).Catalog.ToScript).ToArray();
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
        if (result.ExitCode != 0) throw new LabException($"The problem could not be set up in the VM.{LabException.Said("The VM", result.Error)} Try again.");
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
        if (result.ExitCode != 0) throw new LabException($"The problem's container could not be changed.{LabException.Said("The VM", result.Error)} Try again.");
    }

    /// <summary>Containers need the VM on, so it is started when someone works on one while it is off.</summary>
    public async Task StartIfOffAsync(LabRecord lab, CancellationToken cancel)
    {
        if (await IsRunningAsync(lab.VmxPath, cancel)) return;
        RequireSafe(lab.VmxPath, lab.Os);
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

/// <summary>
/// Keeps what is typed until the shell that should get it is there. Handing a VM's shell over to a container throws
/// away anything already waiting, so keys pressed in that moment would be lost.
/// </summary>
public sealed class HeldInput(Action<string> output) : ITerminalSession
{
    public const string Ready = "\u001b]777;veyra-ready\u0007";
    private readonly Lock _gate = new();
    private readonly StringBuilder _waiting = new();
    private ITerminalSession? _shell;
    private string _tail = "";
    private bool _ready, _done;

    public void Attach(ITerminalSession shell, TimeSpan? patience = null)
    {
        lock (_gate) _shell = shell;
        Release(onlyIfReady: true);
        // A box that never answers must not swallow what the learner types for good.
        _ = Task.Delay(patience ?? TimeSpan.FromSeconds(10)).ContinueWith(_ => Release(onlyIfReady: false), TaskScheduler.Default);
    }

    public void Output(string text)
    {
        output(text);
        lock (_gate)
        {
            if (_ready) return;
            var seen = _tail + text; // the sequence may arrive in two pieces
            _ready = seen.Contains(Ready, StringComparison.Ordinal);
            _tail = seen.Length > Ready.Length ? seen[^Ready.Length..] : seen;
        }
        Release(onlyIfReady: true);
    }

    private void Release(bool onlyIfReady)
    {
        lock (_gate)
        {
            if (_done || _shell is null || (onlyIfReady && !_ready)) return;
            _ready = true;
            if (_waiting.Length > 0) _shell.Write(_waiting.ToString());
            _waiting.Clear();
        }
    }

    public void Write(string data)
    {
        lock (_gate)
        {
            if (_ready && _shell is not null) _shell.Write(data);
            else if (_waiting.Length < 65536) _waiting.Append(data);
        }
    }

    public void Resize(int columns, int rows)
    {
        lock (_gate) _shell?.Resize(columns, rows);
    }

    public void Dispose()
    {
        lock (_gate)
        {
            _done = true;
            _shell?.Dispose();
        }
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
            var held = new HeldInput(output);
            var shell = connection.OpenShell(columns, rows, held.Output, closed);
            // Hands the VM's shell over to a login inside the box; leaving the box ends the session. The box says when it
            // is there, in a sequence a terminal does not show: the typed line holds only its backslashes.
            shell.Write($"clear; exec sudo -n machinectl --quiet shell veyralab@{box} /bin/bash -c 'printf \"\\033]777;veyra-ready\\007\"; exec bash -l'\n");
            held.Attach(shell);
            return held;
        }
        catch { connection.Dispose(); throw; }
    }
}
