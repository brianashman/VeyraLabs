using System.Text.RegularExpressions;

namespace VeyraLabs.Api.Labs.Vmware;

/// <summary>A Linux lab VM: any distribution running systemd, reached with a user who has passwordless sudo.</summary>
public sealed partial class LinuxGuest : IGuest
{
    public static readonly LinuxGuest Instance = new();

    public bool ValidUser(string user) => UserName().IsMatch(user);

    public async Task<string> ProveIdentityAsync(ISshConnection connection, VmInspection vm, CancellationToken cancel)
    {
        async Task<SshResult> Run(string command) => await connection.RunAsync(command, cancel);

        // Any distribution will do, but the exercises are built on systemd services, timers and the journal.
        if ((await Run("test -d /run/systemd/system")).ExitCode != 0) throw new LabException("The guest must be Linux running systemd.");
        var macs = (await Run("cat /sys/class/net/*/address")).Output.Split('\n', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
        if (!macs.Any(m => vm.MacAddresses.Contains(m.ToLowerInvariant())))
            throw new LabException("The machine at this address does not have the selected VM's network adapter. Check the IP address and .vmx file.");
        if ((await Run($"test -f {VmwareLabs.Marker}")).ExitCode != 0)
            throw new LabException($"The guest has not been marked as a lab ({VmwareLabs.Marker} is missing). Run the lab setup script inside the VM.");
        if ((await Run("sudo -n true")).ExitCode != 0) throw new LabException("The lab user needs passwordless sudo. Run the lab setup script inside the VM.");
        var id = (await Run("cat /etc/machine-id")).Output.Trim();
        return id.Length > 0 ? id : throw new LabException("The guest has no machine id.");
    }

    public Task ShutDownAsync(ISshConnection connection, CancellationToken cancel) => connection.RunAsync("sudo -n systemctl poweroff", cancel);

    public async Task<bool> ServiceRunningAsync(ISshConnection connection, CancellationToken cancel) =>
        (await connection.RunAsync($"systemctl is-active {LabService.Unit}", cancel)).Output.Trim() == "active";

    public Task SetServiceAsync(ISshConnection connection, bool running, CancellationToken cancel) =>
        connection.RunAsync($"sudo -n systemctl {(running ? "start" : "stop")} {LabService.Unit}", cancel);

    public Task<SshResult> ApplyAsync(ISshConnection connection, string script, CancellationToken cancel) =>
        connection.RunAsync("sudo -n bash -s", cancel, script + "\n");

    public Task<SshResult> CheckAsync(ISshConnection connection, string command, CancellationToken cancel) =>
        connection.RunAsync("sudo -n " + command, cancel);

    public async Task<bool> SupportsBoxesAsync(ISshConnection connection, CancellationToken cancel) =>
        (await connection.RunAsync("command -v systemd-nspawn && command -v rsync", cancel)).ExitCode == 0;

    [GeneratedRegex(@"\A[a-z_][a-z0-9_-]{0,31}\z")] private static partial Regex UserName();
}
