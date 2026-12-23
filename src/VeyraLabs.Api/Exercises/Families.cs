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
        WindowsCatalog.InstallService => ["windows-services", "log-analysis", "networking", "windows-permissions"],
        WindowsCatalog.InstallAccount => ["windows-accounts"],
        WindowsCatalog.InstallTask => ["windows-scheduling", "windows-permissions"],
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
        WindowsCatalog.InstallService => ["Get-Service", "Get-WinEvent", "Get-Acl", "icacls", "sc.exe", "Get-NetFirewallRule", "Invoke-WebRequest", "notepad"],
        WindowsCatalog.InstallAccount => ["Get-LocalUser", "net user", "Get-LocalGroupMember", "Add-LocalGroupMember"],
        WindowsCatalog.InstallTask => ["Get-ScheduledTask", "Get-ScheduledTaskInfo", "schtasks", "Get-ChildItem", "icacls"],
        _ => [],
    };
}
