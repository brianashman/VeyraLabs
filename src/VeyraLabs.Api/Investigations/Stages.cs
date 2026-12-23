using VeyraLabs.Api.Soc;

namespace VeyraLabs.Api.Investigations;

/// <summary>
/// The parts an intrusion can have, and which one a record shows. The attack path and the evidence board both read this,
/// so a new log source or operating system is taught here and nowhere in the board.
/// </summary>
public static class Stages
{
    /// <summary>Every case offers every stage, so the list says nothing about what happened in this one.</summary>
    public static readonly CaseOption[] All =
    [
        new("reach", "Got through from outside"),
        new("guess", "Guessed passwords"),
        new("signin", "Signed in"),
        new("look", "Looked around"),
        new("tickets", "Asked for tickets to crack"),
        new("callhome", "Called out"),
        new("persist", "Left a way back in"),
        new("cover", "Covered their tracks"),
    ];

    public static string Name(string id) => All.First(s => s.Id == id).Text;

    /// <summary>The stage an intruder's record shows, or null for the housekeeping around it.</summary>
    public static string? Of(LogEvent e)
    {
        if (e.Source.StartsWith("linux.", StringComparison.Ordinal)) return OfLinux(e);
        if (e.Source.StartsWith("firewall", StringComparison.Ordinal)) return "reach";
        if (e.EventId == 7045 && e.Source == "windows.system") return "persist";
        if (e.EventId is 4720 or 4728 or 4732 && e.Source == "windows.security") return "persist";
        if (e.EventId == 1102 && e.Source == "windows.security") return "cover";
        if (e.Source.StartsWith("dns", StringComparison.Ordinal) || e.EventId == 22 && e.Source.Contains("sysmon", StringComparison.Ordinal)) return "callhome";
        var command = Command(e);
        if (command is not null)
        {
            // Windows starts these itself at every sign-in.
            if (command.Contains("userinit.exe", StringComparison.OrdinalIgnoreCase) || command.EndsWith("explorer.exe", StringComparison.OrdinalIgnoreCase)) return null;
            if (command.Contains("sc create ", StringComparison.OrdinalIgnoreCase) || command.Contains("sc.exe create ", StringComparison.OrdinalIgnoreCase)
                // "net user NAME * /add" and "net localgroup Administrators NAME /add", as net or as the net1 it starts.
                || command.StartsWith("net", StringComparison.OrdinalIgnoreCase) && command.EndsWith("/add", StringComparison.OrdinalIgnoreCase)) return "persist";
            return command.Contains("wevtutil cl", StringComparison.OrdinalIgnoreCase) || command.Contains("Clear-EventLog", StringComparison.OrdinalIgnoreCase)
                ? "cover" : "look";
        }
        return e.EventId switch
        {
            4625 or 4771 => "guess",
            // RC4 (0x17) where AES is the norm: the sign of tickets collected to crack offline.
            4769 when DetectionRules.Value(e, "TicketEncryptionType") == "0x17" => "tickets",
            4624 or 1149 => "signin",
            _ => null,
        };
    }

    private static string? OfLinux(LogEvent e)
    {
        var program = DetectionRules.Value(e, "Program");
        var message = DetectionRules.Value(e, "Message") ?? "";
        if (program == "sudo")
        {
            var command = DetectionRules.Value(e, "CommandLine") ?? "";
            bool Has(string part) => command.Contains(part, StringComparison.Ordinal);
            if (Has("/useradd ") || Has("/usermod ") || Has("authorized_keys") || Has("/etc/systemd/") || Has("systemctl daemon-reload") || Has("systemctl enable")) return "persist";
            return Has("truncate ") && Has("/var/log") || Has("rm ") && Has("/var/log") ? "cover" : "look";
        }
        if (program is "useradd" or "usermod") return "persist";
        if (program == "systemd") return message.StartsWith("Started ", StringComparison.Ordinal) || message == "Reloading..." ? "persist" : null;
        if (program == "kernel") return message.Contains(" OUT=e", StringComparison.Ordinal) ? "callhome" : null;
        if (message.StartsWith("Failed password", StringComparison.Ordinal) || message.StartsWith("Invalid user", StringComparison.Ordinal)) return "guess";
        return message.StartsWith("Accepted ", StringComparison.Ordinal) ? "signin" : null;
    }

    /// <summary>The command line a record carries, if it is the start of a process.</summary>
    public static string? Command(LogEvent e) =>
        e.EventId is 4688 || e.EventId == 1 && e.Source.Contains("sysmon", StringComparison.Ordinal) ? DetectionRules.Value(e, "CommandLine") : null;
}
