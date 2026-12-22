using VeyraLabs.Api.Investigations;

namespace VeyraLabs.Api.Soc;

/// <summary>One company's logs in a shift.</summary>
public sealed record ShiftCase(string Id, string ExerciseId);

public sealed record Pin(string Record, string Note);
public sealed record AlertDecision(string Verdict, string Note);
/// <summary>What the learner has gathered about one case: the timeline and the short incident report.</summary>
public sealed record CaseWork(Pin[] Timeline, string Address, string Account, string Host);

/// <summary>
/// How the learner wants a shift. Mix is how many companies are under attack: "fewer", "some" or "more". Guidance shows
/// what each rule looks for and starts the log search on the alert's records.
/// </summary>
public sealed record ShiftOptions(int Companies = 4, string Mix = "some", int Hardest = 3, int MaxAlerts = 0,
    bool Hints = true, bool Guidance = true, string[]? Skip = null)
{
    public const int MostCompanies = 8;
    public const int MostAlerts = 40;

    public ShiftOptions Checked() => this with
    {
        Companies = Math.Clamp(Companies, 1, MostCompanies),
        Mix = Mix is "fewer" or "more" ? Mix : "some",
        Hardest = Math.Clamp(Hardest, 1, 3),
        MaxAlerts = MaxAlerts <= 0 ? 0 : Math.Min(MaxAlerts, MostAlerts),
        Skip = Skip?.Take(50).ToArray() ?? [],
    };

    /// <summary>How many of the companies are attacked. Never none, and never all when there is room for both.</summary>
    public int Attacked(int companies) =>
        Math.Clamp((int)Math.Round(companies * (Mix == "fewer" ? 0.25 : Mix == "more" ? 0.75 : 0.5), MidpointRounding.AwayFromZero),
            1, Math.Max(1, companies - 1));
}

/// <summary>A shift's queue and the work on it, kept beside the case files.</summary>
public sealed record Shift(ShiftCase[] Cases, SocAlert[] Alerts, Dictionary<string, AlertDecision> Decisions, Dictionary<string, CaseWork> Work)
{
    public ShiftOptions Options { get; init; } = new();
    /// <summary>An opening written by the learner's model, or nothing. It is scene setting, not evidence.</summary>
    public string Story { get; init; } = "";
    /// <summary>Hints taken, by alert.</summary>
    public Dictionary<string, int> Hints { get; init; } = [];
}

public sealed record PinView(Pin Pin, LogEvent Event);
public sealed record CaseSheet(string Id, string Organization, string Domain, string TimeZone, string WindowStart, int Days, int Records,
    string[] Sources, string[] Hosts, PinView[] Timeline, string Address, string Account, string Host);
public sealed record AlertView(string Id, string CaseId, string Title, string Looks, string Severity, string Host, string Time, string Summary,
    AlertSearch? Search, int Records, string Verdict, string Note, string[] Hints, int HintCount);
public sealed record ShiftView(AlertView[] Alerts, CaseSheet[] Cases, bool Guidance, string Story);
public sealed record AlertHint(string AlertId);

public sealed record ShiftWork(Dictionary<string, AlertDecision> Decisions, Dictionary<string, CaseWork> Work);
public sealed record SubmitShift(string Explanation);
public sealed record StartShift(int? Seed = null, ShiftOptions? Options = null, string? Story = null);
public sealed record SocOverview(bool Available, int Difficulty, int EstimatedMinutes, string[] Skills, int Completed, int? BestScore, string? OpenAttemptId);
