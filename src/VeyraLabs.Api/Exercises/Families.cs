namespace VeyraLabs.Api.Exercises;

/// <summary>
/// The kinds of server a problem is set on, told apart by what its first step installs. The tools listed are those
/// any problem of that kind may call for, never only the ones for its fault, so filtering by tool gives nothing away.
/// </summary>
public static class Families
{
    /// <summary>The broad skills any problem of a kind may use: safe to show before it is solved.</summary>
    public static string[] Skills(ExerciseDefinition definition) => definition.Operations.FirstOrDefault()?.Op switch
    {
        OperationCatalog.InstallService => ["systemd", "log-analysis", "networking", "linux-permissions"],
        OperationCatalog.InstallShare => ["users-groups", "linux-permissions"],
        OperationCatalog.InstallBackup => ["scheduling", "systemd", "log-analysis"],
        OperationCatalog.InstallLabUser => ["users-groups", "linux-permissions"],
        OperationCatalog.InstallPage => ["systemd", "log-analysis", "networking", "linux-permissions"],
        OperationCatalog.InstallRunaway => ["systemd", "log-analysis"],
        OperationCatalog.InstallReport => ["systemd", "log-analysis", "linux-permissions"],
        OperationCatalog.InstallCollector => ["systemd", "log-analysis"],
        OperationCatalog.InstallShop => ["systemd", "log-analysis"],
        WindowsCatalog.InstallService => ["windows-services", "log-analysis", "networking", "windows-permissions"],
        WindowsCatalog.InstallAccount => ["windows-accounts"],
        WindowsCatalog.InstallTask => ["windows-scheduling", "windows-permissions"],
        RockyCatalog.PageMoved => ["selinux", "log-analysis"],
        RockyCatalog.SiteOutside or RockyCatalog.Proxy => ["selinux", "web-server"],
        RockyCatalog.WebPort => ["selinux", "systemd"],
        RockyCatalog.Upload => ["selinux", "linux-permissions"],
        RockyCatalog.WrongZone => ["firewalld", "networking"],
        RockyCatalog.BrokenRepo => ["dnf"],
        RockyCatalog.ReportsVolume => ["lvm", "disk-space"],
        "win_share_projects" or "win_share_payroll" => ["windows-shares", "windows-permissions"],
        "win_disk_full" => ["windows-storage", "windows-scheduling"],
        "win_audit_off" => ["windows-logging", "log-analysis"],
        "win_remoting_off" => ["windows-remoting", "windows-firewall"],
        "win_web_install" => ["windows-web", "windows-accounts", "networking", "log-analysis"],
        "win_dns_stale" => ["windows-dns", "networking"],
        _ => [],
    };

    public static string[] Tools(ExerciseDefinition definition) =>
        [.. FamilyTools(definition), .. definition.Operations.Any(o => o.Op == OperationCatalog.Firewall) ? ["nft"] : Array.Empty<string>()];

    private static string[] FamilyTools(ExerciseDefinition definition) => definition.Operations.FirstOrDefault()?.Op switch
    {
        OperationCatalog.InstallService => ["systemctl", "journalctl", "curl", "ss", "ps", "ls", "getent", "nano"],
        OperationCatalog.InstallShare => ["ls", "stat", "id", "groups", "usermod", "chmod", "chgrp"],
        OperationCatalog.InstallBackup => ["systemctl", "journalctl", "ls", "stat", "cat", "chmod", "chown", "nano", "df", "du"],
        OperationCatalog.InstallPage => ["systemctl", "journalctl", "curl", "ss", "cat", "nano"],
        OperationCatalog.InstallRunaway => ["ps", "systemctl", "journalctl"],
        OperationCatalog.InstallReport => ["systemctl", "journalctl", "cat", "ls", "stat", "chown", "chmod"],
        OperationCatalog.InstallLabUser => ["id", "getent", "passwd", "chage", "usermod", "gpasswd"],
        OperationCatalog.InstallCollector => ["df", "du", "ps", "ls", "systemctl", "journalctl", "cat", "truncate"],
        OperationCatalog.InstallShop => ["df", "du", "ls", "find", "rm", "systemctl", "journalctl", "cat"],
        OperationCatalog.InstallLabUser => ["id", "getent", "passwd", "chage", "usermod", "gpasswd", "sudo", "ls", "stat", "chmod", "cat", "nano"],
        WindowsCatalog.InstallService => ["Get-Service", "Get-WinEvent", "Get-Acl", "icacls", "sc.exe", "Get-NetFirewallRule", "Invoke-WebRequest", "notepad"],
        WindowsCatalog.InstallAccount => ["Get-LocalUser", "net user", "Get-LocalGroupMember", "Add-LocalGroupMember"],
        WindowsCatalog.InstallTask => ["Get-ScheduledTask", "Get-ScheduledTaskInfo", "schtasks", "Get-ChildItem", "icacls"],
        RockyCatalog.PageMoved or RockyCatalog.SiteOutside or RockyCatalog.Upload => ["ls", "curl", "ausearch", "restorecon", "semanage"],
        RockyCatalog.WebPort or RockyCatalog.Proxy => ["systemctl", "journalctl", "curl", "ausearch", "semanage", "setsebool"],
        RockyCatalog.WrongZone => ["firewall-cmd", "curl", "ip"],
        RockyCatalog.BrokenRepo => ["dnf", "cat", "nano"],
        RockyCatalog.ReportsVolume => ["df", "lvs", "vgs", "lvextend", "findmnt", "nano"],
        "win_share_projects" or "win_share_payroll" => ["Get-SmbShare", "Get-SmbShareAccess", "Grant-SmbShareAccess", "icacls", "net use"],
        "win_disk_full" => ["Get-ChildItem", "Get-PSDrive", "Get-ScheduledTask"],
        "win_audit_off" => ["auditpol", "wevtutil", "Get-WinEvent"],
        "win_remoting_off" => ["Test-WSMan", "Get-Service", "Get-NetFirewallRule", "Enable-PSRemoting"],
        "win_web_install" => ["Get-IISAppPool", "Get-WebBinding", "Get-WinEvent", "Invoke-WebRequest", "Get-ChildItem Cert:"],
        "win_dns_stale" => ["Resolve-DnsName", "Get-DnsServerResourceRecord", "Get-DnsServerZone"],
        _ => [],
    };
}
