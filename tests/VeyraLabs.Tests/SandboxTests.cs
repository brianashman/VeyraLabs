using VeyraLabs.Api;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Labs.Vmware;

namespace VeyraLabs.Tests;

/// <summary>Only the refusals are tested here: nothing may touch a VM without the learner's say.</summary>
public sealed class SandboxTests : IDisposable
{
    private sealed class NothingRunning : IVmrun
    {
        public List<string> Commands { get; } = [];
        public bool Available => true;
        public Task<string> RunAsync(CancellationToken cancel, params string[] args)
        {
            Commands.Add(args[0]);
            return Task.FromResult("Total running VMs: 0");
        }
    }

    private readonly string _directory = Directory.CreateTempSubdirectory("veyralabs-sandbox").FullName;

    public void Dispose()
    {
        Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
        Directory.Delete(_directory, recursive: true);
    }

    [Fact]
    public async Task A_free_terminal_never_starts_or_changes_a_vm_by_itself()
    {
        var vmrun = new NothingRunning();
        var labs = new VmwareLabs(vmrun, null!, new Store(Path.Combine(_directory, "s.sqlite")), _ => true);
        var lab = new LabRecord("0123456789abcdef", "Test VM", @"C:\none.vmx", "192.168.69.2", 22, "veyralab", "k", "f", "m", "u", DateTimeOffset.UtcNow);

        await Assert.ThrowsAsync<LabException>(() => labs.StartVmAsync(lab, confirmed: false, default));
        await Assert.ThrowsAsync<LabException>(() => labs.ShutDownVmAsync(lab, confirmed: false, default));
        await Assert.ThrowsAsync<LabException>(() => new SandboxLab(labs, lab).OpenTerminalAsync(80, 24, _ => { }, () => { }, default));
        await Assert.ThrowsAsync<LabException>(() => labs.ResetSandboxAsync(lab, confirmed: true, default));

        Assert.All(vmrun.Commands, c => Assert.Equal("list", c));
        Assert.Matches("^box-[a-z0-9]{4,32}$", VmwareLabs.SandboxName(lab.Id)); // the form lab-box.sh accepts
    }
}

public sealed class VmPathTests
{
    private sealed class Lists(string path) : VeyraLabs.Api.Labs.Vmware.IVmrun
    {
        public bool Available => true;
        public Task<string> RunAsync(CancellationToken cancel, params string[] args) => Task.FromResult($"Total running VMs: 1\n{path}\n");
    }

    [Fact]
    public async Task A_running_vm_is_recognised_however_its_path_was_typed()
    {
        var folder = Path.Combine(Path.GetTempPath(), "Lab VMs");
        var listed = Path.Combine(folder, "lab.vmx");
        var labs = new VeyraLabs.Api.Labs.Vmware.VmwareLabs(new Lists(listed), null!, null!, _ => true);

        Assert.True(await labs.IsRunningAsync(folder.Replace('\\', '/') + "/lab.vmx", default));
        Assert.True(await labs.IsRunningAsync(Path.Combine(folder, ".", "LAB.vmx"), default));
        Assert.False(await labs.IsRunningAsync(Path.Combine(folder, "other.vmx"), default));
    }
}
