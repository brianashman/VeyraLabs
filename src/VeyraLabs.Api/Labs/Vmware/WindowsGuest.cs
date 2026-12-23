using System.Text;
using System.Text.RegularExpressions;
using Veyra.Labs.Environments;

namespace VeyraLabs.Api.Labs.Vmware;

/// <summary>
/// A Windows Server lab VM, reached over OpenSSH with a key belonging to a local administrator. Every command goes
/// through PowerShell by name, so it works whatever the server's default SSH shell is.
/// </summary>
public sealed partial class WindowsGuest : IGuest
{
    public static readonly WindowsGuest Instance = new();
    public const string Marker = WindowsCatalog.DataPath + @"\authorized-lab";
    private const string PowerShell = "powershell -NoProfile -NonInteractive -EncodedCommand ";

    public bool ValidUser(string user) => UserName().IsMatch(user);

    public async Task<string> ProveIdentityAsync(ISshConnection connection, VmInspection vm, CancellationToken cancel)
    {
        // One round trip: starting PowerShell is the slow part. 1 is a workstation, so anything else is a server.
        var facts = await RunAsync(connection, $$"""
            (Get-CimInstance Win32_OperatingSystem).ProductType
            [int](Test-Path '{{Marker}}')
            [int]([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
            (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Cryptography').MachineGuid
            Get-NetAdapter | ForEach-Object { $_.MacAddress.Replace('-', ':').ToLower() }
            """, cancel);
        var lines = facts.Output.Split('\n', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
        if (facts.ExitCode != 0 || lines.Length < 5 || lines[0] == "1") throw new LabException("The guest must be Windows Server.");
        if (!lines[4..].Any(vm.MacAddresses.Contains))
            throw new LabException("The machine at this address does not have the selected VM's network adapter. Check the IP address and .vmx file.");
        if (lines[1] != "1") throw new LabException($"The guest has not been marked as a lab ({Marker} is missing). Run the lab setup script inside the VM.");
        if (lines[2] != "1") throw new LabException("The lab user needs to be an administrator. Run the lab setup script inside the VM.");
        return lines[3];
    }

    public Task ShutDownAsync(ISshConnection connection, CancellationToken cancel) => RunAsync(connection, "Stop-Computer -Force", cancel);

    public async Task<bool> ServiceRunningAsync(ISshConnection connection, CancellationToken cancel) =>
        (await RunAsync(connection, $"(Get-Service {WindowsCatalog.ServiceName} -ErrorAction SilentlyContinue).Status", cancel)).Output.Trim() == "Running";

    public Task SetServiceAsync(ISshConnection connection, bool running, CancellationToken cancel) => RunAsync(connection,
        $"{(running ? "Start" : "Stop")}-Service {WindowsCatalog.ServiceName} -ErrorAction SilentlyContinue", cancel);

    // Scripts are too long for a command line, so they arrive on standard input.
    public Task<SshResult> ApplyAsync(ISshConnection connection, string script, CancellationToken cancel) => connection.RunAsync(PowerShell + Encode("""
        $ProgressPreference = 'SilentlyContinue'; $ErrorActionPreference = 'Stop'
        try { & ([scriptblock]::Create([Console]::In.ReadToEnd())) } catch { [Console]::Error.WriteLine($_.Exception.Message); exit 1 }
        """), cancel, script + "\n");

    public Task<SshResult> CheckAsync(ISshConnection connection, string command, CancellationToken cancel) => RunAsync(connection, command, cancel);

    public Task<bool> SupportsBoxesAsync(ISshConnection connection, CancellationToken cancel) => Task.FromResult(false);

    private static Task<SshResult> RunAsync(ISshConnection connection, string script, CancellationToken cancel) =>
        connection.RunAsync(PowerShell + Encode("$ProgressPreference = 'SilentlyContinue'\n" + script), cancel);

    private static string Encode(string script) => Convert.ToBase64String(Encoding.Unicode.GetBytes(script));

    [GeneratedRegex(@"\A[A-Za-z0-9._-]{1,20}\z")] private static partial Regex UserName();
}
