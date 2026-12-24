using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using VeyraLabs.Api;
using VeyraLabs.Api.Ai;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Labs.Provisioning;
using VeyraLabs.Api.Labs.Vmware;

namespace VeyraLabs.Tests;

public sealed class ProvisioningTests : IDisposable
{
    private readonly string _root = Path.Combine(Path.GetTempPath(), "veyralabs-vms-" + Guid.NewGuid().ToString("n"));
    private readonly FakeHost _host = new();
    private readonly FakeVm _vm = new();
    private readonly FakeStudioServer _model = new();
    private readonly Store _store;
    private readonly Provisioner _provisioner;

    public ProvisioningTests()
    {
        Directory.CreateDirectory(_root);
        _store = new Store(Path.Combine(_root, "test.db"));
        var key = Path.Combine(_root, "key");
        File.WriteAllText(key + ".pub", "ssh-ed25519 AAAAfake veyralabs-lab-key\n");
        var image = new UbuntuImage(new FakeMirror(), Path.Combine(_root, "images"));
        var labs = new VmwareLabs(_vm, _vm, _store, _ => true) { PollInterval = TimeSpan.Zero };
        _provisioner = new Provisioner(labs, _vm, _host, image, new VmPlanner(new AiClient(_model), _store),
            _store, _ => true, _root, key) { PollInterval = TimeSpan.Zero, SetupPolls = 4 };
        _provisioner.Save(new AutoVmSettings(true, Path.Combine(_root, "vms")));
    }

    public void Dispose() => Directory.Delete(_root, true);

    private void Plan(int memoryMb = 2048, int diskGb = 16, params string[] packages) => _model.Reply = JsonSerializer.Serialize(new
    {
        name = "Web Proxy!", summary = "A small proxy.", memoryMb, cpus = 8, diskGb, swapMb = 0,
        packages, users = new[] { "deploy", "root", "bad name; rm -rf /" }, folders = new[] { "site", "../etc" },
    });

    [Fact]
    public async Task AHalfBuiltVmIsRememberedWhileItIsBeingBuilt()
    {
        await _provisioner.DownloadImageAsync(CancellationToken.None);
        Plan();
        _vm.HangOnFirstStart = true;
        using var stop = new CancellationTokenSource();
        var building = _provisioner.CreateAsync("a small web proxy", stop.Token);
        // A build that ends before it gets this far says why, instead of leaving the test waiting.
        if (await Task.WhenAny(_vm.Hanging.Task, building).WaitAsync(TimeSpan.FromSeconds(30)) == building) await building;
        var vmx = Directory.GetFiles(Path.Combine(_root, "vms"), "*.vmx", SearchOption.AllDirectories).Single();

        // What a next start of the app would have to go on if this one were closed now.
        var notes = Directory.GetFiles(_root, "*", SearchOption.AllDirectories)
            .Where(f => !f.StartsWith(Path.Combine(_root, "vms"), StringComparison.OrdinalIgnoreCase) && f.EndsWith(".building", StringComparison.Ordinal));
        Assert.Single(notes);

        // Another start of the app while this one is still building does not call it half built.
        Assert.Empty(_provisioner.HalfBuilt());

        stop.Cancel();
        _vm.Release.SetCanceled();
        await Assert.ThrowsAnyAsync<Exception>(() => building);
        Assert.Empty(Directory.GetFiles(_root, "*.building", SearchOption.AllDirectories));
    }

    [Fact]
    public void AHalfBuiltVmLeftByAClosedAppIsReportedAndNeverRemoved()
    {
        // The worst case: what is at that path now is a VM somebody registered and uses.
        var folder = Path.Combine(_root, "vms", "web-proxy");
        var vmx = Path.Combine(folder, "web-proxy.vmx");
        Directory.CreateDirectory(folder);
        File.WriteAllText(vmx, "");
        File.WriteAllText(Path.Combine(folder, "mine.txt"), "mine");
        _store.SaveLab(new("lab-1", "web-proxy", vmx, "192.168.69.200", 22, "me", "key", "SHA256:x", "machine", "uuid", DateTimeOffset.UtcNow));
        Directory.CreateDirectory(Path.Combine(_root, "building"));
        var note = Path.Combine(_root, "building", "web-proxy.building");
        File.WriteAllText(note, vmx);

        var item = new StorageView(_root, _store, _provisioner).Report().Items.Single(i => i.Id == vmx);

        Assert.Contains("Half built", item.Tags);
        Assert.False(item.Removable);
        Assert.True(File.Exists(vmx));
        Assert.True(File.Exists(Path.Combine(folder, "mine.txt")));
        Assert.Single(_store.Labs());

        // Once its folder is gone there is nothing left to report.
        Directory.Delete(folder, true);
        Assert.Empty(_provisioner.HalfBuilt());
        Assert.False(File.Exists(note));
    }

    [Fact]
    public void AVmWhoseDiskWasStillBeingCopiedIsReportedToo()
    {
        var folder = Path.Combine(_root, "elsewhere", "web-proxy");
        Directory.CreateDirectory(folder);
        File.WriteAllText(Path.Combine(folder, "web-proxy.vmdk"), "half a disk");
        Directory.CreateDirectory(Path.Combine(_root, "building"));
        File.WriteAllText(Path.Combine(_root, "building", "web-proxy.building"), Path.Combine(folder, "web-proxy.vmx"));
        // A note the app closed on before writing anything into it.
        File.WriteAllText(Path.Combine(_root, "building", "other.building"), "");
        MadeFiles.Add(_root, Path.Combine(_root, "an-earlier-vm.vmx"));

        var item = new StorageView(_root, _store, _provisioner).Report().Items.Single(i => i.Tags.Contains("Half built"));

        Assert.Equal(folder, item.Folder);
        Assert.True(item.Bytes > 0);
        Assert.True(File.Exists(Path.Combine(folder, "web-proxy.vmdk")));
    }

    [Fact]
    public void StorageRemovesOnlyWhatTheAppMadeAndOnlyFromItsList()
    {
        var images = Path.Combine(_root, "images");
        var other = Path.Combine(_root, "vms", "mine");
        Directory.CreateDirectory(images);
        Directory.CreateDirectory(other);
        var ubuntu = Path.Combine(images, UbuntuImage.FileName);
        var theirs = Path.Combine(other, "windows.iso");
        var vmx = Path.Combine(other, "mine.vmx");
        var secret = Path.Combine(_root, "secret.txt");
        foreach (var file in new[] { ubuntu, theirs, vmx, secret }) File.WriteAllText(file, "x");
        File.WriteAllText(Path.ChangeExtension(vmx, ".vmsd"), "snapshot.numSnapshots = \"2\"");
        var opened = new List<string>();
        var view = new StorageView(_root, _store, _provisioner, opened.Add);

        var items = view.Report().Items;
        Assert.Contains("2 snapshots", items.Single(i => i.Id == vmx).Note);
        Assert.False(items.Single(i => i.Id == theirs).Removable);
        Assert.Equal(403, Assert.Throws<LabException>(() => view.Remove(theirs, true)).Status);
        Assert.Equal(403, Assert.Throws<LabException>(() => view.Remove(vmx, true)).Status);
        Assert.Equal(404, Assert.Throws<LabException>(() => view.Remove(secret, true)).Status);
        Assert.Equal(404, Assert.Throws<LabException>(() => view.Remove(Path.Combine(images, "..", "secret.txt"), true)).Status);
        Assert.Equal(404, Assert.Throws<LabException>(() => view.Open(_root + Path.DirectorySeparatorChar + "..")).Status);
        Assert.Throws<LabException>(() => view.Remove(ubuntu, false));
        view.Open(theirs);
        Assert.Equal([other], opened);
        view.Remove(ubuntu, true);
        Assert.False(File.Exists(ubuntu));
        Assert.True(File.Exists(theirs) && File.Exists(vmx) && File.Exists(secret));
    }

    [Fact]
    public void ChangingAFolderMovesNothingAndVmwaresOwnIsNotStored()
    {
        var images = Path.Combine(_root, "images");
        Directory.CreateDirectory(images);
        File.WriteAllText(Path.Combine(images, UbuntuImage.FileName), "x");
        var image = new UbuntuImage(new FakeMirror(), images, () => Path.Combine(_root, "elsewhere"));
        Assert.Equal(Path.Combine(images, UbuntuImage.FileName), image.FilePath);

        _provisioner.Save(new AutoVmSettings(true, _host.DefaultVmFolder));
        Assert.DoesNotContain("\"folder\":\"" + Path.GetTempPath()[..2], File.ReadAllText(Path.Combine(_root, "auto-vm.json")));
        _provisioner.Save(new AutoVmSettings(true, ImageFolder: images));
        Assert.Equal(images, _provisioner.Save(new AutoVmSettings(false)).ImageFolder);
        Assert.Throws<LabException>(() => _provisioner.Save(new AutoVmSettings(true, "relative")));
    }

    private static VmRequest Greedy => new("x", "", 64000, 64, 4000, 9999, ["nginx", "nginx", "made-up-package"], [], []);
    private static readonly HostDisk RoomyDisk = new(1_000_000, 800_000);
    private static HostMemory Memory(int freePercent) => new(32768, 32768L * freePercent / 100);

    [Theory]
    [InlineData(70, 4096)]
    [InlineData(50, 3072)]
    [InlineData(28, 2048)]
    public void VmsStaySmallUnlessPlentyIsFree(int freePercent, int cap) =>
        Assert.Equal(cap, VmPolicy.Apply(Greedy, Memory(freePercent), RoomyDisk, 24, new()).MemoryMb);

    [Fact]
    public void TheLargerOfTheFixedSizeAndTheShareStaysFree()
    {
        var limits = new VmLimits();
        // 32 GB keeps 15% (4.8 GB); 16 GB keeps the 4 GB floor.
        Assert.Equal(4915, limits.MemoryKeepMb(new(32768, 0)));
        Assert.Equal(4096, limits.MemoryKeepMb(new(16384, 0)));
        Assert.Equal(1792, VmPolicy.MemoryCapMb(new(32768, 4915 + 1900), limits));
        Assert.Contains("of memory free", VmPolicy.LimitWarning(new(32768, 4915 + 1023), RoomyDisk, limits));
        Assert.Null(VmPolicy.LimitWarning(new(32768, 4915 + 1024), RoomyDisk, limits));
        // 1 TB keeps 10%; 200 GB keeps the 50 GB floor. The VM's full disk has to fit above that.
        Assert.Equal(102400, limits.DiskKeepMb(new(1_024_000, 0)));
        Assert.Equal(51200, limits.DiskKeepMb(new(204_800, 0)));
        Assert.Contains("drive", VmPolicy.LimitWarning(Memory(70), new(204_800, 51200 + 11 * 1024), limits));
        Assert.Equal(15, VmPolicy.DiskCapGb(new(204_800, 51200 + 15 * 1024), limits));
    }

    [Theory]
    [InlineData(800_000, 40)]
    [InlineData(500_000, 30)]
    [InlineData(350_000, 20)]
    public void DisksStaySmallUnlessPlentyIsFree(long freeMb, int cap) =>
        Assert.Equal(cap, VmPolicy.Apply(Greedy, Memory(70), new(1_000_000, freeMb), 8, new()).DiskGb);

    [Fact]
    public void LimitsSurviveSavingTheSwitchAndOlderSettingsGetTheDefaults()
    {
        File.WriteAllText(Path.Combine(_root, "auto-vm.json"), """{"enabled":true,"folder":""}""");
        Assert.Equal(new VmLimits(), _provisioner.Settings().Limits);
        _provisioner.Save(new(true, "", new VmLimits(MemoryKeepGb: 6)));
        _provisioner.Save(new(false, ""));
        Assert.Equal(6, _provisioner.Settings().Limits!.MemoryKeepGb);
        Assert.Throws<LabException>(() => _provisioner.Save(new(true, "", new VmLimits(MemoryKeepGb: 0))));
    }

    [Fact]
    public async Task CreatesRegistersAndSnapshotsAVm()
    {
        await _provisioner.DownloadImageAsync(CancellationToken.None);
        Plan(packages: ["nginx"]);

        var created = await _provisioner.CreateAsync("practise nginx", CancellationToken.None);

        Assert.Equal("", created.Warning);
        Assert.Equal("veyra-web-proxy", created.LabName);
        Assert.Equal(["deploy"], created.Plan.Users);
        Assert.Equal(["site"], created.Plan.Folders);
        Assert.Equal(created.LabId, Assert.Single(_store.Labs()).Id);
        Assert.Equal(16, _host.GrownTo);
        // Set up once on NAT, then host-only for good, with the setup data gone.
        Assert.Equal(["nat", "hostonly", "hostonly"], _vm.Starts);
        var vmx = File.ReadAllText(_store.Labs()[0].VmxPath);
        Assert.DoesNotContain("guestinfo", vmx);
        Assert.Contains("memsize = \"2048\"", vmx);
        Assert.Contains("virtualHW.version = \"19\"", vmx);
        Assert.Contains(VmwareLabs.Snapshot, _vm.Snapshots);
        Assert.Contains("\"nginx\"", _vm.UserData);
        Assert.DoesNotContain("rm -rf", _vm.UserData);
    }

    [Fact]
    public async Task AFailedSetupLeavesNoVmBehind()
    {
        await _provisioner.DownloadImageAsync(CancellationToken.None);
        Plan(packages: ["nginx"]);
        _vm.PackagesInstalled = false;

        var error = await Assert.ThrowsAsync<LabException>(() => _provisioner.CreateAsync("practise nginx", CancellationToken.None));

        Assert.Contains("not every package installed", error.Message);
        Assert.Empty(_store.Labs());
        Assert.Empty(Directory.GetDirectories(Path.Combine(_root, "vms")));
    }

    [Fact]
    public async Task LowMemoryRefusesBeforeTheModelIsAsked()
    {
        await _provisioner.DownloadImageAsync(CancellationToken.None);
        _host.FreeMb = 5000;

        var error = await Assert.ThrowsAsync<LabException>(() => _provisioner.CreateAsync("anything", CancellationToken.None));

        Assert.Equal(VmPolicy.LimitStatus, error.Status);
        Assert.Empty(_model.Requests);
        Assert.Empty(_vm.Starts);
    }

    [Fact]
    public async Task TheLearnerCanOverrideALimitButNotWhatCannotFit()
    {
        await _provisioner.DownloadImageAsync(CancellationToken.None);
        Plan(memoryMb: 8192);
        _host.FreeMb = 5000;
        var created = await _provisioner.CreateAsync("a server", CancellationToken.None, overrideLimits: true);
        Assert.Equal(2048, created.Plan.MemoryMb);

        _host.FreeMb = 1400;
        var error = await Assert.ThrowsAsync<LabException>(() => _provisioner.CreateAsync("a server", CancellationToken.None, overrideLimits: true));
        Assert.Equal(409, error.Status);
    }

    [Fact]
    public async Task SwitchedOffMeansNoVm()
    {
        _provisioner.Save(new AutoVmSettings(false));
        var error = await Assert.ThrowsAsync<LabException>(() => _provisioner.CreateAsync("anything", CancellationToken.None));
        Assert.Contains("switched off", error.Message);
    }

    [Fact]
    public async Task ADamagedDownloadIsRejected()
    {
        var image = new UbuntuImage(new FakeMirror { Corrupt = true }, Path.Combine(_root, "other"));
        await Assert.ThrowsAsync<LabException>(() => image.DownloadAsync(_ => { }, CancellationToken.None));
        Assert.False(image.Ready);
        Assert.Empty(Directory.GetFiles(Path.Combine(_root, "other")));
    }

    [Fact]
    public async Task ASecondDownloadDoesNotSpoilTheFirst()
    {
        var mirror = new FakeMirror { Hold = new TaskCompletionSource() };
        var image = new UbuntuImage(mirror, Path.Combine(_root, "twice"));
        var first = image.DownloadAsync(_ => { }, CancellationToken.None);
        var second = image.DownloadAsync(_ => { }, CancellationToken.None);
        mirror.Hold.SetResult();
        await Task.WhenAll(first, second);
        Assert.True(image.Ready);
    }

    [Fact]
    public void APartialDownloadLeftInAChosenFolderCanBeRemoved()
    {
        var chosen = Path.Combine(_root, "vms", "chosen"); // scanned by the storage page
        var partial = Path.Combine(chosen, UbuntuImage.FileName + ".part");
        var recorded = new List<string>();
        var image = new UbuntuImage(new FakeMirror(), Path.Combine(_root, "none"), () => chosen, path =>
        {
            recorded.Add(path);
            MadeFiles.Add(_root, path);
        });
        image.DownloadAsync(_ => { }, CancellationToken.None).GetAwaiter().GetResult();
        Assert.Contains(partial, recorded);

        File.WriteAllText(partial, "half"); // as left when the app is closed part way
        var view = new StorageView(_root, _store, _provisioner);
        Assert.True(view.Report().Items.Single(i => i.Id == partial).Removable);
        view.Remove(partial, true);
        Assert.False(File.Exists(partial));
    }

    private sealed class FakeMirror : HttpMessageHandler
    {
        public bool Corrupt;
        public TaskCompletionSource? Hold;

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancel)
        {
            if (Hold is not null) await Hold.Task;
            var image = Encoding.UTF8.GetBytes("an ova");
            var text = request.RequestUri!.AbsolutePath.EndsWith("SHA256SUMS")
                ? $"{Convert.ToHexStringLower(SHA256.HashData(image))} *{UbuntuImage.FileName}\n"
                : Corrupt ? "not the ova" : "an ova";
            return new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(text) };
        }
    }

    private sealed class FakeHost : IVmHost
    {
        public long FreeMb = 20000;
        public int GrownTo;
        public HostMemory Memory() => new(32768, FreeMb);
        public int Processors => 16;
        public HostDisk Disk(string folder) => new(1_000_000, 800_000);
        public string DefaultVmFolder => Path.GetTempPath();
        public string? MissingTool => null;

        public Task ImportAsync(string ova, string vmx, CancellationToken cancel)
        {
            File.WriteAllLines(vmx, ["displayName = \"ubuntu\"", "ide0:0.present = \"TRUE\"", "ide0:0.deviceType = \"cdrom-image\"", "ethernet0.connectionType = \"bridged\""]);
            File.WriteAllText(Path.ChangeExtension(vmx, ".vmdk"), "disk");
            return Task.CompletedTask;
        }

        public Task GrowDiskAsync(string vmdk, int gigabytes, CancellationToken cancel)
        {
            GrownTo = gigabytes;
            return Task.CompletedTask;
        }
    }

    /// <summary>VMware and the guest in one: the first start runs the setup and powers off.</summary>
    private sealed class FakeVm : IVmrun, ISshConnector, ISshConnection
    {
        private const string Mac = "00:0c:29:11:22:33";
        private readonly HashSet<string> _running = [];
        public List<string> Starts { get; } = [];
        public List<string> Snapshots { get; } = [];
        public string UserData = "";
        public bool PackagesInstalled = true;
        public bool HangOnFirstStart;
        public readonly TaskCompletionSource Hanging = new();
        public readonly TaskCompletionSource<string> Release = new();
        public bool Available => true;
        public string Fingerprint => "SHA256:fake";

        public Task<string> RunAsync(CancellationToken cancel, params string[] args)
        {
            var output = "";
            if (HangOnFirstStart && args[0] == "start")
            {
                HangOnFirstStart = false;
                Hanging.SetResult();
                return Release.Task;
            }
            switch (args[0])
            {
                case "start":
                    var lines = File.ReadAllText(args[1]);
                    var network = lines.Contains("ethernet0.connectionType = \"nat\"") ? "nat" : "hostonly";
                    Starts.Add(network);
                    if (network == "nat")
                    {
                        var encoded = lines.Split('\n').First(l => l.StartsWith("guestinfo.userdata = ")).Split('"')[1];
                        UserData = Encoding.UTF8.GetString(Convert.FromBase64String(encoded));
                        File.AppendAllLines(args[1], [$"ethernet0.generatedAddress = \"{Mac}\"", "uuid.bios = \"1\""]);
                    }
                    else _running.Add(args[1]);
                    break;
                case "list": output = $"Total running VMs: {_running.Count}\n{string.Join('\n', _running)}\n"; break;
                case "getGuestIPAddress": output = "192.168.69.200\n"; break;
                case "snapshot": Snapshots.Add(args[2]); break;
                case "listSnapshots": output = $"Total snapshots: {Snapshots.Count}\n{string.Join('\n', Snapshots)}\n"; break;
                case "stop": _running.Remove(args[1]); break;
            }
            return Task.FromResult(output);
        }

        public Task<ISshConnection> ConnectAsync(SshTarget target, CancellationToken cancel) => Task.FromResult<ISshConnection>(this);

        public Task<SshResult> RunAsync(string command, CancellationToken cancel, string? input = null)
        {
            if (command.Contains("poweroff")) _running.Clear();
            var output = command switch
            {
                "cat /sys/class/net/*/address" => Mac + "\n",
                "cat /etc/machine-id" => "new-machine\n",
                _ => "",
            };
            var code = !PackagesInstalled && command.Contains(CloudConfig.DoneMarker) ? 1 : 0;
            return Task.FromResult(new SshResult(code, output, ""));
        }

        public Veyra.Labs.ITerminalSession OpenShell(int columns, int rows, Action<string> output, Action closed) => throw new NotSupportedException();
        public void Dispose() { }
    }
}
