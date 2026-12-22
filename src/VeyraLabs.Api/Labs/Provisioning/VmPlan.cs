using System.Text.RegularExpressions;

namespace VeyraLabs.Api.Labs.Provisioning;

/// <summary>A VM as the application will build it: every value here has passed <see cref="VmPolicy"/>.</summary>
public sealed record VmPlan(string Name, string Summary, int MemoryMb, int Cpus, int DiskGb, int SwapMb,
    string[] Packages, string[] Users, string[] Folders);

/// <summary>What the model asked for, before anything is trusted.</summary>
public sealed record VmRequest(string Name, string Summary, int MemoryMb, int Cpus, int DiskGb, int SwapMb,
    string[] Packages, string[] Users, string[] Folders);

public sealed record HostMemory(long TotalMb, long FreeMb)
{
    public int FreePercent => TotalMb <= 0 ? 0 : (int)(FreeMb * 100 / TotalMb);
}

/// <summary>The drive new VMs are stored on.</summary>
public sealed record HostDisk(long TotalMb, long FreeMb)
{
    public int FreePercent => TotalMb <= 0 ? 0 : (int)(FreeMb * 100 / TotalMb);
}

/// <summary>
/// What must still be free once a VM is running and its disk is full: the larger of a fixed size and a share of
/// the whole, so a small computer keeps a floor and a large one keeps room in proportion.
/// </summary>
public sealed record VmLimits(int MemoryKeepGb = 4, int MemoryKeepPercent = 15, int DiskKeepGb = 50, int DiskKeepPercent = 10)
{
    public long MemoryKeepMb(HostMemory memory) => Math.Max(MemoryKeepGb * 1024L, memory.TotalMb * MemoryKeepPercent / 100);
    public long DiskKeepMb(HostDisk disk) => Math.Max(DiskKeepGb * 1024L, disk.TotalMb * DiskKeepPercent / 100);

    public VmLimits Validated() =>
        MemoryKeepGb is >= 1 and <= 256 && MemoryKeepPercent is >= 0 and <= 90 && DiskKeepGb is >= 5 and <= 10000 && DiskKeepPercent is >= 0 and <= 90
            ? this
            : throw new LabException("Keep 1 to 256 GB and 0 to 90% of memory free, and 5 to 10000 GB and 0 to 90% of the drive.");
}

/// <summary>
/// The limits the application holds the model to. The model sizes and furnishes each VM, but it cannot
/// exceed what this computer can spare, or ask for anything that is not listed here.
/// </summary>
public static partial class VmPolicy
{
    public const int SmallestMb = 1024;
    public const int SmallestDiskGb = 12;
    /// <summary>What a VM can never take, even when the learner overrides their limits.</summary>
    public const int HostFloorMb = 512;
    public const int DiskFloorGb = 5;
    /// <summary>The status of a refusal the learner may override.</summary>
    public const int LimitStatus = 428;

    /// <summary>Ubuntu packages a plan may ask for, with what each is for.</summary>
    public static readonly IReadOnlyDictionary<string, string> Packages = new SortedDictionary<string, string>(StringComparer.Ordinal)
    {
        ["ansible"] = "configuration management", ["apache2"] = "web server", ["apparmor-utils"] = "AppArmor tools",
        ["auditd"] = "system auditing", ["bind9"] = "DNS server", ["bind9-dnsutils"] = "dig and nslookup",
        ["build-essential"] = "C compiler and make", ["chrony"] = "time sync", ["cron"] = "scheduled jobs",
        ["dnsmasq"] = "small DNS and DHCP server", ["docker.io"] = "Docker containers", ["fail2ban"] = "login protection",
        ["git"] = "version control", ["golang-go"] = "Go toolchain", ["haproxy"] = "load balancer", ["htop"] = "process viewer",
        ["jq"] = "JSON on the command line", ["logrotate"] = "log rotation", ["lsof"] = "open files", ["lvm2"] = "logical volumes",
        ["mariadb-server"] = "MySQL-compatible database", ["mdadm"] = "software RAID", ["netcat-openbsd"] = "raw connections",
        ["nfs-kernel-server"] = "NFS file sharing", ["nftables"] = "firewall", ["nginx"] = "web server and proxy",
        ["nmap"] = "port scanner", ["nodejs"] = "Node.js", ["npm"] = "Node packages", ["openjdk-21-jdk-headless"] = "Java",
        ["podman"] = "daemonless containers", ["postgresql"] = "database", ["python3-pip"] = "Python packages",
        ["python3-venv"] = "Python environments", ["redis-server"] = "in-memory store", ["rsyslog"] = "system logging",
        ["samba"] = "Windows file sharing", ["sqlite3"] = "embedded database", ["strace"] = "system call tracing",
        ["sysstat"] = "performance statistics", ["tcpdump"] = "packet capture", ["tmux"] = "terminal sessions",
        ["traceroute"] = "network paths", ["ufw"] = "simple firewall", ["vim"] = "editor", ["vsftpd"] = "FTP server",
    };

    /// <summary>Every VM gets these: the lab needs them to reach, check and box the machine.</summary>
    public static readonly string[] Required = ["curl", "open-vm-tools", "openssh-server", "python3", "rsync", "systemd-container"];

    /// <summary>Why a VM cannot fit at all, or null. Nothing overrides this.</summary>
    public static string? CannotFit(HostMemory memory, HostDisk disk) =>
        memory.FreeMb < SmallestMb + HostFloorMb
            ? $"Only {Gb(memory.FreeMb)} of memory is free. The smallest VM needs {Gb(SmallestMb)} and this computer needs some left, so close some programs first."
            : disk.FreeMb / 1024 < SmallestDiskGb + DiskFloorGb
                ? $"Only {Gb(disk.FreeMb)} is free on the drive for new VMs. The smallest disk is {SmallestDiskGb} GB, so free some space or choose another drive."
                : null;

    /// <summary>Which of the learner's limits even the smallest VM would break, and what it would leave. Null when none.</summary>
    public static string? LimitWarning(HostMemory memory, HostDisk disk, VmLimits limits)
    {
        var warnings = new List<string>();
        if (MemoryBroken(memory, limits))
            warnings.Add($"A {Gb(SmallestMb)} VM would leave {Gb(memory.FreeMb - SmallestMb)} of memory free. " +
                         $"Your limit keeps {Gb(limits.MemoryKeepMb(memory))} free.");
        if (DiskBroken(disk, limits))
            warnings.Add($"A full {SmallestDiskGb} GB disk would leave {Gb(disk.FreeMb - SmallestDiskGb * 1024L)} on the drive. " +
                         $"Your limit keeps {Gb(limits.DiskKeepMb(disk))} free.");
        return warnings.Count == 0 ? null : string.Join(' ', warnings);
    }

    private static bool MemoryBroken(HostMemory memory, VmLimits limits) => memory.FreeMb - limits.MemoryKeepMb(memory) < SmallestMb;
    private static bool DiskBroken(HostDisk disk, VmLimits limits) => (disk.FreeMb - limits.DiskKeepMb(disk)) / 1024 < SmallestDiskGb;

    /// <summary>VMs stay small. Larger ones are only allowed when plenty of memory is free.</summary>
    public static int MemoryCapMb(HostMemory memory, VmLimits limits)
    {
        var cap = memory.FreePercent >= 60 ? 4096 : memory.FreePercent >= 45 ? 3072 : 2048;
        var spare = (memory.FreeMb - limits.MemoryKeepMb(memory)) / 256 * 256;
        return (int)Math.Clamp(spare, 0, cap);
    }

    /// <summary>Disks stay small too, unless the drive has plenty of room.</summary>
    public static int DiskCapGb(HostDisk disk, VmLimits limits)
    {
        var cap = disk.FreePercent >= 60 ? 40 : disk.FreePercent >= 45 ? 30 : 20;
        return (int)Math.Clamp((disk.FreeMb - limits.DiskKeepMb(disk)) / 1024, 0, cap);
    }

    public static int CpuCap(HostMemory memory, int processors) =>
        Math.Clamp(processors / 2, 1, memory.FreePercent >= 60 ? 4 : 2);

    public static VmPlan Apply(VmRequest request, HostMemory memory, HostDisk disk, int processors, VmLimits limits, bool overrideLimits = false)
    {
        if (CannotFit(memory, disk) is { } impossible) throw new LabException(impossible, 409);
        if (!overrideLimits && LimitWarning(memory, disk, limits) is { } warning) throw new LabException(warning, LimitStatus);
        // Past a limit the learner chose to ignore, a VM is still kept small and never takes the last of anything.
        var memoryCap = MemoryBroken(memory, limits) ? (int)Math.Min(2048, (memory.FreeMb - HostFloorMb) / 256 * 256) : MemoryCapMb(memory, limits);
        var diskCap = DiskBroken(disk, limits) ? (int)Math.Min(20, disk.FreeMb / 1024 - DiskFloorGb) : DiskCapGb(disk, limits);
        var packages = request.Packages.Where(Packages.ContainsKey).Distinct().Take(20).Order(StringComparer.Ordinal).ToArray();
        var name = NotInName().Replace(request.Name.ToLowerInvariant(), "-").Trim('-');
        if (name.Length > 30) name = name[..30].Trim('-');
        var summary = request.Summary.Trim();
        return new VmPlan(
            name.Length == 0 ? "veyra-lab" : name.StartsWith("veyra-", StringComparison.Ordinal) ? name : "veyra-" + name,
            summary.Length > 400 ? summary[..400] : summary,
            Math.Clamp(request.MemoryMb / 256 * 256, SmallestMb, Math.Max(SmallestMb, memoryCap)),
            Math.Clamp(request.Cpus, 1, CpuCap(memory, processors)),
            Math.Clamp(request.DiskGb, SmallestDiskGb, Math.Max(SmallestDiskGb, diskCap)),
            request.SwapMb >= 2048 ? 2048 : request.SwapMb >= 512 ? 1024 : 0,
            packages,
            request.Users.Select(u => u.Trim()).Where(u => UserName().IsMatch(u) && !Reserved.Contains(u)).Distinct().Take(5).ToArray(),
            request.Folders.Select(f => f.Trim()).Where(f => FolderName().IsMatch(f)).Distinct().Take(8).ToArray());
    }

    private static readonly string[] Reserved = ["root", "veyralab", "veyrasvc", "ubuntu", "daemon", "bin", "sys", "nobody", "www-data", "sudo", "adm"];

    private static string Gb(long mb) => $"{mb / 1024.0:0.#} GB";

    [GeneratedRegex("[^a-z0-9]+")] private static partial Regex NotInName();
    [GeneratedRegex(@"\A[a-z][a-z0-9_-]{1,30}\z")] private static partial Regex UserName();
    [GeneratedRegex(@"\A[a-z][a-z0-9_-]{0,30}\z")] private static partial Regex FolderName();
}
