using Veyra.Labs.Environments;
using Veyra.Labs.Simulated;
using VeyraLabs.Api.Exercises;

namespace VeyraLabs.Api.Services;

/// <summary>
/// What the night office remembers about one of its servers, beside the attempt. Nothing here is graded: it only decides
/// what a rack shows and whether a second ticket is open.
/// </summary>
public sealed record RackState
{
    public string Attempt { get; init; } = "";
    /// <summary>Its power was pulled in the office.</summary>
    public bool Off { get; init; }
    /// <summary>It has been seen working, so going down now is something to answer for.</summary>
    public bool WasUp { get; init; }
    /// <summary>What it serves has been seen running, so stopping that counts even where the ticket never asked for it.</summary>
    public bool Ran { get; init; }
    /// <summary>The second ticket, while there is one.</summary>
    public string Ticket { get; init; } = "";
    /// <summary>It looks well, but what was done would not last a restart.</summary>
    public bool Quiet { get; init; }
    /// <summary>The restart has happened. It happens once.</summary>
    public bool Returned { get; init; }
    /// <summary>What passed before the restart, so that the restart can never lower a score.</summary>
    public string[] Kept { get; init; } = [];
}

/// <summary>
/// The office's consequences: taking a working server down opens a second ticket, and a fix that only removes what was
/// seen comes undone after a restart. Everything can be turned back, and the setting turns it all off.
/// </summary>
public static class Consequences
{
    /// <summary>The same split of problems between the racks as web/src/night/rackList.ts.</summary>
    public static string? ServerOf(string exercise) => exercise.Split('-')[0] switch
    {
        "account" or "sudo" => "dns-01",
        "disk" or "process" or "report" => "db-01",
        "inventory" or "web" => "web-01",
        "share" or "folder" => "files-01",
        "backup" => "backup-01",
        _ => null,
    };

    /// <summary>Only the dependency the simulator can act out: the inventory service needs its database.</summary>
    public static string? Needs(string server) => server == "web-01" ? "db-01" : null;

    private static bool AtBoot(string type) => type is "service_enabled" or "timer_enabled" or "port_open_at_boot" or "rival_not_at_boot" or "runaway_calm_at_boot";

    /// <summary>What someone watching the server would notice: whether it works now, not whether it will after a restart.</summary>
    public static CheckSpec[] Seen(ExerciseDefinition exercise) => [.. exercise.Checks.Where(c =>
        !AtBoot(c.Type) && (!c.Collateral || c.Type is "service_active" or "timer_active" or "http_health"))];

    /// <summary>
    /// What a restart does to whatever was not made to last, as far as the checks look: run on the machine itself, as
    /// commands anyone could undo.
    /// </summary>
    public static void Restart(SimMachine machine, ExerciseDefinition exercise, CheckOutcome[] outcomes)
    {
        var shell = new SimCommands(machine);
        foreach (var (check, outcome) in exercise.Checks.Zip(outcomes))
        {
            if (outcome.Passed) continue;
            var command = check.Type switch
            {
                "service_enabled" => $"systemctl stop {LabService.Unit}",
                "timer_enabled" => $"systemctl stop {BackupJob.Name}.timer",
                "port_open_at_boot" => $"nft -f {NetworkFaults.ConfigPath}",
                "rival_not_at_boot" => $"systemctl start {UnitFaults.RivalUnit}",
                "runaway_calm_at_boot" => $"systemctl start {Runaway.Unit}",
                _ => null,
            };
            if (command is not null) shell.Run(command, "root");
        }
    }
}
