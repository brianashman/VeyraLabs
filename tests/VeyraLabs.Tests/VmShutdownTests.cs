using VeyraLabs.Api;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Labs.Vmware;

namespace VeyraLabs.Tests;

public sealed class VmShutdownTests : IDisposable
{
    private const string Mac = "00:0c:29:aa:bb:cc";
    private readonly string _directory = Directory.CreateTempSubdirectory("veyralabs-shutdown").FullName;

    public void Dispose()
    {
        Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
        Directory.Delete(_directory, recursive: true);
    }

    [Fact]
    public async Task A_Windows_vm_is_shut_down_with_a_Windows_command()
    {
        var vmx = Path.Combine(_directory, "w.vmx");
        File.WriteAllLines(vmx, ["guestOS = \"windows2022srvNext-64\"", "ethernet0.present = \"TRUE\"",
            "ethernet0.connectionType = \"hostonly\"", $"ethernet0.generatedAddress = \"{Mac}\""]);
        var vm = new WindowsVm(vmx);
        var labs = new VmwareLabs(vm, vm, new Store(Path.Combine(_directory, "s.sqlite")), _ => true) { PollInterval = TimeSpan.Zero };
        var lab = new LabRecord("0123456789abcdef", "Windows VM", vmx, "192.168.69.2", 22, "veyralab", "k", "f", "machine-1", "", DateTimeOffset.UtcNow) { Os = "windows" };

        await labs.ShutDownVmAsync(lab, confirmed: true, default);

        Assert.False(vm.Running);
        Assert.DoesNotContain(vm.Commands, c => c.StartsWith("sudo", StringComparison.Ordinal));
    }

    private sealed class WindowsVm(string vmx) : IVmrun, ISshConnector, ISshConnection
    {
        public bool Running { get; private set; } = true;
        public List<string> Commands { get; } = [];
        public bool Available => true;
        public string Fingerprint => "f";

        Task<string> IVmrun.RunAsync(CancellationToken cancel, params string[] args) =>
            Task.FromResult(Running ? $"Total running VMs: 1\n{vmx}\n" : "Total running VMs: 0\n");

        public Task<ISshConnection> ConnectAsync(SshTarget target, CancellationToken cancel) => Task.FromResult<ISshConnection>(this);

        public Task<SshResult> RunAsync(string command, CancellationToken cancel, string? input = null)
        {
            Commands.Add(command);
            var script = command.StartsWith("powershell ", StringComparison.Ordinal)
                ? System.Text.Encoding.Unicode.GetString(Convert.FromBase64String(command.Split(' ')[^1]))
                : "";
            if (script.Contains("Stop-Computer")) Running = false;
            return Task.FromResult(new SshResult(0, $"3\n1\n1\nmachine-1\n{Mac}\n", ""));
        }

        public ITerminalSession OpenShell(int columns, int rows, Action<string> output, Action closed) => throw new NotSupportedException();
        public void Dispose() { }
    }
}
