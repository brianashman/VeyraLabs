using System.Net;
using VeyraLabs.Api;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Exercises;
using VeyraLabs.Api.Labs;
using VeyraLabs.Api.Labs.Vmware;

namespace VeyraLabs.Tests;

public sealed class CatalogTests
{
    [Theory]
    [InlineData("run_command", "cmd", "rm -rf /")]
    [InlineData(OperationCatalog.InstallService, "port", "8080; reboot")]
    [InlineData(OperationCatalog.InstallService, "port", "22")]
    [InlineData(OperationCatalog.HostsEntry, "name", "github.com")]
    public void Unapproved_operations_and_arguments_are_rejected(string op, string key, string value)
    {
        var args = new Dictionary<string, string> { [key] = value, ["address"] = "10.66.1.1" };
        Assert.Throws<InvalidDataException>(() => OperationCatalog.ToScript(new StepSpec { Op = op, Args = args }));
    }

    [Fact]
    public void Built_in_exercises_are_valid_and_seeds_vary_them()
    {
        var library = new ExerciseLibrary();
        Assert.True(library.All.Count >= 2);
        foreach (var definition in library.All.Where(d => !VeyraLabs.Api.Mine.MyContent.Problems().Any(m => m.Id == d.Id)))
        {
            var variants = Enumerable.Range(1, 50).Select(s => ExerciseLibrary.Instantiate(definition, s).Ticket).Distinct();
            Assert.True(variants.Count() > 1, definition.Id);
            Assert.Equal(ExerciseLibrary.Instantiate(definition, 9).Ticket, ExerciseLibrary.Instantiate(definition, 9).Ticket);
            Assert.DoesNotContain("{", ExerciseLibrary.Instantiate(definition, 9).Ticket);
        }
    }
}

public sealed class VmSafetyTests : IDisposable
{
    private const string Safe = """
        displayName = "lab"
        guestOS = "ubuntu-64"
        uuid.bios = "56 4d aa"
        ethernet0.present = "TRUE"
        ethernet0.connectionType = "hostonly"
        ethernet0.generatedAddress = "00:0C:29:AA:BB:CC"
        """;

    private readonly string _directory = Directory.CreateTempSubdirectory("veyralabs-vm-").FullName;
    private readonly FakeVmrun _vmrun = new();
    private readonly FakeSsh _ssh = new();
    private readonly VmwareLabs _labs;
    private readonly string _vmx;

    public VmSafetyTests()
    {
        _vmx = Path.Combine(_directory, "lab.vmx");
        File.WriteAllText(_vmx, Safe);
        _labs = new VmwareLabs(_vmrun, _ssh, new Store(Path.Combine(_directory, "db.sqlite")), a => a.Equals(IPAddress.Parse("192.168.50.10")))
            { PollInterval = TimeSpan.Zero };
    }

    public void Dispose() => Directory.Delete(_directory, true);

    private Task<LabRecord> Register(string host = "192.168.50.10") =>
        _labs.RegisterAsync("lab", _vmx, host, 22, "student", "key", CancellationToken.None);

    private static ExerciseDefinition Exercise() => ExerciseLibrary.Instantiate(new ExerciseLibrary().Find("inventory-offline")!, 3);

    [Fact]
    public async Task A_vm_cannot_be_registered_twice()
    {
        await Register();
        var refused = await Assert.ThrowsAsync<LabException>(() => Register());
        Assert.Equal(409, refused.Status);
    }

    [Theory]
    [InlineData("debian12-64")]
    [InlineData("fedora-64")]
    [InlineData("rhel9-64")]
    [InlineData("opensuse-64")]
    [InlineData("other6xlinux-64")]
    public async Task Any_linux_distribution_can_be_registered(string guest)
    {
        File.WriteAllText(_vmx, Safe.Replace("ubuntu-64", guest));
        await Register();
    }

    [Fact]
    public async Task A_guest_without_systemd_is_refused()
    {
        _ssh.Systemd = false;
        var refused = await Assert.ThrowsAsync<LabException>(() => Register());
        Assert.Contains("systemd", refused.Message);
    }

    [Theory]
    [InlineData("ethernet0.connectionType = \"nat\"")]
    [InlineData("ethernet0.connectionType = \"bridged\"")]
    [InlineData("ethernet1.present = \"TRUE\"")]
    [InlineData("guestOS = \"windows11-64\"")]
    [InlineData("sharedFolder0.present = \"TRUE\"")]
    public async Task Unsafe_configurations_are_refused(string line)
    {
        File.WriteAllText(_vmx, Safe + "\n" + line);
        await Assert.ThrowsAsync<LabException>(() => Register());
        Assert.Equal(0, _ssh.Connections);
    }

    [Fact]
    public async Task An_address_alone_is_never_enough()
    {
        await Assert.ThrowsAsync<LabException>(() => Register("8.8.8.8"));
        _ssh.Mac = "00:0c:29:11:22:33";
        var wrongMachine = await Assert.ThrowsAsync<LabException>(() => Register());
        Assert.Contains("network adapter", wrongMachine.Message);
    }

    [Fact]
    public async Task Changes_need_approval_and_a_snapshot()
    {
        var lab = await Register();
        _ssh.Commands.Clear();
        await Assert.ThrowsAsync<LabException>(() => _labs.PrepareAsync(lab, Exercise(), false, CancellationToken.None));
        await Assert.ThrowsAsync<LabException>(() => _labs.PrepareAsync(lab, Exercise(), true, CancellationToken.None));
        await Assert.ThrowsAsync<LabException>(() => _labs.RestoreAsync(lab, false, CancellationToken.None));
        Assert.Empty(_ssh.Commands);
        Assert.DoesNotContain(_vmrun.Calls, c => c is not "listSnapshots");

        await _labs.CreateSnapshotAsync(lab, true, CancellationToken.None);
        await _labs.PrepareAsync(lab, Exercise(), true, CancellationToken.None);
        Assert.Equal(3, _ssh.Commands.Count(c => c == "sudo -n bash -s"));
        await _labs.RestoreAsync(lab, true, CancellationToken.None);
        // The snapshot is taken with the VM shut down, then the VM is started again.
        Assert.Equal(["list", "snapshot", "start", "revertToSnapshot", "start"], _vmrun.Calls.Where(c => c != "listSnapshots"));
        Assert.Contains("sudo -n systemctl poweroff", _ssh.Commands);
    }

    [Fact]
    public async Task A_container_problem_is_set_up_inside_its_container_on_the_verified_vm()
    {
        var lab = await Register();
        _ssh.Commands.Clear();
        await _labs.DeployBoxAsync(lab, "box-abc123", Exercise(), CancellationToken.None);
        Assert.Contains("sudo -n bash -s -- up box-abc123", _ssh.Commands);
        Assert.Single(_ssh.Commands, c => c == VmwareLabs.InBox("box-abc123")); // every step goes in one trip
        Assert.DoesNotContain("sudo -n bash -s", _ssh.Commands); // nothing is run on the VM itself

        _ssh.MachineId = "other";
        _ssh.Commands.Clear();
        await Assert.ThrowsAsync<LabException>(() => _labs.DeployBoxAsync(lab, "box-abc123", Exercise(), CancellationToken.None));
        Assert.DoesNotContain(_ssh.Commands, c => c.Contains("box-abc123"));
    }

    [Fact]
    public async Task Only_one_vm_task_runs_at_a_time()
    {
        var lab = await Register();
        using var running = _labs.Activity.Begin("Saving the snapshot.");
        var refused = await Assert.ThrowsAsync<LabException>(() => _labs.PrepareAsync(lab, Exercise(), true, CancellationToken.None));
        Assert.Equal(409, refused.Status);
        Assert.Contains("Saving the snapshot", refused.Message);
    }

    [Fact]
    public async Task A_problem_is_saved_with_the_vm_off_and_only_saves_can_be_deleted()
    {
        var lab = await Register();
        await _labs.SaveProblemAsync(lab, "veyralab-save-one", "", true, CancellationToken.None);
        Assert.Equal(["list", "snapshot", "start"], _vmrun.Calls.Where(c => c != "listSnapshots"));
        Assert.Contains("sudo -n systemctl stop veyra-inventory", _ssh.Commands);
        await Assert.ThrowsAsync<LabException>(() => _labs.DeleteSaveAsync(lab, VmwareLabs.Snapshot, true, CancellationToken.None));
        await Assert.ThrowsAsync<LabException>(() => _labs.DeleteSaveAsync(lab, "my-own-snapshot", true, CancellationToken.None));
        Assert.DoesNotContain("deleteSnapshot", _vmrun.Calls);
    }

    [Fact]
    public async Task A_different_machine_at_the_same_address_is_refused_later()
    {
        var lab = await Register();
        _ssh.MachineId = "other";
        await Assert.ThrowsAsync<LabException>(() => _labs.ConnectVerifiedAsync(lab, CancellationToken.None));
    }

    [Fact]
    public async Task A_hint_taken_while_the_work_is_checked_still_counts()
    {
        var lab = await Register();
        var store = new Store(Path.Combine(_directory, "db.sqlite"));
        var attempts = new Api.Services.AttemptService(store, new ExerciseLibrary(), _labs);
        store.SaveAttempt(new AttemptRecord
        {
            Id = "one", ExerciseId = "inventory-offline", ExerciseVersion = 1, Seed = 3, LabId = lab.Id,
            Status = "active", StartedAt = DateTimeOffset.UtcNow,
        });
        attempts.SetHypothesis("one", "The service is probably stopped.");
        _ssh.OnRun = () =>
        {
            _ssh.OnRun = null;
            attempts.RequestHint("one");
        };

        await attempts.SubmitAsync("one", "I started the service again and checked it.");

        Assert.Equal(1, store.FindAttempt("one")!.Hints);
    }

    private sealed class FakeVmrun : IVmrun
    {
        public List<string> Calls { get; } = [];
        private bool _snapshot;
        public bool Available => true;

        public Task<string> RunAsync(CancellationToken cancel, params string[] args)
        {
            Calls.Add(args[0]);
            if (args[0] == "snapshot") _snapshot = true;
            return Task.FromResult(_snapshot ? $"Total snapshots: 1\n{VmwareLabs.Snapshot}\n" : "Total snapshots: 0\n");
        }
    }

    private sealed class FakeSsh : ISshConnector, ISshConnection
    {
        public string Mac = "00:0c:29:aa:bb:cc";
        public string MachineId = "machine-1";
        public int Connections;
        public bool Systemd = true;
        public List<string> Commands { get; } = [];
        public Action? OnRun;
        public string Fingerprint => "SHA256:fake";

        public Task<ISshConnection> ConnectAsync(SshTarget target, CancellationToken cancel)
        {
            Connections++;
            return Task.FromResult<ISshConnection>(this);
        }

        public Task<SshResult> RunAsync(string command, CancellationToken cancel, string? input = null)
        {
            Commands.Add(command);
            OnRun?.Invoke();
            var output = command switch
            {
                "cat /sys/class/net/*/address" => $"{Mac}\n00:00:00:00:00:00\n",
                "cat /etc/machine-id" => MachineId + "\n",
                _ => "",
            };
            var code = !Systemd && command == "test -d /run/systemd/system" ? 1 : 0;
            return Task.FromResult(new SshResult(code, output, ""));
        }

        public ITerminalSession OpenShell(int columns, int rows, Action<string> output, Action closed) => throw new NotSupportedException();
        public void Dispose() { }
    }
}
