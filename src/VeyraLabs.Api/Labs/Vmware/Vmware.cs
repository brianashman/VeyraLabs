using System.Diagnostics;
using System.Net;
using System.Net.NetworkInformation;

namespace VeyraLabs.Api.Labs.Vmware;

public sealed record VmFinding(string Id, string Label, bool Passed, string Detail);

public sealed record VmInspection(string VmxPath, string DisplayName, string GuestOs, string[] MacAddresses, string BiosUuid, VmFinding[] Findings)
{
    public bool Safe => Findings.All(f => f.Passed);
}

/// <summary>Reads a .vmx file and refuses configurations that could let an exercise reach beyond the host.</summary>
public static class VmxInspector
{
    // VMware names many distributions, and calls the rest "otherlinux", "other6xlinux-64" and the like.
    private static readonly string[] LinuxGuests =
        ["ubuntu", "debian", "fedora", "rhel", "centos", "rocky", "alma", "opensuse", "suse", "sles", "vmware-photon", "asianux", "mandriva"];

    public static bool IsLinux(string guest) => guest.Contains("linux", StringComparison.OrdinalIgnoreCase)
        || LinuxGuests.Any(name => guest.StartsWith(name, StringComparison.OrdinalIgnoreCase));

    // VMware calls Server editions "windows2019srv-64", "windows2022srvNext-64" and the like.
    public static bool IsWindowsServer(string guest) => guest.StartsWith("win", StringComparison.OrdinalIgnoreCase)
        && guest.Contains("srv", StringComparison.OrdinalIgnoreCase);

    public static VmInspection Inspect(string vmxPath, string os = OperatingSystems.Linux)
    {
        if (!vmxPath.EndsWith(".vmx", StringComparison.OrdinalIgnoreCase) || !Path.IsPathFullyQualified(vmxPath) || !File.Exists(vmxPath))
            return new VmInspection(vmxPath, "", "", [], "", [new("file", "VM configuration file", false, "Give the full path to an existing .vmx file.")]);
        return Parse(vmxPath, File.ReadAllLines(vmxPath), os);
    }

    public static VmInspection Parse(string vmxPath, IEnumerable<string> lines, string os = OperatingSystems.Linux)
    {
        var system = OperatingSystems.Get(os);
        var settings = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var line in lines)
        {
            var at = line.IndexOf('=');
            if (at > 0) settings[line[..at].Trim()] = line[(at + 1)..].Trim().Trim('"');
        }
        string Get(string key) => settings.GetValueOrDefault(key, "");
        bool True(string key) => Get(key).Equals("TRUE", StringComparison.OrdinalIgnoreCase);

        var adapters = Enumerable.Range(0, 10).Select(i => $"ethernet{i}").Where(e => True($"{e}.present")).ToArray();
        var exposed = adapters.Where(e =>
        {
            var type = Get($"{e}.connectionType");
            var hostOnly = type.Equals("hostonly", StringComparison.OrdinalIgnoreCase)
                           || (type.Equals("custom", StringComparison.OrdinalIgnoreCase) && Get($"{e}.vnet").Equals("VMnet1", StringComparison.OrdinalIgnoreCase));
            return !hostOnly;
        }).Select(e => $"{e} is {(Get($"{e}.connectionType") is { Length: > 0 } t ? t : "bridged (default)")}").ToArray();
        var macs = adapters.Select(e => Get($"{e}.generatedAddress") is { Length: > 0 } g ? g : Get($"{e}.address"))
            .Where(m => m.Length > 0).Select(m => m.ToLowerInvariant()).ToArray();
        var shared = settings.Keys.Any(k => k.StartsWith("sharedFolder", StringComparison.OrdinalIgnoreCase) && k.EndsWith(".present", StringComparison.OrdinalIgnoreCase) && True(k))
                     && !True("isolation.tools.hgfs.disable");

        return new VmInspection(vmxPath, Get("displayName"), Get("guestOS"), macs, Get("uuid.bios"),
        [
            new("guest", $"{system.Name} guest", system.IsGuest(Get("guestOS")), $"guestOS is '{Get("guestOS")}'."),
            new("network", "Host-only networking", adapters.Length > 0 && exposed.Length == 0,
                adapters.Length == 0 ? "No network adapter." : exposed.Length == 0 ? "Every adapter is host-only." : string.Join("; ", exposed) + ". Set it to Host-only in VM settings."),
            new("mac", "Network adapter identity", macs.Length > 0, macs.Length > 0 ? string.Join(", ", macs) : "No MAC address yet. Power the VM on once."),
            new("shares", "No shared folders", !shared, shared ? "Disable shared folders: they expose host files to the guest." : "None enabled."),
        ]);
    }
}

public interface IVmrun
{
    bool Available { get; }
    Task<string> RunAsync(CancellationToken cancel, params string[] args);
}

/// <summary>VMware's own command-line tool. Arguments are passed as a list, never through a shell.</summary>
public sealed class Vmrun(IConfiguration configuration) : IVmrun
{
    private string? Executable => new[]
    {
        configuration["VmrunPath"],
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "VMware", "VMware Workstation", "vmrun.exe"),
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "VMware", "VMware Workstation", "vmrun.exe"),
    }.FirstOrDefault(p => !string.IsNullOrEmpty(p) && File.Exists(p));

    public bool Available => Executable is not null;

    public async Task<string> RunAsync(CancellationToken cancel, params string[] args)
    {
        var start = new ProcessStartInfo(Executable ?? throw new LabException("VMware Workstation's vmrun.exe was not found."))
        {
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            CreateNoWindow = true,
        };
        start.ArgumentList.Add("-T");
        start.ArgumentList.Add("ws");
        foreach (var arg in args) start.ArgumentList.Add(arg);
        using var process = Process.Start(start)!;
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancel);
        limit.CancelAfter(TimeSpan.FromMinutes(5));
        var output = process.StandardOutput.ReadToEndAsync(limit.Token);
        var error = process.StandardError.ReadToEndAsync(limit.Token);
        try { await process.WaitForExitAsync(limit.Token); }
        catch (OperationCanceledException) when (!cancel.IsCancellationRequested)
        {
            process.Kill();
            throw new LabException($"VMware did not finish \"{args[0]}\" within 5 minutes. Check the VM in VMware, then try again.");
        }
        if (process.ExitCode != 0) throw new LabException($"VMware could not run \"{args[0]}\".{LabException.Said("It", $"{await output}\n{await error}".Trim())} Check the VM in VMware, then try again.");
        return await output;
    }
}

public static class HostOnlyNetwork
{
    /// <summary>True when the address is inside a VMware host-only adapter's subnet on this computer.</summary>
    public static bool Contains(IPAddress address) => NetworkInterface.GetAllNetworkInterfaces()
        .Where(n => n.Name.Contains("VMnet1", StringComparison.OrdinalIgnoreCase) || n.Description.Contains("VMnet1", StringComparison.OrdinalIgnoreCase))
        .SelectMany(n => n.GetIPProperties().UnicastAddresses)
        .Any(u => u.Address.AddressFamily == address.AddressFamily && new IPNetwork(Mask(u.Address, u.PrefixLength), u.PrefixLength).Contains(address));

    private static IPAddress Mask(IPAddress address, int prefix)
    {
        var bytes = address.GetAddressBytes();
        for (var i = 0; i < bytes.Length; i++)
            bytes[i] &= (byte)(0xFF << (8 - Math.Clamp(prefix - i * 8, 0, 8)));
        return new IPAddress(bytes);
    }
}
