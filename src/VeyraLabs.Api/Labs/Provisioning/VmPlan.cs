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
/// The limits the application holds the model to. The model sizes and furnishes each VM, but it cannot
/// exceed what this computer can spare, or ask for anything that is not listed here.
/// </summary>
public static partial class VmPolicy
{
    public const int MinimumFreePercent = 30;
    public const int ReservedForHostMb = 2048;
    public const int SmallestMb = 1024;
    public const int SmallestDiskGb = 12;
    public const int ReservedDiskGb = 10;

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

    /// <summary>Why no VM may be created right now, or null when one may.</summary>
    public static string? MemoryProblem(HostMemory memory)
    {
        if (memory.FreePercent < MinimumFreePercent)
            return $"Only {memory.FreePercent}% of this computer's memory is free ({Gb(memory.FreeMb)} of {Gb(memory.TotalMb)}). " +
                   $"A VM is only created when at least {MinimumFreePercent}% is free. Close some programs or unload the AI model, then try again.";
        return memory.FreeMb - ReservedForHostMb < SmallestMb
            ? $"Only {Gb(memory.FreeMb)} of memory is free, which is not enough for a VM and {Gb(ReservedForHostMb)} left over for this computer."
            : null;
    }

    /// <summary>VMs stay small. Larger ones are only allowed when plenty of memory is free.</summary>
    public static int MemoryCapMb(HostMemory memory)
    {
        var cap = memory.FreePercent >= 60 ? 4096 : memory.FreePercent >= 45 ? 3072 : 2048;
        var spare = (memory.FreeMb - ReservedForHostMb) / 256 * 256;
        return (int)Math.Clamp(spare, 0, cap);
    }

    /// <summary>Why the drive has no room for a VM, or null when it has.</summary>
    public static string? DiskProblem(HostDisk disk)
    {
        if (disk.FreePercent < MinimumFreePercent)
            return $"Only {disk.FreePercent}% of the drive for new VMs is free ({Gb(disk.FreeMb)} of {Gb(disk.TotalMb)}). " +
                   $"A VM is only created when at least {MinimumFreePercent}% is free. Free some space or choose a folder on another drive.";
        return disk.FreeMb / 1024 - ReservedDiskGb < SmallestDiskGb
            ? $"Only {Gb(disk.FreeMb)} is free on the drive for new VMs, which is not enough for a {SmallestDiskGb} GB VM with {ReservedDiskGb} GB to spare."
            : null;
    }

    /// <summary>Disks stay small too, unless the drive has plenty of room.</summary>
    public static int DiskCapGb(HostDisk disk)
    {
        var cap = disk.FreePercent >= 60 ? 40 : disk.FreePercent >= 45 ? 30 : 20;
        return (int)Math.Clamp(disk.FreeMb / 1024 - ReservedDiskGb, 0, cap);
    }

    public static int CpuCap(HostMemory memory, int processors) =>
        Math.Clamp(processors / 2, 1, memory.FreePercent >= 60 ? 4 : 2);

    public static VmPlan Apply(VmRequest request, HostMemory memory, HostDisk disk, int processors)
    {
        if ((MemoryProblem(memory) ?? DiskProblem(disk)) is { } problem) throw new LabException(problem, 409);
        var packages = request.Packages.Where(Packages.ContainsKey).Distinct().Take(20).Order(StringComparer.Ordinal).ToArray();
        var name = NotInName().Replace(request.Name.ToLowerInvariant(), "-").Trim('-');
        if (name.Length > 30) name = name[..30].Trim('-');
        var summary = request.Summary.Trim();
        return new VmPlan(
            name.Length == 0 ? "veyra-lab" : name.StartsWith("veyra-", StringComparison.Ordinal) ? name : "veyra-" + name,
            summary.Length > 400 ? summary[..400] : summary,
            Math.Clamp(request.MemoryMb / 256 * 256, SmallestMb, Math.Max(SmallestMb, MemoryCapMb(memory))),
            Math.Clamp(request.Cpus, 1, CpuCap(memory, processors)),
            Math.Clamp(request.DiskGb, SmallestDiskGb, Math.Max(SmallestDiskGb, DiskCapGb(disk))),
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
