namespace VeyraLabs.Api.Labs.Vmware;

/// <summary>
/// A Rocky Linux lab VM, or another of the Red Hat family. It is run like any Linux lab, except that the problems are
/// about SELinux, firewalld and disks, which a container does not have, so each takes the whole VM.
/// </summary>
public sealed class RockyGuest : IGuest
{
    public static readonly RockyGuest Instance = new();
    private static readonly IGuest Linux = LinuxGuest.Instance;

    public bool ValidUser(string user) => Linux.ValidUser(user);

    public async Task<string> ProveIdentityAsync(ISshConnection connection, VmInspection vm, CancellationToken cancel)
    {
        var id = await Linux.ProveIdentityAsync(connection, vm, cancel);
        var family = await connection.RunAsync(". /etc/os-release; echo \" $ID $ID_LIKE \"", cancel);
        return family.Output.Contains(" rhel ") ? id
            : throw new LabException("The guest must be Rocky Linux or another of the Red Hat family, such as AlmaLinux or RHEL.");
    }

    public Task ShutDownAsync(ISshConnection connection, CancellationToken cancel) => Linux.ShutDownAsync(connection, cancel);
    public Task<bool> ServiceRunningAsync(ISshConnection connection, CancellationToken cancel) => Linux.ServiceRunningAsync(connection, cancel);
    public Task SetServiceAsync(ISshConnection connection, bool running, CancellationToken cancel) => Linux.SetServiceAsync(connection, running, cancel);
    public Task<SshResult> ApplyAsync(ISshConnection connection, string script, CancellationToken cancel) => Linux.ApplyAsync(connection, script, cancel);
    public Task<SshResult> CheckAsync(ISshConnection connection, string command, CancellationToken cancel) => Linux.CheckAsync(connection, command, cancel);
    public Task<bool> SupportsBoxesAsync(ISshConnection connection, CancellationToken cancel) => Task.FromResult(false);
}
