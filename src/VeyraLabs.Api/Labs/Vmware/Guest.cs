namespace VeyraLabs.Api.Labs.Vmware;

/// <summary>
/// The commands VeyraLabs runs inside a lab VM, which depend on its operating system. Everything about the VM itself
/// (isolation, power, snapshots) is VMware's and stays in <see cref="VmwareLabs"/>.
/// </summary>
public interface IGuest
{
    bool ValidUser(string user);
    /// <summary>Proves this is a lab the app may change, on the VM's own network adapter, and returns its machine id.</summary>
    Task<string> ProveIdentityAsync(ISshConnection connection, VmInspection vm, CancellationToken cancel);
    Task ShutDownAsync(ISshConnection connection, CancellationToken cancel);
    /// <summary>Whether the practice service is running, so a saved problem can be put back the same way.</summary>
    Task<bool> ServiceRunningAsync(ISshConnection connection, CancellationToken cancel);
    Task SetServiceAsync(ISshConnection connection, bool running, CancellationToken cancel);
    /// <summary>Runs one setup script from the system's catalog as administrator.</summary>
    Task<SshResult> ApplyAsync(ISshConnection connection, string script, CancellationToken cancel);
    /// <summary>Runs one check command from the system's catalog as administrator.</summary>
    Task<SshResult> CheckAsync(ISshConnection connection, string command, CancellationToken cancel);
    /// <summary>Whether a problem can have a container of its own here, in place of the whole VM.</summary>
    Task<bool> SupportsBoxesAsync(ISshConnection connection, CancellationToken cancel);
}
