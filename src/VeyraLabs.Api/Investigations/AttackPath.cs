using VeyraLabs.Api.Data;
using VeyraLabs.Api.Services;
using VeyraLabs.Api.Soc;

namespace VeyraLabs.Api.Investigations;

public sealed record AttackStep(string Title, string Explanation, string Technique, string From, string To, int Records, LogEvent[] Examples);

public sealed record BoardPin(string Record, string Stage);
public sealed record CheckBoard(BoardPin[]? Pins);
/// <summary>Verdict is "right", "other" (part of the intrusion, but not what the learner said) or "notPart".</summary>
public sealed record PinResult(string Record, string Verdict, string Shows);
public sealed record BoardCheck(PinResult[] Pins, string[] Missed, int Steps);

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
        if (attempt is null || InvestigationKind.Find(attempt.ExerciseId) is not { Board: true } kind) throw new LabException("This work has no evidence board.", 404);
        if (attempt.Status != "completed") throw new LabException("The board is checked once you have submitted.", 409);
        if (pins.Length > 100) throw new LabException("That is more records than a board holds.");
        var file = cases.Find(attemptId) ?? throw new LabException("The files for this investigation are gone.", 410);
        return Board(file, cases.Events(attemptId), pins);
    }

    public static BoardCheck Board(CaseFile file, LogEvent[] events, BoardPin[] pins)
    {
        var marked = (file.MaliciousRecords ?? []).ToHashSet();
        var all = events.ToDictionary(e => e.Id);
        var stages = events.Where(e => marked.Contains(e.Id)).Select(StageOf).OfType<string>().Distinct().ToArray();
        var found = new HashSet<string>();
        var results = new List<PinResult>();
        foreach (var pin in pins.Where(p => p.Record is not null && all.ContainsKey(p.Record)))
        {
            var e = all[pin.Record];
            var shows = marked.Contains(e.Id) ? StageOf(e) : null;
            // Housekeeping inside the intrusion, such as a logoff, belongs to it without showing a step of its own.
            var verdict = !marked.Contains(e.Id) ? "notPart" : shows is not null && shows == pin.Stage ? "right" : "other";
            if (verdict == "right") found.Add(shows!);
            results.Add(new(e.Id, verdict, shows is null ? "" : StageName(shows)));
        }
        return new([.. results], [.. stages.Where(s => !found.Contains(s)).Select(StageName)], stages.Length);
    }

    private static string StageName(string stage) => stage switch
    {
        "reach" => "Got through from outside",
        "guess" => "Guessed passwords",
        "signin" => "Signed in",
        "look" => "Looked around",
        "callhome" => "Called out",
        "persist" => "Left a way back in",
        _ => "Covered their tracks",
    };

    public static AttackPath Build(InvestigationKind kind, CaseFile file, LogEvent[] events)
    {
        var evidence = file.Questions.SelectMany(q => q.Evidence).ToHashSet();
        var marked = file.MaliciousRecords is { Length: > 0 } ids ? ids.ToHashSet() : null;
        // Cases made before records were marked still have the evidence behind the questions about the intruder.
        if (marked is null && kind.Intruder is not null)
            marked = file.Questions.Where(q => kind.Intruder.Contains(q.Id)).SelectMany(q => q.Evidence).ToHashSet();
        if (marked is null)
            return new(file.Organization, false, [], [.. events.Where(e => evidence.Contains(e.Id)).Take(Examples + 2)]);

        var bad = events.Where(e => marked.Contains(e.Id)).OrderBy(e => e.Time, StringComparer.Ordinal).ToArray();
        var stages = bad.Select(e => (Stage: StageOf(e), Event: e)).Where(s => s.Stage is not null)
            .GroupBy(s => s.Stage!, s => s.Event).ToDictionary(g => g.Key, g => g.ToArray());
        // Getting through from outside comes first by cause, even when the firewall wrote its line a moment after the sign-in.
        var steps = stages.OrderBy(s => s.Key != "reach").ThenBy(s => s.Value[0].Time, StringComparer.Ordinal).Select(s => Step(s.Key, s.Value)).ToList();
        if (stages.ContainsKey("guess") && !stages.ContainsKey("signin"))
            steps.Add(new("Got no further", "No successful sign-in by the intruder is in the record. The path ends at the door.",
                "", "", "", 0, []));
        return new(file.Organization, true, [.. steps], []);
    }

    /// <summary>Which part of an intrusion a record shows, or null for the housekeeping around it.</summary>
    private static string? StageOf(LogEvent e)
    {
        if (e.Source.StartsWith("firewall", StringComparison.Ordinal)) return "reach";
        if (e.EventId == 7045 && e.Source == "windows.system") return "persist";
        if (e.EventId is 4720 or 4732 && e.Source == "windows.security") return "persist";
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
            4624 or 1149 => "signin",
            _ => null,
        };
    }

    private static string? Command(LogEvent e) =>
        e.EventId is 4688 || e.EventId == 1 && e.Source.Contains("sysmon", StringComparison.Ordinal) ? DetectionRules.Value(e, "CommandLine") : null;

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

        var (title, explanation, technique) = stage switch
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
                "Ran commands to learn who they were, who else is on the network and what they could reach next.", "T1087"),
            "callhome" => ("Called home",
                $"The server kept asking for {List([.. Of("query").Union(Of("QueryName"), StringComparer.OrdinalIgnoreCase)])} at a steady interval, with nobody at the keyboard.", "T1071.004"),
            "persist" when events.Any(e => e.EventId == 4720) => ("Made an account of their own",
                $"Created a local administrator{With(" called ", List([.. events.Where(e => e.EventId == 4720).Select(e => DetectionRules.Value(e, "TargetUserName")).OfType<string>()]))}, which still works after the stolen password is changed.", "T1136.001"),
            "persist" => ("Left a way back in",
                $"Installed a service{With(" called ", List(Of("ServiceName")))} that starts with Windows, so their program runs again after every restart.", "T1543.003"),
            _ => ("Tried to cover their tracks", "Cleared an event log, so there would be less to find afterwards.", "T1070.001"),
        };
        // One of each command, or the records where each step began.
        var examples = stage is "look" or "cover" or "persist"
            ? events.DistinctBy(e => Command(e) ?? e.Id, StringComparer.OrdinalIgnoreCase).Take(Examples + 2)
            : events.DistinctBy(e => (e.EventId, DetectionRules.Value(e, "TargetUserName"), DetectionRules.Value(e, "IpAddress"))).Take(Examples);
        return new(title, explanation, technique, events[0].Time, events[^1].Time, events.Length, [.. examples]);
    }
}
