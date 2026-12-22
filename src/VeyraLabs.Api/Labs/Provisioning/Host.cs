using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security.Cryptography;

namespace VeyraLabs.Api.Labs.Provisioning;

/// <summary>What the provisioner needs from this computer, so tests can stand in for it.</summary>
public interface IVmHost
{
    HostMemory Memory();
    int Processors { get; }
    HostDisk Disk(string folder);
    string DefaultVmFolder { get; }
    /// <summary>The VMware tool that is missing, or null when both are installed.</summary>
    string? MissingTool { get; }
    Task ImportAsync(string ova, string vmx, CancellationToken cancel);
    Task GrowDiskAsync(string vmdk, int gigabytes, CancellationToken cancel);
}

public sealed partial class VmHost(IConfiguration configuration) : IVmHost
{
    [StructLayout(LayoutKind.Sequential)]
    private struct MemoryStatus
    {
        public uint Length, Load;
        public ulong TotalPhysical, FreePhysical, TotalPageFile, FreePageFile, TotalVirtual, FreeVirtual, FreeExtendedVirtual;
    }

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool GlobalMemoryStatusEx(ref MemoryStatus status);

    public HostMemory Memory()
    {
        var status = new MemoryStatus { Length = (uint)Marshal.SizeOf<MemoryStatus>() };
        if (!OperatingSystem.IsWindows() || !GlobalMemoryStatusEx(ref status))
            throw new LabException("This computer's free memory could not be read, so no VM will be created.");
        return new((long)(status.TotalPhysical >> 20), (long)(status.FreePhysical >> 20));
    }

    public int Processors => Environment.ProcessorCount;

    public HostDisk Disk(string folder)
    {
        try
        {
            var drive = new DriveInfo(Path.GetPathRoot(Path.GetFullPath(folder))!);
            return new(drive.TotalSize >> 20, drive.AvailableFreeSpace >> 20);
        }
        catch (Exception e) when (e is IOException or ArgumentException or UnauthorizedAccessException)
        {
            return new(0, 0); // an unreadable drive counts as full
        }
    }

    public string DefaultVmFolder
    {
        get
        {
            var preferences = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "VMware", "preferences.ini");
            var line = File.Exists(preferences)
                ? File.ReadLines(preferences).FirstOrDefault(l => l.StartsWith("prefvmx.defaultVMPath", StringComparison.OrdinalIgnoreCase))
                : null;
            var value = line?[(line.IndexOf('=') + 1)..].Trim().Trim('"');
            return string.IsNullOrEmpty(value)
                ? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "Virtual Machines")
                : value;
        }
    }

    private string? Find(string relative) => new[]
    {
        configuration["VmrunPath"] is { Length: > 0 } vmrun ? Path.Combine(Path.GetDirectoryName(vmrun)!, relative) : null,
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "VMware", "VMware Workstation", relative),
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "VMware", "VMware Workstation", relative),
    }.FirstOrDefault(p => p is not null && File.Exists(p));

    private const string OvfTool = @"OVFTool\ovftool.exe";
    private const string DiskManager = "vmware-vdiskmanager.exe";

    public string? MissingTool => Find(OvfTool) is null ? "ovftool.exe" : Find(DiskManager) is null ? DiskManager : null;

    public Task ImportAsync(string ova, string vmx, CancellationToken cancel) =>
        RunAsync(OvfTool, cancel, "--acceptAllEulas", "--lax", ova, vmx);

    public Task GrowDiskAsync(string vmdk, int gigabytes, CancellationToken cancel) =>
        RunAsync(DiskManager, cancel, "-x", $"{gigabytes}GB", vmdk);

    private async Task RunAsync(string tool, CancellationToken cancel, params string[] args)
    {
        var start = new ProcessStartInfo(Find(tool) ?? throw new LabException($"VMware's {Path.GetFileName(tool)} was not found."))
        {
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            CreateNoWindow = true,
        };
        foreach (var arg in args) start.ArgumentList.Add(arg);
        using var process = Process.Start(start)!;
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancel);
        limit.CancelAfter(TimeSpan.FromMinutes(20));
        var output = process.StandardOutput.ReadToEndAsync(limit.Token);
        var error = process.StandardError.ReadToEndAsync(limit.Token);
        try { await process.WaitForExitAsync(limit.Token); }
        catch (OperationCanceledException)
        {
            process.Kill(true);
            throw new LabException($"{Path.GetFileName(tool)} did not finish in time.");
        }
        if (process.ExitCode != 0)
            throw new LabException($"{Path.GetFileName(tool)} failed: {(await output).Trim()} {(await error).Trim()}");
    }
}

/// <summary>Ubuntu's official cloud image, downloaded once and checked against Ubuntu's published checksum.</summary>
public sealed class UbuntuImage(HttpMessageHandler handler, string folder)
{
    public const string FileName = "ubuntu-26.04-server-cloudimg-amd64.ova";
    private const string Release = "https://cloud-images.ubuntu.com/releases/26.04/release/";
    public const int ApproximateMb = 775;

    private readonly HttpClient _http = new(handler) { Timeout = System.Threading.Timeout.InfiniteTimeSpan };

    public string FilePath { get; } = Path.Combine(folder, FileName);
    public bool Ready => File.Exists(FilePath);

    public async Task DownloadAsync(Action<int> percent, CancellationToken cancel)
    {
        if (Ready) return;
        Directory.CreateDirectory(folder);
        var partial = FilePath + ".part";
        try
        {
            var sums = await _http.GetStringAsync(Release + "SHA256SUMS", cancel);
            var expected = sums.Split('\n').Select(l => l.Split([' ', '*'], StringSplitOptions.RemoveEmptyEntries))
                .FirstOrDefault(p => p.Length == 2 && p[1].Trim() == FileName)?[0]
                ?? throw new LabException("Ubuntu's checksum list does not include the image.", 502);

            using var response = await _http.GetAsync(Release + FileName, HttpCompletionOption.ResponseHeadersRead, cancel);
            response.EnsureSuccessStatusCode();
            var length = response.Content.Headers.ContentLength ?? 0;
            using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
            await using (var from = await response.Content.ReadAsStreamAsync(cancel))
            await using (var to = File.Create(partial))
            {
                var buffer = new byte[1 << 20];
                long done = 0;
                int read, shown = -1;
                while ((read = await from.ReadAsync(buffer, cancel)) > 0)
                {
                    hash.AppendData(buffer, 0, read);
                    await to.WriteAsync(buffer.AsMemory(0, read), cancel);
                    done += read;
                    var now = length > 0 ? (int)(done * 100 / length) : 0;
                    if (now != shown) percent(shown = now);
                }
            }
            if (!Convert.ToHexString(hash.GetHashAndReset()).Equals(expected, StringComparison.OrdinalIgnoreCase))
                throw new LabException("The downloaded image does not match Ubuntu's checksum. It was deleted; try again.", 502);
            File.Move(partial, FilePath);
        }
        catch (Exception e) when (e is HttpRequestException or IOException)
        {
            throw new LabException($"The Ubuntu image could not be downloaded: {e.Message}", 502);
        }
        finally
        {
            if (File.Exists(partial)) File.Delete(partial);
        }
    }
}
