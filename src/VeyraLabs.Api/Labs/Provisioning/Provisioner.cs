using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using VeyraLabs.Api.Data;
using VeyraLabs.Api.Labs.Vmware;

namespace VeyraLabs.Api.Labs.Provisioning;

/// <summary>In a change, a value left null stays as it was. An empty folder means the default one.</summary>
public sealed record AutoVmSettings(bool Enabled = false, string? Folder = null, VmLimits? Limits = null, string? ImageFolder = null);

public sealed record CreatedVm(VmPlan Plan, string LabId, string LabName, string Warning);

/// <summary>
/// Builds a lab VM from a plan: import Ubuntu's image, let cloud-init set it up once on NAT, then move it to
/// host-only, prove it is the lab, register it and take its baseline. It only ever touches the VM it just made.
/// </summary>
public sealed class Provisioner(VmwareLabs labs, IVmrun vmrun, IVmHost host, UbuntuImage image, VmPlanner planner,
    Store store, Func<System.Net.IPAddress, bool> onHostOnlyNetwork, string dataDirectory, string keyPath)
{
    public TimeSpan PollInterval { get; init; } = TimeSpan.FromSeconds(5);
    public int SetupPolls { get; init; } = 240; // 20 minutes: packages come over the network
    public UbuntuImage Image => image;
    public IVmHost Host => host;
    private string SettingsPath => Path.Combine(dataDirectory, "auto-vm.json");

    private AutoVmSettings Saved()
    {
        AutoVmSettings? saved = null;
        try
        {
            if (File.Exists(SettingsPath))
                saved = JsonSerializer.Deserialize(File.ReadAllText(SettingsPath), ProvisionJson.Default.AutoVmSettings);
        }
        catch (Exception e) when (e is JsonException or IOException) { }
        return saved ?? new();
    }

    /// <summary>The settings in effect. Without a choice of the learner's, VMs go where VMware puts its own.</summary>
    public AutoVmSettings Settings()
    {
        var saved = Saved();
        return saved with
        {
            Folder = saved.Folder is { Length: > 0 } folder ? folder : host.DefaultVmFolder,
            Limits = saved.Limits ?? new(),
            ImageFolder = saved.ImageFolder ?? "",
        };
    }

    // Only changes where new things go: registered VMs keep their full paths, and nothing is moved.
    public AutoVmSettings Save(AutoVmSettings next)
    {
        var saved = Saved();
        var folder = Full(next.Folder) ?? saved.Folder ?? "";
        // VMware's own folder is not stored, so a later change in VMware is followed.
        if (folder.Equals(host.DefaultVmFolder, StringComparison.OrdinalIgnoreCase)) folder = "";
        next = next with { Folder = folder, ImageFolder = Full(next.ImageFolder) ?? saved.ImageFolder ?? "", Limits = (next.Limits ?? saved.Limits ?? new()).Validated() };
        Directory.CreateDirectory(dataDirectory);
        // Written beside and then moved over, so a crash cannot leave half a file, which would read as the defaults.
        File.WriteAllText(SettingsPath + ".new", JsonSerializer.Serialize(next, ProvisionJson.Default.AutoVmSettings));
        File.Move(SettingsPath + ".new", SettingsPath, overwrite: true);
        return Settings();

        static string? Full(string? path)
        {
            path = path?.Trim().Trim('"');
            if (path is { Length: > 0 } && (!Path.IsPathFullyQualified(path) || File.Exists(path))) throw new LabException("Give the full path of a folder.");
            return path;
        }
    }

    /// <summary>Everything except the AI model and the overridable limits that stops a VM being created, or an empty string.</summary>
    public string Blocker()
    {
        if (!Settings().Enabled) return "Automatic VM creation is switched off.";
        if (!vmrun.Available) return "VMware Workstation's vmrun.exe was not found.";
        if (host.MissingTool is { } tool) return $"VMware's {tool} was not found. It comes with VMware Workstation.";
        if (!File.Exists(keyPath + ".pub")) return "Create the lab SSH key first (step 1 above).";
        if (!image.Ready) return "Download the Ubuntu image first.";
        if (Settings().Folder!.Length == 0) return "VMware has no default VM folder set. Choose one under Settings, Advanced.";
        return VmPolicy.CannotFit(host.Memory(), host.Disk(Settings().Folder!)) ?? "";
    }

    /// <summary>The limits a VM would break right now, which the learner may override. Empty when none.</summary>
    public string LimitWarning()
    {
        var settings = Settings();
        return VmPolicy.LimitWarning(host.Memory(), host.Disk(settings.Folder!), settings.Limits!) ?? "";
    }

    public async Task DownloadImageAsync(CancellationToken cancel)
    {
        using var task = labs.Activity.Begin("Downloading Ubuntu's server image.");
        await image.DownloadAsync(percent => labs.Activity.Step($"Downloading Ubuntu's server image: {percent}%."), cancel);
    }

    public async Task<CreatedVm> CreateAsync(string description, CancellationToken cancel, bool overrideLimits = false)
    {
        description = (description ?? "").Trim();
        if (description.Length is 0 or > 1000) throw new LabException("Describe what the VM is for in up to 1000 characters.");
        if (Blocker() is { Length: > 0 } blocker) throw new LabException(blocker, 409);
        if (!overrideLimits && LimitWarning() is { Length: > 0 } broken) throw new LabException(broken, VmPolicy.LimitStatus);

        VmPlan plan;
        LabRecord lab;
        FileStream note;
        using (labs.Activity.Begin("Asking the AI model what this VM needs."))
        {
            var settings = Settings();
            var (folder, limits) = (settings.Folder!, settings.Limits!);
            var request = await planner.PlanAsync(description, host.Memory(), host.Disk(folder), host.Processors, limits, cancel);
            // Loading the model takes memory too, so what is free is measured again after it has answered.
            plan = VmPolicy.Apply(request, host.Memory(), host.Disk(folder), host.Processors, limits, overrideLimits);
            (plan, lab, note) = await BuildAsync(plan, cancel);
        }

        MadeFiles.Add(dataDirectory, lab.VmxPath);
        Forget(note);
        var warning = "";
        try { await labs.CreateSnapshotAsync(lab, confirmed: true, cancel); }
        catch (LabException e) { warning = $"The VM is ready but its baseline snapshot failed. Create it from the list of labs. {e.Message}"; }
        return new(plan, lab.Id, lab.Name, warning);
    }

    private async Task<(VmPlan, LabRecord, FileStream)> BuildAsync(VmPlan plan, CancellationToken cancel)
    {
        var root = Settings().Folder!;
        var name = plan.Name;
        for (var i = 2; Directory.Exists(Path.Combine(root, name)) || store.Labs().Any(l => l.Name == name); i++) name = $"{plan.Name}-{i}";
        plan = plan with { Name = name };
        var folder = Path.Combine(root, name);
        var vmx = Path.Combine(folder, name + ".vmx");
        var note = Note(name, vmx);
        Directory.CreateDirectory(folder);
        LabRecord? lab = null;
        try
        {
            labs.Activity.Step($"Creating {name}: {plan.Cpus} CPU, {plan.MemoryMb} MB memory, {plan.DiskGb} GB disk.");
            await host.ImportAsync(image.FilePath, vmx, cancel);
            var disk = Directory.GetFiles(folder, "*.vmdk").Order().FirstOrDefault() ?? throw new LabException("The imported VM has no disk.");
            await host.GrowDiskAsync(disk, plan.DiskGb, cancel);

            var publicKey = (await File.ReadAllTextAsync(keyPath + ".pub", cancel)).Trim();
            VmxFile.Configure(vmx, plan, "nat", CloudConfig.UserData(plan, publicKey), CloudConfig.MetaData(plan));
            labs.Activity.Step(plan.Packages.Length == 0
                ? "Setting up Ubuntu on its first start."
                : $"Setting up Ubuntu and installing {string.Join(", ", plan.Packages)}.");
            await vmrun.RunAsync(cancel, "start", vmx, "nogui");
            await WaitForPowerOffAsync(vmx, cancel);

            labs.Activity.Step("Moving the VM to the host-only network.");
            VmxFile.Isolate(vmx);
            await vmrun.RunAsync(cancel, "start", vmx, "nogui");
            lab = await RegisterAsync(name, vmx, cancel);

            using var connection = await labs.ConnectVerifiedAsync(lab, cancel);
            if ((await connection.RunAsync($"test -f {CloudConfig.DoneMarker}", cancel)).ExitCode != 0)
                throw new LabException("Ubuntu started, but not every package installed. Check this computer's internet connection and try again.");
            return (plan, lab, note);
        }
        catch
        {
            await DiscardAsync(vmx, folder, lab);
            Forget(note);
            throw;
        }
    }

    private string Notes => Path.Combine(dataDirectory, "building");

    // A note of the VM being built, held open for as long as this app is building it. One that can be opened was left by
    // an app that closed half way.
    private FileStream Note(string name, string vmx)
    {
        Directory.CreateDirectory(Notes);
        var note = new FileStream(Path.Combine(Notes, name + ".building"), FileMode.Create, FileAccess.Write, FileShare.None);
        note.Write(Encoding.UTF8.GetBytes(vmx));
        note.Flush(flushToDisk: true);
        return note;
    }

    private static void Forget(FileStream note)
    {
        note.Dispose();
        File.Delete(note.Name);
    }

    /// <summary>Removes any VM that a closed app left half built, as a failed build would have.</summary>
    public async Task CleanUpAsync()
    {
        if (!Directory.Exists(Notes)) return;
        foreach (var path in Directory.GetFiles(Notes, "*.building"))
        {
            string vmx;
            try
            {
                using var note = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.None);
                vmx = new StreamReader(note).ReadToEnd();
            }
            catch (IOException) { continue; } // still being built
            var folder = Path.GetDirectoryName(vmx);
            // A finished VM, or one somebody has since taken a snapshot of, is left as it is.
            if (folder is { Length: > 0 } && Directory.Exists(folder) && !MadeFiles.Contains(dataDirectory, vmx)
                && Directory.GetFiles(folder, "*.vmsn").Length == 0)
                await DiscardAsync(vmx, folder, store.Labs().FirstOrDefault(l => l.VmxPath.Equals(vmx, StringComparison.OrdinalIgnoreCase)));
            // Kept while the folder could not be removed, so the next start tries again.
            if (folder is null || !Directory.Exists(folder) || MadeFiles.Contains(dataDirectory, vmx)) File.Delete(path);
        }
    }

    private async Task WaitForPowerOffAsync(string vmx, CancellationToken cancel)
    {
        for (var i = 0; i < SetupPolls; i++)
        {
            await Task.Delay(PollInterval, cancel);
            if (!await labs.IsRunningAsync(vmx, cancel)) return;
        }
        throw new LabException("Ubuntu did not finish setting itself up in time.");
    }

    private async Task<LabRecord> RegisterAsync(string name, string vmx, CancellationToken cancel)
    {
        labs.Activity.Step("Waiting for the VM, then checking and registering it.");
        var last = "VMware never reported a host-only address.";
        for (var i = 0; i < SetupPolls / 2; i++)
        {
            try
            {
                var output = (await vmrun.RunAsync(cancel, "getGuestIPAddress", vmx)).Trim();
                if (System.Net.IPAddress.TryParse(output, out var address) && onHostOnlyNetwork(address))
                    return await labs.RegisterAsync(name, vmx, output, 22, "veyralab", keyPath, cancel);
            }
            catch (LabException e) { last = e.Message; }
            await Task.Delay(PollInterval, cancel);
        }
        throw new LabException($"The new VM could not be reached. {last}");
    }

    // The folder is about to go, and these say why VMware or Ubuntu failed.
    private void KeepLogs(string folder)
    {
        Directory.CreateDirectory(Path.Combine(dataDirectory, "images"));
        foreach (var log in new[] { "vmware.log", "console.log" })
        {
            var from = Path.Combine(folder, log);
            try
            {
                if (File.Exists(from)) File.Copy(from, Path.Combine(dataDirectory, "images", "last-failed-" + log), overwrite: true);
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException) { } // the failure being reported matters more
        }
    }

    // Only reached for the folder this call created, so nothing of the learner's is in it.
    private async Task DiscardAsync(string vmx, string folder, LabRecord? lab)
    {
        if (lab is not null) store.DeleteLab(lab.Id);
        try { await vmrun.RunAsync(CancellationToken.None, "stop", vmx, "hard"); }
        catch (LabException) { } // it may never have started
        KeepLogs(folder);
        try { Directory.Delete(folder, recursive: true); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }
}

/// <summary>The one-time setup Ubuntu runs on first start. Written as JSON, which cloud-init reads as YAML.</summary>
public static class CloudConfig
{
    public const string DoneMarker = "/etc/veyralab/provisioned";

    public static string MetaData(VmPlan plan) =>
        new JsonObject { ["instance-id"] = $"{plan.Name}-{Guid.NewGuid():n}", ["local-hostname"] = plan.Name }.ToJsonString();

    public static string UserData(VmPlan plan, string publicKey)
    {
        var users = new JsonArray(new JsonObject
        {
            ["name"] = "veyralab",
            ["shell"] = "/bin/bash",
            ["groups"] = "adm",
            ["sudo"] = "ALL=(ALL) NOPASSWD:ALL",
            ["lock_passwd"] = true,
            ["ssh_authorized_keys"] = new JsonArray(publicKey),
        });
        foreach (var user in plan.Users)
            users.Add((JsonNode)new JsonObject { ["name"] = user, ["shell"] = "/bin/bash", ["lock_passwd"] = true });

        var packages = VmPolicy.Required.Concat(plan.Packages).Distinct().ToArray();
        var commands = new JsonArray();
        foreach (var folder in plan.Folders) commands.Add((JsonNode)new JsonArray("install", "-d", "-m", "755", $"/srv/{folder}"));
        // Safe in a shell: every package name comes from the application's own lists.
        commands.Add((JsonNode)new JsonArray("sh", "-c", $"dpkg -s {string.Join(' ', packages)} >/dev/null && touch {DoneMarker}"));
        commands.Add((JsonNode)new JsonArray("touch", "/etc/cloud/cloud-init.disabled"));

        var config = new JsonObject
        {
            ["hostname"] = plan.Name,
            ["users"] = users,
            ["write_files"] = new JsonArray(new JsonObject { ["path"] = VmwareLabs.Marker, ["content"] = "Created by VeyraLabs.\n" }),
            ["package_update"] = true,
            ["packages"] = new JsonArray(packages.Select(p => (JsonNode)p).ToArray()),
            ["runcmd"] = commands,
            ["power_state"] = new JsonObject { ["mode"] = "poweroff" },
        };
        if (plan.SwapMb > 0)
            config["swap"] = new JsonObject { ["filename"] = "/swap.img", ["size"] = plan.SwapMb * 1024L * 1024 };
        return "#cloud-config\n" + config.ToJsonString();
    }
}

/// <summary>Edits the settings file of a VM this application created.</summary>
public static class VmxFile
{
    public static void Configure(string vmx, VmPlan plan, string network, string userData, string metaData) => Rewrite(vmx, settings =>
    {
        foreach (var key in settings.Keys.Where(k => k.StartsWith("ethernet", StringComparison.OrdinalIgnoreCase)
                                                     || k.StartsWith("serial", StringComparison.OrdinalIgnoreCase)).ToArray()) settings.Remove(key);
        // Ubuntu's image asks for a hardware version no VMware release has, and names a serial port this
        // computer lacks. The port it does need is kept as a log of the boot.
        settings["virtualHW.version"] = "19";
        foreach (var key in settings.Keys.Where(k => k.StartsWith("powerType.", StringComparison.OrdinalIgnoreCase)).ToArray()) settings[key] = "soft";
        settings["serial0.present"] = "TRUE";
        settings["serial0.fileType"] = "file";
        settings["serial0.fileName"] = "console.log";
        // An imported CD drive can point at nothing and stop the start with a question.
        foreach (var drive in settings.Where(s => s.Key.EndsWith(".deviceType", StringComparison.OrdinalIgnoreCase) && s.Value.Contains("cdrom", StringComparison.OrdinalIgnoreCase)).ToArray())
            settings[drive.Key[..^".deviceType".Length] + ".present"] = "FALSE";

        settings["displayName"] = plan.Name;
        settings["guestOS"] = "ubuntu-64";
        settings["numvcpus"] = plan.Cpus.ToString();
        settings["memsize"] = plan.MemoryMb.ToString();
        settings["ethernet0.present"] = "TRUE";
        settings["ethernet0.virtualDev"] = "vmxnet3";
        settings["ethernet0.addressType"] = "generated";
        settings["ethernet0.connectionType"] = network;
        settings["uuid.action"] = "create";
        settings["msg.autoAnswer"] = "TRUE";
        settings["isolation.tools.hgfs.disable"] = "TRUE";
        settings["floppy0.present"] = "FALSE";
        settings["sound.present"] = "FALSE";
        settings["guestinfo.userdata"] = Convert.ToBase64String(Encoding.UTF8.GetBytes(userData));
        settings["guestinfo.userdata.encoding"] = "base64";
        settings["guestinfo.metadata"] = Convert.ToBase64String(Encoding.UTF8.GetBytes(metaData));
        settings["guestinfo.metadata.encoding"] = "base64";
    });

    public static void Isolate(string vmx) => Rewrite(vmx, settings =>
    {
        settings["ethernet0.connectionType"] = "hostonly";
        foreach (var key in settings.Keys.Where(k => k.StartsWith("guestinfo.userdata", StringComparison.OrdinalIgnoreCase)
                                                     || k.StartsWith("guestinfo.metadata", StringComparison.OrdinalIgnoreCase)).ToArray())
            settings.Remove(key);
    });

    private static void Rewrite(string vmx, Action<Dictionary<string, string>> change)
    {
        var settings = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var line in File.ReadAllLines(vmx))
        {
            var at = line.IndexOf('=');
            if (at > 0) settings[line[..at].Trim()] = line[(at + 1)..].Trim().Trim('"');
        }
        change(settings);
        File.WriteAllLines(vmx, settings.Select(s => $"{s.Key} = \"{s.Value}\""));
    }
}
