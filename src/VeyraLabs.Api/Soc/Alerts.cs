using System.Globalization;
using System.Net;
using VeyraLabs.Api.Investigations;

namespace VeyraLabs.Api.Soc;

/// <summary>A search that shows what an alert is about in the log explorer.</summary>
public sealed record AlertSearch(int? EventId, string Text);

/// <summary>
/// One alert in the queue. It says only what the rule saw, never whether it is a real threat: that is worked out from
/// the case's facts when the shift is submitted.
/// </summary>
public sealed record SocAlert(string Id, string CaseId, string Rule, string Title, string Looks, string Severity, string Host,
    string Time, string Summary, AlertSearch Search, string[] Records);

/// <summary>
/// The app's own detection rules, run over a case's records. Veyra supplies the records and the facts, not alerts. A rule
/// fires the same way on an attack and on harmless work that looks like one, which is the point of the queue.
/// </summary>
public static class DetectionRules
{
    /// <summary>
    /// Advice for each rule, the same for a real threat and a false alarm, so a hint never says which this one is.
    /// </summary>
    public static readonly Dictionary<string, string[]> Hints = new()
    {
        ["many-failed-logons"] =
        [
            "Count the account names tried, then look for any successful logon (4624) from the same address.",
            "Group the failures by IpAddress and TargetUserName. A person mistyping tries one account; guessing tries many.",
        ],
        ["external-remote-logon"] =
        [
            "Search the same address across all records. What did it do before this logon?",
            "Compare with the account's other logons: the usual address, the hour, and what ran in the session.",
        ],
        ["repeated-lockouts"] =
        [
            "Find where the failed attempts come from: one device or many, inside the network or outside.",
            "Look at the timing. A saved password retries at steady intervals and only ever for its owner.",
        ],
        ["regular-lookups"] =
        [
            "Look for what changed on that computer shortly before the first lookup.",
            "Updaters also call on a timer. Who installed the program, and from where, says more than the name does.",
        ],
        ["new-service"] =
        [
            "Find who was signed in just before the service appeared, and from where.",
            "Look at what it runs. Software from a vendor usually sits under Program Files and was installed on purpose.",
        ],
        ["ticket-burst"] =
        [
            "Compare the encryption type and the services with the account's other ticket requests (4769).",
            "The request names the computer it came from. Find who was signed in there, and from where.",
        ],
        ["domain-admin-added"] =
        [
            "Find the logon with the same logon id on the domain controller. Which computer did it come from?",
            "Look at that computer for the command that made the change, and at who had signed in to it.",
        ],
        ["log-cleared"] =
        [
            "Find the logon with the same logon id. Who was it, and from where?",
            "The entries from before the clearing are still in these records. Read what happened just before it.",
        ],
        ["discovery-commands"] =
        [
            "Find the logon that started this session. Where did it come from, and when?",
            "Administrators run these commands too. Check the source computer and whether it belongs to that user.",
        ],
    };

    private const int SprayAccounts = 10;
    private const int DiscoveryTools = 3;
    private const int RegularLookups = 6;
    private const int TicketServices = 4;
    // Windows and the browser ask for these all day.
    private static readonly string[] Everyday = [".microsoft.com", ".windows.com", ".windowsupdate.com", ".office.com", ".office365.com", ".google.com", ".gstatic.com", ".googleapis.com"];

    private static bool IsEveryday(string name) => Everyday.Any(end => name.EndsWith(end, StringComparison.OrdinalIgnoreCase));

    private static string Pace(double seconds) => seconds < 5400 ? $"{Math.Round(seconds / 60)} minutes" : $"{Math.Round(seconds / 3600)} hours";
    private static readonly string[] Discovery = ["whoami", "net", "net1", "nltest", "nltestrk", "quser", "ipconfig", "systeminfo", "sysinfo"];

    public static List<SocAlert> Run(string caseId, IReadOnlyList<LogEvent> events)
    {
        var alerts = new List<SocAlert>();
        void Raise(string rule, string title, string looks, string severity, LogEvent at, string summary, AlertSearch search,
            IEnumerable<LogEvent> matched) =>
            alerts.Add(new SocAlert("", caseId, rule, title, looks, severity, at.Host, at.Time, summary, search, [.. matched.Select(e => e.Id)]));

        // Failed network logons for many different accounts from one address.
        foreach (var from in events.Where(e => e.EventId == 4625 && Value(e, "IpAddress") is not null).GroupBy(e => Value(e, "IpAddress")!))
        {
            var accounts = from.Select(e => Value(e, "TargetUserName")).Where(v => v is not null).Distinct(StringComparer.OrdinalIgnoreCase).Count();
            if (accounts < SprayAccounts) continue;
            Raise("many-failed-logons", "Failed logons for many accounts",
                $"One address failing to sign in as {SprayAccounts} or more different accounts.", "High", from.First(),
                $"{from.Count()} failed logons for {accounts} account names from {from.Key}.",
                new(4625, "IpAddress=" + from.Key), from);
        }

        // A remote desktop logon from outside the network.
        foreach (var from in events.Where(e => e.EventId == 4624 && Value(e, "LogonType") == "10" && IsExternal(Value(e, "IpAddress")))
                     .GroupBy(e => Value(e, "IpAddress")!))
        {
            var first = from.First();
            Raise("external-remote-logon", "Remote desktop logon from the internet",
                "A successful remote interactive logon whose source address is not a private one.", "High", first,
                $"{Value(first, "TargetUserName")} signed in from {from.Key}.", new(4624, "IpAddress=" + from.Key), from);
        }

        // The same account locked out again and again.
        foreach (var account in events.Where(e => e.EventId == 4740 && Value(e, "TargetUserName") is not null)
                     .GroupBy(e => Value(e, "TargetUserName")!, StringComparer.OrdinalIgnoreCase))
        {
            if (account.Count() < 2) continue;
            Raise("repeated-lockouts", "Account locked out repeatedly", "The same account locked out two or more times.", "Medium",
                account.First(), $"{account.Key} was locked out {account.Count()} times.", new(4740, "TargetUserName=" + account.Key), account);
        }

        // One name asked for again and again at an even pace: a program on a timer, which may be harmless.
        foreach (var asked in events.Where(e => e.Source == "dns.zeek" && Value(e, "qtype_name") == "A" && !IsExternal(Value(e, "id.resp_h")) && Value(e, "query") is { } name && !IsEveryday(name))
                     .GroupBy(e => (From: Value(e, "id.orig_h"), Name: Value(e, "query")!)))
        {
            var times = asked.Select(At).Order().ToList();
            if (times.Count < RegularLookups) continue;
            var gaps = times.Zip(times.Skip(1), (a, b) => (b - a).TotalSeconds).Order().ToList();
            var usual = gaps[gaps.Count / 2];
            if (usual < 60 || gaps.Count(g => Math.Abs(g - usual) <= usual / 4) * 10 < gaps.Count * 9) continue;
            var first = asked.First();
            Raise("regular-lookups", "One name looked up at a steady pace", "One computer asking for the same outside name at even intervals.",
                "Low", first, $"{asked.Key.From} asked for {asked.Key.Name} {times.Count} times, about every {Pace(usual)}.",
                new(null, asked.Key.Name), asked);
        }

        // A new service: intruders leave one to get back in, and administrators install them every week.
        foreach (var installed in events.Where(e => e.EventId == 7045 && e.Source == "windows.system"))
            Raise("new-service", "New service installed", "A service was registered that starts with Windows.", "Medium", installed,
                $"{Value(installed, "ServiceName")} was installed, running {Value(installed, "ImagePath")}.",
                new(7045, "ServiceName=" + Value(installed, "ServiceName")), [installed]);

        foreach (var cleared in events.Where(e => e.EventId == 1102 && e.Source == "windows.security"))
            Raise("log-cleared", "Security log cleared", "Someone emptied a Security log. It can hide a visit, or be planned maintenance.", "High", cleared,
                $"{Value(cleared, "SubjectUserName")} cleared the Security log on {cleared.Host}.",
                new(1102, "SubjectUserName=" + Value(cleared, "SubjectUserName")), [cleared]);

        // RC4 service tickets for several different services within ten minutes, from one account.
        foreach (var who in events.Where(e => e.EventId == 4769 && Value(e, "TicketEncryptionType") == "0x17")
                     .GroupBy(e => Value(e, "TargetUserName") ?? ""))
        {
            var asked = who.OrderBy(At).ToList();
            var burst = asked.Where(e => At(e) - At(asked[0]) <= TimeSpan.FromMinutes(10)).ToList();
            var services = burst.Select(e => Value(e, "ServiceName")).Distinct(StringComparer.OrdinalIgnoreCase).Count();
            if (services < TicketServices) continue;
            Raise("ticket-burst", "Many weakly encrypted service tickets",
                $"One account asking for RC4 tickets to {TicketServices} or more services within ten minutes.", "High", burst[0],
                $"{who.Key} asked for tickets to {services} services.", new(4769, "TargetUserName=" + who.Key), burst);
        }

        foreach (var added in events.Where(e => e.EventId == 4728 && Value(e, "TargetUserName") == "Domain Admins"))
            Raise("domain-admin-added", "Member added to Domain Admins", "The group that controls the whole domain gained a member.", "High", added,
                $"{Value(added, "SubjectUserName")} added {Value(added, "MemberName")} to Domain Admins.",
                new(4728, "SubjectUserName=" + Value(added, "SubjectUserName")), [added]);

        // Several discovery commands from one user within ten minutes. Sysmon where it is deployed, else the Security log.
        var sysmon = events.Where(e => e.Source.Contains("sysmon", StringComparison.Ordinal) && e.EventId == 1).ToList();
        var started = sysmon.Count > 0 ? sysmon : events.Where(e => e.EventId == 4688).ToList();
        foreach (var who in started.Where(IsDiscovery).GroupBy(e => (e.Host, User: AccountOf(e) ?? "")))
        {
            var burst = new List<LogEvent>();
            var reported = false;
            foreach (var process in who)
            {
                if (burst.Count > 0 && At(process) - At(burst[^1]) > TimeSpan.FromMinutes(10))
                {
                    Burst(burst);
                    burst = [];
                }
                burst.Add(process);
            }
            Burst(burst);

            void Burst(List<LogEvent> run)
            {
                if (reported || run.Count < DiscoveryTools) return;
                reported = true;
                Raise("discovery-commands", "Several discovery commands in one session",
                    $"{DiscoveryTools} or more commands that list users, groups or the network, run by one user within ten minutes.",
                    "Medium", run[0], $"{run.Count} commands run by {who.Key.User}, starting with {Program(run[0])}.",
                    new(run[0].EventId, $"{(Value(run[0], "User") is null ? "SubjectUserName" : "User")}={who.Key.User}"), run);
            }
        }

        return alerts;
    }

    /// <summary>A field's value, or nothing when it is absent or a dash.</summary>
    public static string? Value(LogEvent e, string name) =>
        e.Fields.FirstOrDefault(f => f.Name == name)?.Value is { Length: > 0 } v && v != "-" ? v : null;

    /// <summary>The account a record is about: who ran a process, or whose logon it was.</summary>
    public static string? AccountOf(LogEvent e) => Value(e, "User") ?? Value(e, "TargetUserName") ?? Value(e, "SubjectUserName");

    public static bool IsExternal(string? address)
    {
        if (!IPAddress.TryParse(address, out var ip)) return false;
        if (ip.IsIPv4MappedToIPv6) ip = ip.MapToIPv4();
        if (IPAddress.IsLoopback(ip) || ip.IsIPv6LinkLocal) return false;
        var b = ip.GetAddressBytes();
        if (b.Length != 4) return (b[0] & 0xfe) != 0xfc;
        return !(b[0] == 10 || (b[0] == 172 && b[1] is >= 16 and < 32) || (b[0] == 192 && b[1] == 168) || (b[0] == 169 && b[1] == 254) || b[0] == 0);
    }

    private static string Program(LogEvent e)
    {
        var path = Value(e, "Image") ?? Value(e, "NewProcessName") ?? "";
        return path[(path.LastIndexOf('\\') + 1)..];
    }

    private static bool IsDiscovery(LogEvent e)
    {
        var name = Program(e);
        if (name.EndsWith(".exe", StringComparison.OrdinalIgnoreCase)) name = name[..^4];
        return Discovery.Contains(name, StringComparer.OrdinalIgnoreCase);
    }

    private static DateTimeOffset At(LogEvent e) => DateTimeOffset.Parse(e.Time, CultureInfo.InvariantCulture);
}
