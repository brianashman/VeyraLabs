using VeyraLabs.Api.Investigations;
using VeyraLabs.Api.Services;

namespace VeyraLabs.Api.Soc;

/// <summary>
/// The truth about one case, taken from Veyra: which alerts are real, and what a report on them has to say. Where Veyra
/// marks the malicious records they decide it. Otherwise the answers to the case's questions about the intruder do.
/// </summary>
public sealed class CaseFacts
{
    public string[] Addresses { get; }
    public string[] Accounts { get; }
    public SocAlert[] Real { get; }

    public CaseFacts(InvestigationKind kind, CaseFile file, LogEvent[] events, SocAlert[] alerts)
    {
        var intruder = file.Questions.Where(q => kind.Intruder?.Contains(q.Id) == true).ToArray();
        var marked = file.MaliciousRecords is { Length: > 0 } ids ? ids.ToHashSet() : null;
        var bad = marked is null ? [] : events.Where(e => marked.Contains(e.Id)).ToArray();

        Addresses = marked is null
            ? [.. intruder.Where(q => q.Type == "ipAddress").Select(q => q.Answer)]
            : [.. bad.Select(e => DetectionRules.Value(e, "IpAddress")).OfType<string>().Where(DetectionRules.IsExternal).Distinct()];
        Accounts = marked is null
            ? [.. intruder.Where(q => q.Type == "account").Select(q => q.Answer)]
            : [.. bad.Where(e => e.EventId == 4624).Select(e => DetectionRules.Value(e, "TargetUserName")).OfType<string>().Distinct()];

        var byId = events.ToDictionary(e => e.Id);
        Real = marked is not null
            ? [.. alerts.Where(a => a.Records.Any(marked.Contains))]
            : [.. alerts.Where(a => a.Records.Select(byId.GetValueOrDefault).OfType<LogEvent>().Any(Intruders))];
    }

    private bool Intruders(LogEvent e) =>
        DetectionRules.Value(e, "IpAddress") is { } ip && Addresses.Any(a => Matches("ipAddress", a, ip))
        || DetectionRules.AccountOf(e) is { } user && Accounts.Any(a => Matches("account", a, user));

    public static bool Matches(string type, string answer, string given) =>
        Grading.Correct(new("fact", "", type, [], [], answer, "", []), given);
}

public static class ShiftGrading
{
    public const string Escalate = "escalate";
    public const string Close = "close";

    private static string Said(string verdict) => verdict == Escalate ? "Escalated" : "Closed as a false alarm";

    /// <summary>One result for every alert, and for each real incident the report fields and what the timeline shows.</summary>
    public static List<QuestionResult> Case(Shift shift, ShiftCase of, CaseFile file, LogEvent[] events, CaseFacts facts, out bool missed)
    {
        var results = new List<QuestionResult>();
        var byId = events.ToDictionary(e => e.Id);
        LogEvent[] Shown(IEnumerable<string> ids) => [.. ids.Take(5).Select(byId.GetValueOrDefault).OfType<LogEvent>()];
        missed = false;

        foreach (var alert in shift.Alerts.Where(a => a.CaseId == of.Id))
        {
            var real = facts.Real.Contains(alert);
            var verdict = shift.Decisions[alert.Id].Verdict;
            missed |= real && verdict != Escalate;
            var why = real ? "This is part of an attack."
                : facts.Real.Length > 0 ? "This is not part of the intrusion found in the same logs."
                : "This was harmless activity that looks like an attack.";
            results.Add(new($"alert-{alert.Id}", $"Alert {alert.Id}: {alert.Title} at {file.Organization}", verdict == (real ? Escalate : Close),
                Said(verdict), real ? "Escalate" : "Close as a false alarm", why, Shown(alert.Records)));
        }

        if (facts.Real.Length == 0) return results;
        var work = shift.Work.GetValueOrDefault(of.Id) ?? new CaseWork([], "", "", "");
        var hosts = facts.Real.Select(a => a.Host).Distinct().ToArray();

        void Field(string id, string prompt, string type, string[] answers, string given)
        {
            if (answers.Length == 0) return;
            results.Add(new($"{of.Id}-{id}", $"Report on {file.Organization}: {prompt}", answers.Any(a => CaseFacts.Matches(type, a, given)),
                given, string.Join(" or ", answers), "", []));
        }
        Field("address", "the intruder's address", "ipAddress", facts.Addresses, work.Address);
        Field("account", "the account the intruder used", "account", facts.Accounts, work.Account);
        Field("host", "the computer affected", "host", hosts, work.Host);

        var pinned = work.Timeline.Select(p => p.Record).ToHashSet();
        foreach (var alert in facts.Real)
        {
            var covered = alert.Records.Any(pinned.Contains);
            results.Add(new($"{of.Id}-timeline-{alert.Id}", $"Timeline of {file.Organization} shows: {alert.Title.ToLowerInvariant()}", covered,
                covered ? "Shown" : "Missing", "A record from this part of the incident", "", covered ? [] : Shown(alert.Records)));
        }
        return results;
    }

    /// <summary>The investigation score, and a shift with a real threat closed or missed is never solved.</summary>
    public static ScoreCard Score(int difficulty, QuestionResult[] results, int hints, bool missed, bool solvedBefore)
    {
        var card = Grading.Score(difficulty, results, hints, solvedBefore);
        if (!missed) return card;
        var breakdown = card.Breakdown.ToList();
        if (card.Score > Scoring.UnresolvedCap) breakdown.Add(new($"A real threat was closed: capped at {Scoring.UnresolvedCap}", Scoring.UnresolvedCap - card.Score));
        return card with { Resolved = false, Score = Math.Min(card.Score, Scoring.UnresolvedCap), Xp = 0, Breakdown = [.. breakdown] };
    }
}
