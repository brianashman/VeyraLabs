using VeyraLabs.Api.Data;
using VeyraLabs.Api.Services;
using VeyraLabs.Api.Soc;

namespace VeyraLabs.Api.Investigations;

public sealed record AttackStep(string Stage, string Title, string Explanation, string Technique, string From, string To, int Records, LogEvent[] Examples);

public sealed record BoardPin(string Record, string Stage);
public sealed record CheckBoard(BoardPin[]? Pins);
/// <summary>Verdict is "right", "other" (part of the intrusion, but not what the learner said) or "notPart".</summary>
public sealed record PinResult(string Record, string Verdict, string Shows);
/// <summary>Found holds the stage ids the board got right, so the attack path can mark them.</summary>
public sealed record BoardCheck(PinResult[] Pins, string[] Found, string[] Missed, int Steps);

/// <summary>One company's incident as a path. A false alarm has no steps, only the records that settle it.</summary>
public sealed record AttackPath(string Organization, bool Attack, AttackStep[] Steps, LogEvent[] Settled);

/// <summary>
/// Joins the records of a finished incident into what the intruder did, in order. Which records are the intruder's comes
/// from Veyra; the grouping and wording are ours. Nothing here is served while the work is still open.
/// </summary>
public static class AttackPaths
{
    private const int Examples = 4;

    public static AttackPath[] For(Store store, CaseStore cases, string attemptId)
    {
        var attempt = store.FindAttempt(attemptId);
        if (attempt is null || InvestigationKind.Find(attempt.ExerciseId) is not { } kind) throw new LabException("Unknown investigation.", 404);
        if (attempt.Status != "completed") throw new LabException("The attack path is shown once you have submitted.", 409);
        (string Case, InvestigationKind Kind)[] parts = kind != InvestigationKind.Shift ? [(attemptId, kind)]
            : [.. (cases.FindShift(attemptId) ?? throw new LabException("The files for this shift are gone.", 410))
                .Cases.Select(c => (c.Id, InvestigationKind.Find(c.ExerciseId) ?? throw new LabException("This shift used a case that is no longer installed.", 410)))];
        return [.. parts.Select(p => Build(p.Kind,
            cases.Find(p.Case) ?? throw new LabException("The files for this investigation are gone.", 410), cases.Events(p.Case)))];
    }

    /// <summary>The evidence board against the intrusion. Like the attack path, only once the work is submitted.</summary>
    public static BoardCheck Board(Store store, CaseStore cases, string attemptId, BoardPin[] pins)
    {
        var attempt = store.FindAttempt(attemptId);
        if (attempt is null || InvestigationKind.Find(attempt.ExerciseId) is not { } kind || kind == InvestigationKind.Shift)
            throw new LabException("This work has no evidence board.", 404);
        if (attempt.Status != "completed") throw new LabException("The board is checked once you have submitted.", 409);
        if (pins.Length > MaxPins) throw new LabException("That is more records than a board holds.");
        var file = cases.Find(attemptId) ?? throw new LabException("The files for this investigation are gone.", 410);
        return Board(kind, file, cases.Events(attemptId), pins);
    }

    private const int MaxPins = 100;

    public static BoardCheck Board(InvestigationKind kind, CaseFile file, LogEvent[] events, BoardPin[] pins)
    {
        // A false alarm has nothing marked, so every pin is one too many and an empty board is right.
        var marked = Marked(kind, file) ?? [];
        var all = events.ToDictionary(e => e.Id);
        var stages = events.Where(e => marked.Contains(e.Id)).OrderBy(e => e.Time, StringComparer.Ordinal).Select(Stages.Of).OfType<string>().Distinct().ToArray();
        var found = new HashSet<string>();
        var results = new List<PinResult>();
        foreach (var pin in pins.Where(p => p.Record is not null && all.ContainsKey(p.Record)))
        {
            var e = all[pin.Record];
            var shows = marked.Contains(e.Id) ? Stages.Of(e) : null;
            // Housekeeping inside the intrusion, such as a logoff, belongs to it without showing a step of its own.
            var verdict = !marked.Contains(e.Id) ? "notPart" : shows is not null && shows == pin.Stage ? "right" : "other";
            if (verdict == "right") found.Add(shows!);
            results.Add(new(e.Id, verdict, shows is null ? "" : Stages.Name(shows)));
        }
        return new([.. results], [.. found], [.. stages.Where(s => !found.Contains(s)).Select(Stages.Name)], stages.Length);
    }

    /// <summary>The intruder's records, or null when the incident had no intruder.</summary>
    private static HashSet<string>? Marked(InvestigationKind kind, CaseFile file)
    {
        if (file.MaliciousRecords is { Length: > 0 } ids) return [.. ids];
        // Cases made before records were marked still have the evidence behind the questions about the intruder.
        return kind.Intruder is null ? null : [.. file.Questions.Where(q => kind.Intruder.Contains(q.Id)).SelectMany(q => q.Evidence)];
    }

    public static AttackPath Build(InvestigationKind kind, CaseFile file, LogEvent[] events)
    {
        var evidence = file.Questions.SelectMany(q => q.Evidence).ToHashSet();
        var marked = Marked(kind, file);
        if (marked is null)
            return new(file.Organization, false, [], [.. events.Where(e => evidence.Contains(e.Id)).Take(Examples + 2)]);

        var bad = events.Where(e => marked.Contains(e.Id)).OrderBy(e => e.Time, StringComparer.Ordinal).ToArray();
        var stages = bad.Select(e => (Stage: Stages.Of(e), Event: e)).Where(s => s.Stage is not null)
            .GroupBy(s => s.Stage!, s => s.Event).ToDictionary(g => g.Key, g => g.ToArray());
        // Getting through from outside comes first by cause, even when the firewall wrote its line a moment after the sign-in.
        var steps = stages.OrderBy(s => s.Key != "reach").ThenBy(s => s.Value[0].Time, StringComparer.Ordinal).Select(s => Step(s.Key, s.Value)).ToList();
        if (stages.ContainsKey("guess") && !stages.ContainsKey("signin"))
            steps.Add(new("", "Got no further", "No successful sign-in by the intruder is in the record. The path ends at the door.",
                "", "", "", 0, []));
        return new(file.Organization, true, [.. steps], []);
    }

    private static string Line(LogEvent e) => DetectionRules.Value(e, "CommandLine") ?? "";

    /// <summary>The ATT&CK discovery techniques the recorded commands really show, as ids with a space between.</summary>
    private static string Seen(LogEvent[] events)
    {
        (string Id, Func<string, bool> Is)[] kinds =
        [
            ("T1033", c => c.Contains("whoami") || c.Contains("quser")),
            ("T1087.002", c => c.Contains(" user ") && c.Contains("/domain")),
            ("T1069.002", c => c.Contains(" group ") && c.Contains("/domain")),
            ("T1016", c => c.Contains("ipconfig")),
            ("T1018", c => c.Contains("nltest")),
            ("T1049", c => c.Contains("/ss ")),
            ("T1083", c => c.Contains("/find ")),
        ];
        var lines = events.Select(e => Line(e).ToLowerInvariant()).ToArray();
        return string.Join(' ', kinds.Where(k => lines.Any(k.Is)).Select(k => k.Id));
    }

    private static AttackStep Step(string stage, LogEvent[] events)
    {
        string[] Of(string field) => [.. events.Select(e => DetectionRules.Value(e, field)).OfType<string>().Distinct(StringComparer.OrdinalIgnoreCase)];
        static string List(string[] names) => names.Length switch
        {
            0 => "",
            <= 3 => string.Join(", ", names),
            _ => $"{string.Join(", ", names.Take(3))} and {names.Length - 3} more",
        };
        static string With(string before, string names) => names.Length == 0 ? "" : before + names;

        var (title, explanation, technique) = events[0].Source.StartsWith("linux.", StringComparison.Ordinal) ? Linux(stage, events) : stage switch
        {
            "reach" => ("Reached the server from outside",
                $"The firewall let connections{With(" from ", List(Of("sourceAddress")))} through to the server. A remote desktop port open to the internet is the way in.", "T1133"),
            "guess" when Of("TargetUserName").Length > 3 => ("Tried passwords on many accounts",
                $"Failed sign-ins against {Of("TargetUserName").Length} account names{With(" from ", List(Of("IpAddress")))}. A few tries on each name keeps under the lockout limit.", "T1110.003"),
            "guess" => ("Tried passwords",
                $"Failed sign-ins for {List(Of("TargetUserName"))}{With(" from ", List(Of("IpAddress")))}, one after another.", "T1110"),
            "signin" => ("Signed in",
                $"A password worked{With(" for ", List(Of("TargetUserName")))}{With(" from ", List(Of("IpAddress")))}. From here the intruder looks like that user.", "T1078"),
            "look" => ("Looked around",
                "Ran commands to learn who they were, who else is on the network and what they could reach next.", Seen(events)),
            "callhome" => ("Called home",
                $"The server kept asking for {List([.. Of("query").Union(Of("QueryName"), StringComparer.OrdinalIgnoreCase)])} at a steady interval, with nobody at the keyboard.", "T1071.004"),
            "tickets" => ("Collected tickets to crack",
                $"Asked the domain controller for RC4 tickets to {List(Of("ServiceName"))}. Each can be guessed at offline, where nothing is logged.", "T1558.003"),
            "persist" when events.Any(e => e.EventId == 4728) => ("Made a domain administrator",
                $"Added {List(Of("MemberName"))} to Domain Admins, which gives control of every computer in the domain.", "T1098.007"),
            "persist" when events.Any(e => e.EventId == 4720) => ("Made an account of their own",
                $"Created a local administrator{With(" called ", List([.. events.Where(e => e.EventId == 4720).Select(e => DetectionRules.Value(e, "TargetUserName")).OfType<string>()]))}, which still works after the stolen password is changed.", "T1136.001"),
            "persist" => ("Left a way back in",
                $"Installed a service{With(" called ", List(Of("ServiceName")))} that starts with Windows, so their program runs again after every restart.", "T1543.003"),
            _ => ("Tried to cover their tracks", "Cleared an event log, so there would be less to find afterwards.", "T1685.005"),
        };
        static (string, string, string) Linux(string stage, LogEvent[] events)
        {
            string[] Of(string field) => [.. events.Select(e => DetectionRules.Value(e, field)).OfType<string>().Distinct(StringComparer.Ordinal)];
            var users = string.Join(", ", Of("User").Take(3));
            var from = string.Join(", ", Of("IpAddress").Take(3));
            return stage switch
            {
                "guess" => ("Guessed passwords over SSH", $"sshd recorded failed passwords from {from}, one after another.", "T1110.001"),
                "signin" => ("Signed in", $"SSH accepted {users} from {from}. From here the intruder looks like that account.", "T1078.003"),
                "look" => ("Looked around", "Used sudo to read what is on the server and what it is connected to.", Seen(events)),
                "persist" when Of("Unit").Length > 0 => ("Left a way back in",
                    $"Added {string.Join(", ", Of("Unit"))} under systemd, so their program runs again after every restart.", "T1543.002"),
                "persist" => ("Made an account of their own",
                    "Created an account, gave it sudo rights and an SSH key. It still works after the guessed password is changed.",
                    events.Any(e => Line(e).Contains("authorized_keys", StringComparison.Ordinal)) ? "T1136.001 T1098.004" : "T1136.001"),
                "callhome" => ("Called out",
                    $"The server connected to {string.Join(", ", Of("DestinationAddress").Take(3))} at a steady interval, with nobody signed in.", "T1071"),
                _ => ("Tried to cover their tracks", "Removed log files, so there would be less to find afterwards.", "T1685.006"),
            };
        }
        // One of each command, or the records where each step began.
        var examples = stage is "look" or "cover" or "persist"
            ? events.DistinctBy(e => Stages.Command(e) ?? e.Id, StringComparer.OrdinalIgnoreCase).Take(Examples + 2)
            : events.DistinctBy(e => (e.EventId, DetectionRules.Value(e, "TargetUserName"), DetectionRules.Value(e, "IpAddress"))).Take(Examples);
        return new(stage, title, explanation, technique, events[0].Time, events[^1].Time, events.Length, [.. examples]);
    }
}
